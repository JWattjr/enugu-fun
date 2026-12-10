// End-to-end check of the whole flow on NEXT_PUBLIC_NETWORK: venue pointer on Arc -> manifest and offer on
// Walrus -> purchase in USDC on Arc -> /api/receipt (twice, to prove it is idempotent) -> receipt on Walrus
// anchored on Arc, with its hash checked -> staff check-in (twice) -> verified-visit review stored on
// Walrus and anchored on Arc by the buyer -> listed by /api/stats. Prints every transaction hash and blob ID.
// Needs the app running (BASE_URL, default http://localhost:3000) and STAFF_CODE. The buyer is
// BUYER_PRIVATE_KEY or, on testnet, the deployer key; it is recorded as the demo wallet the app links to.
// Run: node --env-file=.env.local scripts/e2e.ts [offerId]   (mainnet: --mainnet)
import { readFileSync, writeFileSync } from 'node:fs'
import { createPublicClient, createWalletClient, formatUnits, type Hex, http, keccak256, parseGwei } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { hexToBlobId } from '../src/lib/blobId.ts'
import { NETWORK, chain, walrus } from '../src/lib/networks.ts'
import { cleanReview, reviewMessage } from '../src/lib/review.ts'
import { readBlob } from '../src/lib/walrus/index.ts'

if (NETWORK === 'mainnet' && !process.argv.includes('--mainnet')) throw new Error('Mainnet e2e spends real USDC: rerun with --mainnet')
const BASE = process.env.BASE_URL ?? 'http://localhost:3000'
const dep = JSON.parse(readFileSync('deployments.json', 'utf8'))[NETWORK]
const { abi } = JSON.parse(readFileSync('contracts/abi/EnuguFun.json', 'utf8'))
const c = { address: dep.contract as Hex, abi }
const pub = createPublicClient({ chain, transport: http() })
const buyer = createWalletClient({ account: privateKeyToAccount((process.env.BUYER_PRIVATE_KEY ?? process.env.DEPLOYER_PRIVATE_KEY) as Hex), chain, transport: http() })
const read = async (functionName: string, args: unknown[]) => pub.readContract({ ...c, functionName, args }) as Promise<Record<string, unknown>>
const doc = async (blobId: string) => JSON.parse(new TextDecoder().decode(await readBlob(blobId)))
const row = (k: string, v: unknown) => console.log(`${k.padEnd(18)} ${v}`)

row('network', `${chain.name} (${chain.id}), Walrus ${walrus.sui}`)
row('contract', `${c.address}  ${chain.blockExplorers.default.url}/address/${c.address}`)
const venueId = BigInt(dep.seed?.venueId ?? 1)
const venue = await read('getVenue', [venueId])
const manifestId = hexToBlobId(venue.manifestBlobId as Hex)
const manifest = await doc(manifestId)
row('manifest', `${manifestId}  (pointer on Arc for venue ${venueId}: ${manifest.name})`)
row('kit quilt', manifest.kit.quiltId)

// The offer: given as an argument, else the cheapest active one.
const ids: number[] = manifest.activities.flatMap((a: { offerIds: number[] }) => a.offerIds)
const offers = await Promise.all(ids.map(async (id) => ({ id, ...(await read('getOffer', [BigInt(id)])) }) as { id: number; price: bigint; active: boolean; offerBlobId: Hex }))
const chosen = process.argv[2] && !process.argv[2].startsWith('--') ? offers.find((o) => o.id === Number(process.argv[2])) : offers.filter((o) => o.active).sort((a, b) => Number(a.price - b.price))[0]
if (!chosen) throw new Error('no such offer')
const offerId = hexToBlobId(chosen.offerBlobId)
const offerDoc = await doc(offerId)
row('offer', `#${chosen.id} ${offerDoc.activityId} / ${offerDoc.option}, ${formatUnits(chosen.price, 18)} USDC, blob ${offerId}`)

// Purchase, timed from send to confirmation.
const f = await pub.estimateFeesPerGas()
const floor = parseGwei('20')
const fee = { maxFeePerGas: f.maxFeePerGas > floor ? f.maxFeePerGas : floor, maxPriorityFeePerGas: f.maxPriorityFeePerGas }
const hash = await buyer.writeContract({ ...c, functionName: 'purchase', args: [BigInt(chosen.id)], value: chosen.price, ...fee })
const sent = performance.now()
const tx = await pub.waitForTransactionReceipt({ hash, pollingInterval: 100 })
const settled = (performance.now() - sent) / 1000
if (tx.status !== 'success') throw new Error(`purchase reverted: ${hash}`)
row('purchase tx', `${hash}  settled in ${settled.toFixed(2)} s, fee ${formatUnits(tx.gasUsed * tx.effectiveGasPrice, 18)} USDC`)

// Receipt, then the same call again: the second must return the same receipt and send nothing.
const post = async () => {
  const res = await fetch(`${BASE}/api/receipt`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ txHash: hash }) })
  const body = await res.json()
  if (!res.ok) throw new Error(`/api/receipt ${res.status}: ${body.error}`)
  return body as { ticketId: number; receiptBlobId: string; anchorTx: string | null; already: boolean }
}
const t0 = performance.now()
const first = await post()
row('receipt blob', `${first.receiptBlobId}  ${walrus.walruscan}/blob/${first.receiptBlobId}  (${((performance.now() - t0) / 1000).toFixed(1)} s)`)
row('anchor tx', `${first.anchorTx}  ${chain.blockExplorers.default.url}/tx/${first.anchorTx}`)
const again = await post()
row('second call', again.already && again.receiptBlobId === first.receiptBlobId ? 'same receipt, nothing new sent (ok)' : `MISMATCH ${JSON.stringify(again)}`)

// Anchored? The ticket on Arc must point at the blob, and its hash must match the bytes on Walrus.
const ticket = await read('getTicket', [BigInt(first.ticketId)])
const bytes = await readBlob(first.receiptBlobId)
const ok = hexToBlobId(ticket.receiptBlobId as Hex) === first.receiptBlobId && ticket.receiptHash === keccak256(bytes)
row('ticket', `#${first.ticketId} owner ${ticket.owner}, status ${['None', 'Paid', 'Redeemed'][Number(ticket.status)]}`)
row('anchored on Arc', ok ? 'yes: blob ID and keccak256 match' : 'NO')
row('receipt', new TextDecoder().decode(bytes))

// Staff check the buyer in (twice: the second must send nothing), then the buyer reviews the visit:
// signed, stored on Walrus by /api/review, anchored on Arc by the buyer's own wallet.
const api = async <T>(path: string, body: unknown) => {
  const res = await fetch(`${BASE}${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const json = await res.json()
  if (!res.ok) throw new Error(`${path} ${res.status}: ${json.error}`)
  return json as T
}
type CheckIn = { tx: string | null; already: boolean }
const checkIn = await api<CheckIn>('/api/redeem', { ticketId: first.ticketId, staffCode: process.env.STAFF_CODE })
row('check-in tx', `${checkIn.tx}  ${chain.blockExplorers.default.url}/tx/${checkIn.tx}`)
const twice = await api<CheckIn>('/api/redeem', { ticketId: first.ticketId, staffCode: process.env.STAFF_CODE })
row('second check-in', twice.already ? 'already checked in, nothing sent (ok)' : `MISMATCH ${JSON.stringify(twice)}`)

const r = cleanReview(4, ['Friendly staff', 'Good value'])!
const signature = await buyer.signMessage({ message: reviewMessage(first.ticketId, r.rating, r.tags) })
const rv = await api<{ reviewBlobId: string; reviewBlobHex: Hex; reviewHash: Hex }>('/api/review', { ticketId: first.ticketId, ...r, signature })
row('review blob', `${rv.reviewBlobId}  ${walrus.walruscan}/blob/${rv.reviewBlobId}`)
const attach = await buyer.writeContract({ ...c, functionName: 'attachReview', args: [BigInt(first.ticketId), rv.reviewBlobHex, rv.reviewHash], ...fee })
const attached = await pub.waitForTransactionReceipt({ hash: attach })
row('review anchor tx', `${attach}  ${attached.status}`)
const after = await read('getTicket', [BigInt(first.ticketId)])
const reviewBytes = await readBlob(rv.reviewBlobId)
const reviewed =
  Number(after.status) === 2 && String(after.reviewBlobId).toLowerCase() === rv.reviewBlobHex.toLowerCase() && after.reviewHash === keccak256(reviewBytes)
row('review anchored', reviewed ? 'yes: checked in, blob ID and keccak256 match' : 'NO')
row('review', new TextDecoder().decode(reviewBytes))
// The query string bypasses the CDN's cached copy of /api/stats.
const stats = (await (await fetch(`${BASE}/api/stats?fresh=${Date.now()}`)).json()) as { bookings: number; reviews?: { ticketId: number }[] }
const listed = stats.reviews?.some((x) => x.ticketId === first.ticketId)
row('/api/stats', listed ? `lists it (${stats.bookings} bookings, ${stats.reviews!.length} reviews)` : `NO ${JSON.stringify(stats)}`)

// This buyer becomes the demo wallet behind the app's "See a real booking" link (a read-only view).
const all = JSON.parse(readFileSync('deployments.json', 'utf8'))
all[NETWORK].seed = { ...all[NETWORK].seed, demoBuyer: buyer.account.address }
writeFileSync('deployments.json', `${JSON.stringify(all, null, 2)}\n`)

if (!ok || !again.already || !twice.already || !reviewed || !listed) process.exit(1)
