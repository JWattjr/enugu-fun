// A ticket as the app shows it: read from Arc, with its receipt and review read from Walrus through our
// proxy. Used by My tickets and the staff check-in page.
import { formatUnits, type PublicClient } from 'viem'
import type { Receipt } from '@/app/api/receipt/route'
import { hexToBlobId, ZERO32 } from './blobId'
import { contract } from './contract'
import type { Review } from './review'

export const STATUS = ['Unknown', 'Paid', 'Checked in']
export type TicketRow = {
  id: number
  owner: `0x${string}`
  status: number // 0 unknown, 1 paid, 2 checked in
  amount: string
  activity: string
  option: string
  receiptBlobId: string | null
  receipt: Receipt | null
  reviewBlobId: string | null
  review: Review | null
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(path)
  if (!res.ok) throw new Error(`${path}: ${res.status}`)
  return res.json()
}
const title = (id: string) => id.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())
const blob = (h: `0x${string}`) => (h === ZERO32 ? null : hexToBlobId(h))
export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`

export async function loadTicket(client: Pick<PublicClient, 'readContract'>, id: bigint): Promise<TicketRow> {
  const t = await client.readContract({ address: contract.address!, abi: contract.abi, functionName: 'getTicket', args: [id] })
  const receiptBlobId = blob(t.receiptBlobId)
  const reviewBlobId = blob(t.reviewBlobId)
  const [receipt, review, offer] = await Promise.all([
    receiptBlobId ? get<Receipt>(`/api/walrus/blobs/${receiptBlobId}`).catch(() => null) : null,
    reviewBlobId ? get<Review>(`/api/walrus/blobs/${reviewBlobId}`).catch(() => null) : null,
    t.status ? get<{ option: string; activityId: string }>(`/api/walrus/blobs/${hexToBlobId(t.offerBlobId)}`).catch(() => null) : null,
  ])
  return {
    id: Number(id),
    owner: t.owner,
    status: t.status,
    amount: formatUnits(t.amount, 18),
    activity: receipt?.activity ?? (offer ? title(offer.activityId) : `Offer ${t.offerId}`),
    option: receipt?.option ?? offer?.option ?? '',
    receiptBlobId,
    receipt,
    reviewBlobId,
    review,
  }
}
