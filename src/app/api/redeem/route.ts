import { createHash, timingSafeEqual } from 'node:crypto'
import { fees, operatorClient, publicClient } from '@/lib/arc'
import { contract } from '@/lib/contract'

export const runtime = 'nodejs'
export const maxDuration = 30

const c = { address: contract.address!, abi: contract.abi }
const digest = (s: string) => createHash('sha256').update(s).digest()

// POST { ticketId, staffCode }: staff check a visitor in. The venue's operator key sends redeem on Arc,
// which the contract allows once per paid ticket and only from that operator. A repeat says so.
export async function POST(req: Request) {
  const code = process.env.STAFF_CODE
  if (!code) return Response.json({ error: 'Check-in is not set up: STAFF_CODE is missing on the server' }, { status: 503 })
  const b = ((await req.json().catch(() => null)) ?? {}) as { ticketId?: unknown; staffCode?: unknown }
  // Hashing first gives equal-length buffers, so the comparison takes the same time whatever was typed.
  if (typeof b.staffCode !== 'string' || !timingSafeEqual(digest(b.staffCode), digest(code))) return Response.json({ error: 'Wrong staff code' }, { status: 401 })
  const id = Number(b.ticketId)
  if (!Number.isSafeInteger(id) || id < 1) return Response.json({ error: 'ticketId must be a ticket number' }, { status: 400 })
  const ticket = () => publicClient.readContract({ ...c, functionName: 'getTicket', args: [BigInt(id)] })
  try {
    const t = await ticket()
    if (t.status === 0) return Response.json({ error: `There is no ticket #${id}` }, { status: 404 })
    if (t.status === 2) return Response.json({ ticketId: id, tx: null, already: true })
    try {
      const hash = await operatorClient().writeContract({ ...c, functionName: 'redeem', args: [BigInt(id)], ...(await fees()) })
      const r = await publicClient.waitForTransactionReceipt({ hash })
      if (r.status !== 'success') throw new Error(`redeem reverted: ${hash}`)
      return Response.json({ ticketId: id, tx: hash, already: false })
    } catch (e) {
      // Two check-ins of one ticket at once: the second redeem reverts because the first got in.
      if ((await ticket()).status === 2) return Response.json({ ticketId: id, tx: null, already: true })
      throw e
    }
  } catch (e) {
    console.error('redeem', e)
    return Response.json({ error: (e as Error).message.split('\n')[0] }, { status: 500 })
  }
}
