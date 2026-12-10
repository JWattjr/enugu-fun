'use client'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { formatUnits } from 'viem'
import { useConnection, usePublicClient } from 'wagmi'
import type { Receipt } from '@/app/api/receipt/route'
import { Connect } from '@/components/Connect'
import { Header } from '@/components/Header'
import { ReceiptView } from '@/components/Receipt'
import { hexToBlobId, ZERO32 } from '@/lib/blobId'
import { contract } from '@/lib/contract'
import { chain, links } from '@/lib/networks'

type Row = { id: number; status: string; amount: string; activity: string; option: string; receiptBlobId: string | null; receipt: Receipt | null }
const STATUS = ['Unknown', 'Paid', 'Redeemed']
const link = 'underline decoration-amber-900/40 underline-offset-2 hover:decoration-amber-900'
const btn = 'rounded-full border-2 border-amber-950 bg-amber-400 px-4 py-1.5 text-sm font-semibold shadow-[0_3px_0_#451a03] hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300 disabled:opacity-60'

async function get<T>(path: string): Promise<T> {
  const res = await fetch(path)
  if (!res.ok) throw new Error(`${path}: ${res.status}`)
  return res.json()
}
const title = (id: string) => id.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase())

// The wallet's tickets straight from Arc (ticketsOf + getTicket), each receipt read from Walrus.
export default function Tickets() {
  const { address: connected } = useConnection()
  // /tickets?address=0x… shows any wallet's tickets read-only (they are public on Arc anyway).
  const [viewAs, setViewAs] = useState<`0x${string}` | null>(null)
  useEffect(() => {
    const a = new URLSearchParams(location.search).get('address')
    if (a && /^0x[0-9a-fA-F]{40}$/.test(a)) setViewAs(a as `0x${string}`)
  }, [])
  const address = viewAs ?? connected
  const client = usePublicClient({ chainId: chain.id })
  const qc = useQueryClient()
  const [retrying, setRetrying] = useState(false)
  const tickets = useQuery({
    queryKey: ['tickets', address],
    enabled: Boolean(address && client && contract.address),
    queryFn: async (): Promise<Row[]> => {
      const c = { address: contract.address!, abi: contract.abi }
      const ids = await client!.readContract({ ...c, functionName: 'ticketsOf', args: [address!] })
      return Promise.all(
        [...ids].reverse().map(async (id) => {
          const t = await client!.readContract({ ...c, functionName: 'getTicket', args: [id] })
          const receiptBlobId = t.receiptBlobId === ZERO32 ? null : hexToBlobId(t.receiptBlobId)
          const [receipt, offer] = await Promise.all([
            receiptBlobId ? get<Receipt>(`/api/walrus/blobs/${receiptBlobId}`).catch(() => null) : null,
            get<{ option: string; activityId: string }>(`/api/walrus/blobs/${hexToBlobId(t.offerBlobId)}`).catch(() => null),
          ])
          return {
            id: Number(id),
            status: STATUS[t.status] ?? 'Unknown',
            amount: formatUnits(t.amount, 18),
            activity: receipt?.activity ?? (offer ? title(offer.activityId) : `Offer ${t.offerId}`),
            option: receipt?.option ?? offer?.option ?? '',
            receiptBlobId,
            receipt,
          }
        }),
      )
    },
  })

  // Purchases made in this browser whose receipt is missing: ask the receipt API again (it is idempotent).
  async function retry() {
    setRetrying(true)
    for (const txHash of JSON.parse(localStorage.getItem('enugu:purchases') ?? '[]') as string[])
      await fetch('/api/receipt', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ txHash }) }).catch(() => null)
    setRetrying(false)
    await qc.invalidateQueries({ queryKey: ['tickets'] })
  }

  const missing = tickets.data?.some((t) => !t.receiptBlobId)
  return (
    <main className="flex flex-1 flex-col">
      <Header />
      <div className="mx-auto w-full max-w-2xl flex-1 px-4 pb-8">
        <h1 className="mb-1 text-2xl font-bold">{viewAs ? `Tickets of ${viewAs.slice(0, 6)}…${viewAs.slice(-4)}` : 'My tickets'}</h1>
        <p className="mb-4 text-sm text-amber-900">
          Read from the{' '}
          <a className={link} href={links.address(contract.address ?? '')} target="_blank" rel="noreferrer">
            EnuguFun contract on Arc
          </a>
          . Receipts are stored on Walrus.
        </p>
        {!address && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-amber-950 bg-amber-50 p-4">
            <p className="text-sm">Connect the wallet you booked with to see its tickets.</p>
            <Connect />
          </div>
        )}
        {address && tickets.isPending && <p role="status">Loading your tickets from Arc…</p>}
        {tickets.isError && <p role="alert" className="text-red-800">Could not read tickets: {tickets.error.message}</p>}
        {tickets.data?.length === 0 && (
          <p>
            No tickets yet.{' '}
            <Link className={link} href="/">
              Pick an activity on the map
            </Link>
            .
          </p>
        )}
        {missing && (
          <button type="button" className={`${btn} mb-3`} disabled={retrying} onClick={retry}>
            {retrying ? 'Asking for missing receipts…' : 'Get missing receipts'}
          </button>
        )}
        <ol className="space-y-3">
          {tickets.data?.map((t) => (
            <li key={t.id} className="rounded-2xl border-2 border-amber-950 bg-amber-50 p-4 shadow-[0_3px_0_#451a03]">
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-bold">
                  Ticket #{t.id}: {t.activity}
                  {t.option && ` · ${t.option}`}
                </p>
                <p className="text-sm">
                  {t.amount} USDC · <span className="font-semibold">{t.status}</span>
                </p>
              </div>
              {t.receiptBlobId ? <ReceiptView receipt={t.receipt} receiptBlobId={t.receiptBlobId} anchorTx={null} /> : <p className="text-sm">Receipt pending.</p>}
            </li>
          ))}
        </ol>
      </div>
    </main>
  )
}
