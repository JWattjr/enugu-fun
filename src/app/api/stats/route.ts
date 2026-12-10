import { type Hex, keccak256 } from 'viem'
import { publicClient } from '@/lib/arc'
import { hexToBlobId, ZERO32 } from '@/lib/blobId'
import { contract } from '@/lib/contract'
import { cleanReview, type Review } from '@/lib/review'
import { readBlob } from '@/lib/walrus'

export const runtime = 'nodejs'

export type Stats = {
  bookings: number
  latestReceipt: { ticketId: number; blobId: string } | null
  reviews: { ticketId: number; offerId: number; rating: number; tags: string[]; blobId: string }[]
}

const c = { address: contract.address!, abi: contract.abi }
const VENUE = BigInt(process.env.NEXT_PUBLIC_VENUE_ID ?? 1)

// A review blob never changes once stored, so keep each one after checking it against its anchor
// (false when the bytes don't match). A failed read is not kept: Walrus may still be serving a new blob.
const checked = new Map<string, Review | false>()
async function review(blobId: string, hash: Hex) {
  if (!checked.has(blobId)) {
    const bytes = await readBlob(blobId)
    checked.set(blobId, keccak256(bytes) === hash ? (JSON.parse(new TextDecoder().decode(bytes)) as Review) : false)
  }
  return checked.get(blobId)
}

// GET: this venue's bookings, its latest receipt and every verified-visit review, read from Arc, with
// each review's bytes on Walrus checked against the hash anchored on Arc. Only stars and listed tags
// are passed on, whatever else a blob holds.
// ponytail: scans every ticket on each call (one read each); index the events once there are hundreds.
export async function GET() {
  try {
    const last = Number(await publicClient.readContract({ ...c, functionName: 'lastTicketId' }))
    const all = await Promise.all(
      Array.from({ length: last }, (_, i) => publicClient.readContract({ ...c, functionName: 'getTicket', args: [BigInt(i + 1)] }).then((t) => ({ ...t, id: i + 1 }))),
    )
    const mine = all.filter((t) => t.venueId === VENUE)
    const latest = mine.filter((t) => t.receiptBlobId !== ZERO32).at(-1)
    const reviews = await Promise.all(
      mine
        .filter((t) => t.reviewBlobId !== ZERO32)
        .map(async (t) => {
          const blobId = hexToBlobId(t.reviewBlobId)
          const doc = await review(blobId, t.reviewHash).catch(() => false as const)
          const ok = doc && doc.type === 'enugu.fun/review' && doc.ticketId === t.id ? cleanReview(doc.rating, doc.tags) : null
          return ok ? { ticketId: t.id, offerId: Number(t.offerId), ...ok, blobId } : null
        }),
    )
    const body: Stats = {
      bookings: mine.length,
      latestReceipt: latest ? { ticketId: latest.id, blobId: hexToBlobId(latest.receiptBlobId) } : null,
      reviews: reviews.filter((r) => r !== null),
    }
    return Response.json(body, { headers: { 'cache-control': 'public, s-maxage=10, stale-while-revalidate=300' } })
  } catch (e) {
    console.error('stats', e)
    return Response.json({ error: (e as Error).message.split('\n')[0] }, { status: 502 })
  }
}
