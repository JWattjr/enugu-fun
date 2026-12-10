// Seeds Nike Lake: every map piece as a .glb in one Walrus quilt, the manifest and each offer as Walrus
// blobs (Blob objects owned by VENUE_SUI_ADDRESS), then addVenue, setManifest and setOffer on Arc.
// Safe to rerun: Walrus IDs come from content, and Arc is only written where a value differs.
// Run: node --env-file=.env.local scripts/seed.ts        (mainnet also needs --mainnet)
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { createPublicClient, createWalletClient, type Hex, http, parseGwei, parseUnits, zeroAddress } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { blobIdToHex } from '../src/lib/blobId.ts'
import { NETWORK, chain, walrus } from '../src/lib/networks.ts'
import { readBlob, readQuiltFile, storeBlob, storeQuilt } from '../src/lib/walrus/index.ts'
import { builders, glbName } from '../src/map/builders.ts'
import { geometryToGlb } from '../src/map/kit/glb.ts'
import { palette } from '../src/map/kit/shapes.ts'

if (NETWORK === 'mainnet' && !process.argv.includes('--mainnet')) throw new Error('Mainnet seeding spends real SUI, WAL and USDC: rerun with --mainnet')

// GLTFExporter writes .glb through the browser's FileReader; this is all of it that the exporter uses.
class NodeFileReader {
  result: ArrayBuffer | null = null
  onloadend: (() => void) | null = null
  readAsArrayBuffer(blob: Blob) {
    void blob.arrayBuffer().then((r) => {
      this.result = r
      this.onloadend?.()
    })
  }
}
;(globalThis as unknown as { FileReader: unknown }).FileReader ??= NodeFileReader

const VENUE_ID = 1n
const DIR = 'src/data/nike-lake'
type Piece = { source: string; footprint?: unknown }
type Offer = { offerId: number; price: number }
const manifest = JSON.parse(readFileSync(`${DIR}/manifest.json`, 'utf8'))
const offers: Offer[] = JSON.parse(readFileSync(`${DIR}/offers.json`, 'utf8'))
const all = JSON.parse(readFileSync('deployments.json', 'utf8'))
const dep = all[NETWORK]
if (!dep?.contract) throw new Error(`no EnuguFun deployment for ${NETWORK} in deployments.json`)
const { abi } = JSON.parse(readFileSync('contracts/abi/EnuguFun.json', 'utf8'))

// 1. Kit: every piece the manifest draws from code, exported to .glb, stored together as one quilt.
const colours = { ...palette, ...manifest.palette }
const b = builders as Record<string, (p: typeof palette) => Parameters<typeof geometryToGlb>[0]>
const sources = [...new Set((manifest.pieces as Piece[]).filter((p) => !p.footprint).flatMap((p) => [p.source, `${p.source}Leg`]))].filter((s) => b[s])
const files = await Promise.all(sources.map(async (s) => ({ identifier: glbName(s), data: new Uint8Array(await geometryToGlb(b[s](colours), s)) })))

// Deletable blobs are stored again (and paid for again) on every upload, so unchanged content is
// reused from the last run, keyed by a hash of what would be uploaded.
const hashes: Record<string, string> = dep.seed?.hashes ?? {}
const sha = (parts: (string | Uint8Array)[]) => parts.reduce((h, p) => h.update(p), createHash('sha256')).digest('hex')
type Stored = Awaited<ReturnType<typeof storeBlob>>
async function once<T extends Stored>(key: string, hash: string, prevStored: T | undefined, upload: () => Promise<T>): Promise<T> {
  if (hashes[key] === hash && prevStored?.blobId) return { ...prevStored, fresh: false }
  const s = await upload()
  hashes[key] = hash
  return s
}
const kit = await once('kit', sha(files.flatMap((f) => [f.identifier, f.data])), dep.seed?.kit && { ...dep.seed.kit, blobId: dep.seed.kit.quiltId, patches: [] }, () => storeQuilt(files))
console.log(`kit quilt ${kit.blobId}: ${files.length} .glb files, ${Math.round(files.reduce((n, f) => n + f.data.length, 0) / 1024)} KB${kit.fresh ? '' : ' (unchanged)'}`)
manifest.kit = { quiltId: kit.blobId, version: manifest.kit?.version ?? 1 }

// 2. Manifest and offers, one blob each (their IDs go on Arc as bytes32).
const manifestJson = JSON.stringify(manifest)
const stored = await once('manifest', sha([manifestJson]), dep.seed?.manifest, () => storeBlob(manifestJson))
console.log(`manifest ${stored.blobId}${stored.fresh ? '' : ' (unchanged)'}`)
const offerBlobs: Stored[] = []
for (const o of offers) offerBlobs.push(await once(`offer${o.offerId}`, sha([JSON.stringify(o)]), dep.seed?.offers?.[o.offerId], () => storeBlob(JSON.stringify(o))))
console.log(`offers ${offerBlobs.length} blobs, ${offerBlobs.filter((o) => o.fresh).length} uploaded`)

// 3. Arc: register the venue, point it at the manifest, publish each offer with its price.
const pub = createPublicClient({ chain, transport: http() })
const admin = createWalletClient({ account: privateKeyToAccount(process.env.DEPLOYER_PRIVATE_KEY as Hex), chain, transport: http() })
const operator = createWalletClient({ account: privateKeyToAccount(process.env.OPERATOR_PRIVATE_KEY as Hex), chain, transport: http() })
const contract = { address: dep.contract as Hex, abi }
const floor = parseGwei('20') // Arc's base fee floor
async function send(wallet: typeof admin, functionName: string, args: unknown[]) {
  const f = await pub.estimateFeesPerGas()
  const hash = await wallet.writeContract({ ...contract, functionName, args, maxFeePerGas: f.maxFeePerGas > floor ? f.maxFeePerGas : floor, maxPriorityFeePerGas: f.maxPriorityFeePerGas })
  const receipt = await pub.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error(`${functionName} reverted: ${hash}`)
  console.log(`  ${functionName}(${args.map(String).join(', ').slice(0, 70)}) ${hash}`)
  return hash
}
type Venue = { operator: Hex; manifestBlobId: Hex }
type OnchainOffer = { venueId: bigint; offerBlobId: Hex; price: bigint; active: boolean }
const prev = dep.seed?.txs ?? {}
const txs: Record<string, string> = { ...prev }
const venue = (await pub.readContract({ ...contract, functionName: 'getVenue', args: [VENUE_ID] })) as Venue
if (venue.operator === zeroAddress) txs.addVenue = await send(admin, 'addVenue', [VENUE_ID, operator.account.address])
else if (venue.operator.toLowerCase() !== operator.account.address.toLowerCase()) throw new Error(`venue ${VENUE_ID} already has another operator: ${venue.operator}`)
const manifestHex = blobIdToHex(stored.blobId)
if (venue.manifestBlobId !== manifestHex) txs.setManifest = await send(operator, 'setManifest', [VENUE_ID, manifestHex])
for (const [i, o] of offers.entries()) {
  const hex = blobIdToHex(offerBlobs[i].blobId)
  const price = parseUnits(String(o.price), 18) // native USDC has 18 decimals on Arc
  const cur = (await pub.readContract({ ...contract, functionName: 'getOffer', args: [BigInt(o.offerId)] })) as OnchainOffer
  if (cur.offerBlobId !== hex || cur.price !== price || !cur.active || cur.venueId !== VENUE_ID) txs[`setOffer${o.offerId}`] = await send(operator, 'setOffer', [BigInt(o.offerId), VENUE_ID, hex, price, true])
}

// 4. Record what went where; keep the bundled copy identical to what is on Walrus.
writeFileSync(`${DIR}/manifest.json`, JSON.stringify(manifest) + '\n')
all[NETWORK] = {
  ...dep,
  seed: {
    venueId: Number(VENUE_ID),
    operator: operator.account.address,
    venueSuiAddress: process.env.VENUE_SUI_ADDRESS,
    walrus: { aggregator: walrus.aggregator, epochs: walrus.epochs },
    kit: { quiltId: kit.blobId, objectId: kit.objectId ?? dep.seed?.kit?.objectId ?? null, files: files.length },
    manifest: { blobId: stored.blobId, objectId: stored.objectId ?? (dep.seed?.manifest?.blobId === stored.blobId ? dep.seed.manifest.objectId : null) },
    offers: Object.fromEntries(offers.map((o, i) => [o.offerId, { blobId: offerBlobs[i].blobId, objectId: offerBlobs[i].objectId ?? dep.seed?.offers?.[o.offerId]?.objectId ?? null }])),
    txs,
    hashes,
  },
}
writeFileSync('deployments.json', JSON.stringify(all, null, 2) + '\n')
console.log(`done: venue ${VENUE_ID} on ${chain.name}, ${Object.keys(txs).length - Object.keys(prev).length} new transactions`)

// 5. Warm the aggregator's cache: a quilt file's first read can take a minute, later reads are fast.
const t0 = Date.now()
const warm = await Promise.allSettled([...files.map((f) => readQuiltFile(kit.blobId, f.identifier)), readBlob(stored.blobId), ...offerBlobs.map((o) => readBlob(o.blobId))])
console.log(`warmed ${warm.filter((w) => w.status === 'fulfilled').length}/${warm.length} aggregator reads in ${Math.round((Date.now() - t0) / 1000)} s`)
