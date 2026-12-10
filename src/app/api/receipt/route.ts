import { decodeEventLog, formatUnits, type Hex, keccak256, toBytes } from 'viem'
import { fees, operatorClient, publicClient } from '@/lib/arc'
import { blobIdToHex, hexToBlobId, ZERO32 } from '@/lib/blobId'
import { contract } from '@/lib/contract'
import { chain } from '@/lib/networks'
import { readBlob, storeBlob } from '@/lib/walrus'
import type { Manifest } from '@/map/VenueMap'

export const runtime = 'nodejs'
export const maxDuration = 60

export type Receipt = {
  receiptNo: string
  ticketId: number
  venue: string
  activity: string
  option: string
  amount: string
  buyer: string
  txHash: string
  chainId: number
  contract: string
  offerBlobId: string
  feeUsd: number
  issuedAt: string
}
export type ReceiptResponse = { ticketId: number; receiptBlobId: string; anchorTx: string | null; receipt: Receipt | null; already: boolean }

const c = { address: contract.address!, abi: contract.abi }
const text = async (blobId: string) => new TextDecoder().decode(await readBlob(blobId))

// The receipt already anchored on Arc for this ticket, if any (with the transaction that anchored it).
async function issued(ticketId: bigint, fromBlock: bigint): Promise<ReceiptResponse | null> {
  const t = await publicClient.readContract({ ...c, functionName: 'getTicket', args: [ticketId] })
  if (t.receiptBlobId === ZERO32) return null
  const receiptBlobId = hexToBlobId(t.receiptBlobId)
  const [events, doc] = await Promise.all([
    publicClient.getContractEvents({ ...c, eventName: 'ReceiptIssued', args: { ticketId }, fromBlock, toBlock: fromBlock + 100_000n }).catch(() => []),
    text(receiptBlobId).then((s) => JSON.parse(s) as Receipt).catch(() => null),
  ])
  return { ticketId: Number(ticketId), receiptBlobId, anchorTx: events[0]?.transactionHash ?? null, receipt: doc, already: true }
}

// POST { txHash } of a purchase: verify the TicketPurchased event on Arc, build the receipt from on-chain
// facts and the Walrus documents they point to, store it on Walrus and anchor it with issueReceipt.
// Calling it again for the same purchase returns the receipt already on Arc and spends nothing.
export async function POST(req: Request) {
  const { txHash } = ((await req.json().catch(() => ({}))) ?? {}) as { txHash?: string }
  if (!txHash || !/^0x[0-9a-fA-F]{64}$/.test(txHash)) return Response.json({ error: 'txHash must be a transaction hash' }, { status: 400 })
  try {
    const tx = await publicClient.waitForTransactionReceipt({ hash: txHash as Hex, timeout: 20_000 }).catch(() => null)
    if (!tx || tx.status !== 'success') return Response.json({ error: 'not a confirmed, successful transaction on Arc' }, { status: 400 })
    const purchase = tx.logs
      .filter((l) => l.address.toLowerCase() === c.address.toLowerCase())
      .map((l) => {
        try {
          return decodeEventLog({ abi: c.abi, data: l.data, topics: l.topics })
        } catch {
          return null
        }
      })
      .find((e) => e?.eventName === 'TicketPurchased')
    if (!purchase || purchase.eventName !== 'TicketPurchased') return Response.json({ error: 'this transaction did not buy a ticket' }, { status: 400 })
    const { ticketId, buyer, venueId, amount, offerBlobId } = purchase.args

    const done = await issued(ticketId, tx.blockNumber)
    if (done) return Response.json(done)

    // Deterministic content (time = the purchase block's), so a retry produces the same blob.
    const venue = await publicClient.readContract({ ...c, functionName: 'getVenue', args: [venueId] })
    const [manifest, offer, block] = await Promise.all([
      text(hexToBlobId(venue.manifestBlobId)).then((s) => JSON.parse(s) as Manifest),
      text(hexToBlobId(offerBlobId)).then((s) => JSON.parse(s) as { activityId: string; option: string }),
      publicClient.getBlock({ blockNumber: tx.blockNumber }),
    ])
    const receipt: Receipt = {
      receiptNo: `EF-${venueId}-${String(ticketId).padStart(6, '0')}`,
      ticketId: Number(ticketId),
      venue: manifest.name,
      activity: manifest.activities.find((a) => a.activityId === offer.activityId)?.name ?? offer.activityId,
      option: offer.option,
      amount: `${formatUnits(amount, 18)} USDC`,
      buyer,
      txHash,
      chainId: chain.id,
      contract: c.address,
      offerBlobId: hexToBlobId(offerBlobId),
      feeUsd: Number(Number(formatUnits(tx.gasUsed * tx.effectiveGasPrice, 18)).toFixed(6)), // gas is paid in USDC
      issuedAt: new Date(Number(block.timestamp) * 1000).toISOString(),
    }
    const json = JSON.stringify(receipt)
    const stored = await storeBlob(json, { permanent: true })

    try {
      const hash = await operatorClient().writeContract({ ...c, functionName: 'issueReceipt', args: [ticketId, blobIdToHex(stored.blobId), keccak256(toBytes(json))], ...(await fees()) })
      const r = await publicClient.waitForTransactionReceipt({ hash })
      if (r.status !== 'success') throw new Error(`issueReceipt reverted: ${hash}`)
      return Response.json({ ticketId: Number(ticketId), receiptBlobId: stored.blobId, anchorTx: hash, receipt, already: false } satisfies ReceiptResponse)
    } catch (e) {
      // ponytail: two calls racing for one ticket both upload; the loser's issueReceipt reverts and it
      // returns the winner's receipt. A per-ticket lock would avoid the extra upload if traffic grows.
      const winner = await issued(ticketId, tx.blockNumber)
      if (winner) return Response.json(winner)
      throw e
    }
  } catch (e) {
    console.error('receipt', e)
    return Response.json({ error: (e as Error).message.split('\n')[0] }, { status: 500 })
  }
}
