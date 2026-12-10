import { type Hex, keccak256, toBytes } from 'viem'
import { publicClient } from '@/lib/arc'
import { blobIdToHex, hexToBlobId, ZERO32 } from '@/lib/blobId'
import { contract } from '@/lib/contract'
import { chain } from '@/lib/networks'
import { cleanReview, type Review, reviewMessage } from '@/lib/review'
import { readBlob, storeBlob } from '@/lib/walrus'
import type { Manifest } from '@/map/VenueMap'

export const runtime = 'nodejs'
export const maxDuration = 60

const c = { address: contract.address!, abi: contract.abi }
const doc = async <T,>(blobId: string) => JSON.parse(new TextDecoder().decode(await readBlob(blobId))) as T

// POST { ticketId, rating, tags, signature }: the owner of a checked-in ticket rates the visit, signing
// the review so nobody else can spend our Walrus storage in their name. It is stored as a permanent blob
// (the venue can't delete it); the owner's wallet then anchors it on Arc with attachReview, which the
// contract allows once per ticket and only after check-in.
export async function POST(req: Request) {
  const b = ((await req.json().catch(() => null)) ?? {}) as { ticketId?: unknown; rating?: unknown; tags?: unknown; signature?: unknown }
  const id = Number(b.ticketId)
  const r = cleanReview(b.rating, b.tags)
  if (!Number.isSafeInteger(id) || id < 1 || !r || typeof b.signature !== 'string' || !/^0x[0-9a-fA-F]+$/.test(b.signature))
    return Response.json({ error: 'Send ticketId, a rating from 1 to 5, up to 3 listed tags and the owner’s signature' }, { status: 400 })
  try {
    const t = await publicClient.readContract({ ...c, functionName: 'getTicket', args: [BigInt(id)] })
    if (t.status !== 2) return Response.json({ error: t.status === 0 ? `There is no ticket #${id}` : 'Only checked-in tickets can be reviewed' }, { status: 409 })
    if (t.reviewBlobId !== ZERO32) return Response.json({ error: 'This ticket already has a review' }, { status: 409 })
    const signed = await publicClient.verifyMessage({ address: t.owner, message: reviewMessage(id, r.rating, r.tags), signature: b.signature as Hex })
    if (!signed) return Response.json({ error: 'The signature is not from the ticket’s owner' }, { status: 401 })

    const venue = await publicClient.readContract({ ...c, functionName: 'getVenue', args: [t.venueId] })
    const [manifest, offer] = await Promise.all([doc<Manifest>(hexToBlobId(venue.manifestBlobId)), doc<{ activityId: string; option: string }>(hexToBlobId(t.offerBlobId))])
    const review: Review = {
      type: 'enugu.fun/review',
      version: 1,
      ticketId: id,
      venueId: Number(t.venueId),
      venue: manifest.name,
      offerId: Number(t.offerId),
      activity: manifest.activities.find((a) => a.activityId === offer.activityId)?.name ?? offer.activityId,
      option: offer.option,
      rating: r.rating,
      tags: r.tags,
      chainId: chain.id,
      contract: c.address,
    }
    const text = JSON.stringify(review)
    // ponytail: an owner can still make us store reviews they never anchor, by signing many different
    // ones; capping uploads per ticket would need server-side state.
    const stored = await storeBlob(text, { permanent: true })
    return Response.json({ review, reviewBlobId: stored.blobId, reviewBlobHex: blobIdToHex(stored.blobId), reviewHash: keccak256(toBytes(text)) })
  } catch (e) {
    console.error('review', e)
    return Response.json({ error: (e as Error).message.split('\n')[0] }, { status: 500 })
  }
}
