'use client'
import { useEffect, useRef, useState } from 'react'
import { useConnection, usePublicClient, useSwitchChain, useWriteContract } from 'wagmi'
import type { ReceiptResponse } from '@/app/api/receipt/route'
import type { Stats } from '@/app/api/stats/route'
import { contract } from '@/lib/contract'
import { chain, links } from '@/lib/networks'
import { type Offer, priceLabel, useStats } from '@/lib/venue'
import type { Activity } from '@/map/VenueMap'
import { Connect } from './Connect'
import type { Booking } from './Evidence'
import { ReceiptView } from './Receipt'

type Step =
  | { step: 'idle' }
  | { step: 'wallet' }
  | { step: 'settling'; hash: `0x${string}` }
  | { step: 'receipt'; hash: `0x${string}`; settledMs: number }
  | { step: 'done'; hash: `0x${string}`; settledMs: number; r: ReceiptResponse }
  | { step: 'error'; message: string; hash?: `0x${string}` }

const btn = 'rounded-full border-2 border-amber-950 px-4 py-2 text-sm font-semibold shadow-[0_3px_0_#451a03] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300 disabled:opacity-60'
const link = 'underline decoration-amber-900/40 underline-offset-2 hover:decoration-amber-900'
const SUPPORT = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP?.replace(/\D/g, '')

// Remember purchases in this browser so My tickets can ask for a missing receipt later.
export function rememberPurchase(hash: string) {
  const list: string[] = JSON.parse(localStorage.getItem('enugu:purchases') ?? '[]')
  if (!list.includes(hash)) localStorage.setItem('enugu:purchases', JSON.stringify([hash, ...list].slice(0, 50)))
}

export function friendly(e: unknown) {
  const m = (e as { shortMessage?: string; message?: string }).shortMessage ?? (e as Error).message ?? String(e)
  if (/reject|denied|cancel/i.test(m)) return 'You cancelled it in your wallet.'
  if (/insufficient funds|exceeds the balance/i.test(m)) return 'Not enough test USDC for this price plus gas. Get some at faucet.circle.com (Arc Testnet).'
  return m.split('\n')[0]
}

export function ActivityCard(props: {
  activity: Activity
  offers: Offer[]
  venueName: string
  onClose: () => void
  onPick?: (offer: Offer | null) => void
  onBooked?: (b: Booking) => void
  autoBook?: boolean // demo mode: press Book by itself once a wallet is connected
}) {
  const { activity, offers, venueName, onClose } = props
  const { address, chainId } = useConnection()
  const client = usePublicClient({ chainId: chain.id })
  const { mutateAsync: write } = useWriteContract()
  const { mutateAsync: switchChain } = useSwitchChain()
  const options = offers.filter((o) => activity.offerIds.includes(o.offerId))
  const [pick, setPick] = useState(options.find((o) => o.active !== false)?.offerId ?? options[0]?.offerId)
  const [state, setState] = useState<Step>({ step: 'idle' })
  const offer = options.find((o) => o.offerId === pick)
  const reviews = useStats().data?.reviews.filter((r) => activity.offerIds.includes(r.offerId)) ?? []
  const busy = state.step === 'wallet' || state.step === 'settling' || state.step === 'receipt'
  useEffect(() => props.onPick?.(offer ?? null), [offer]) // eslint-disable-line react-hooks/exhaustive-deps

  async function book() {
    if (!offer || !client || !contract.address) return
    const c = { address: contract.address, abi: contract.abi }
    let hash: `0x${string}` | undefined
    try {
      if (chainId !== chain.id) await switchChain({ chainId: chain.id })
      // Pay exactly the price on Arc right now (the contract rejects anything else).
      const live = await client.readContract({ ...c, functionName: 'getOffer', args: [BigInt(offer.offerId)] })
      if (!live.active) throw new Error('This option is not on sale right now.')
      setState({ step: 'wallet' })
      hash = await write({ ...c, functionName: 'purchase', args: [BigInt(offer.offerId)], value: live.price, chainId: chain.id })
      const sent = performance.now() // timed from send to confirmation, for display only
      setState({ step: 'settling', hash })
      rememberPurchase(hash)
      const tx = await client.waitForTransactionReceipt({ hash, pollingInterval: 100 })
      const settledMs = performance.now() - sent
      if (tx.status !== 'success') throw new Error('The payment was reverted on Arc.')
      setState({ step: 'receipt', hash, settledMs })
      props.onBooked?.({ purchaseTx: hash, receiptBlobId: null, anchorTx: null })
      const res = await fetch('/api/receipt', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ txHash: hash }) })
      const body = await res.json()
      if (!res.ok) throw new Error(`Paid, but the receipt is not ready yet (${body.error}). It will appear in My tickets.`)
      setState({ step: 'done', hash, settledMs, r: body })
      props.onBooked?.({ purchaseTx: hash, receiptBlobId: body.receiptBlobId, anchorTx: body.anchorTx })
    } catch (e) {
      setState({ step: 'error', message: friendly(e), hash })
    }
  }

  // Demo mode: press Book once, a moment after the card opens with a wallet connected.
  const autoBooked = useRef(false)
  useEffect(() => {
    if (!props.autoBook || autoBooked.current || !address || !offer || state.step !== 'idle') return
    autoBooked.current = true
    const t = setTimeout(() => void book(), 1800)
    return () => clearTimeout(t)
  }, [props.autoBook, address, offer]) // eslint-disable-line react-hooks/exhaustive-deps

  const label = { idle: 'Book', wallet: 'Confirm in your wallet…', settling: 'Paying on Arc…', receipt: 'Saving receipt to Walrus…', done: 'Book again', error: 'Try again' }[state.step]
  const help = `Hi! I'd like help with ${activity.name}${offer ? ` (${offer.option})` : ''} at ${venueName}. (Enugu.fun demo)`

  return (
    <section aria-label={activity.name} className="absolute inset-x-3 bottom-3 z-40 max-h-[calc(100%-4.5rem)] overflow-y-auto rounded-2xl border-2 border-amber-950 bg-amber-50 p-4 text-amber-950 shadow-[0_4px_0_#451a03] sm:right-auto sm:w-96">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-bold">
          {activity.icon && <span aria-hidden>{activity.icon} </span>}
          {activity.name}
        </h2>
        <button type="button" aria-label="Close" onClick={onClose} className="-mr-1 -mt-1 rounded-full px-2 text-xl leading-none hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300">
          ×
        </button>
      </div>
      <p className="text-sm">{activity.description}</p>
      <p className="mt-1 text-xs font-semibold">{priceLabel(options.filter((o) => o.active !== false).map((o) => o.price))}</p>
      {reviews.length > 0 && <Verified reviews={reviews} />}

      <fieldset className="mt-3 space-y-1.5" disabled={busy}>
        <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-900">Options · demo prices</legend>
        {options.map((o) => (
          <label key={o.offerId} className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border-2 px-3 py-2 text-sm has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-amber-300 ${o.offerId === pick ? 'border-amber-950 bg-amber-100' : 'border-amber-950/30'} ${o.active === false ? 'opacity-50' : ''}`}>
            <span className="flex items-center gap-2">
              <input type="radio" name="option" className="accent-amber-700" checked={o.offerId === pick} disabled={o.active === false} onChange={() => setPick(o.offerId)} />
              {o.option}
            </span>
            <span className="font-semibold tabular-nums">{o.price.toFixed(2)} USDC</span>
          </label>
        ))}
      </fieldset>
      {offer && (
        <p className="mt-2 text-xs text-amber-900">
          {offer.terms}{' '}
          {offer.offerBlobId && (
            <a className={link} href={links.blob(offer.offerBlobId)} target="_blank" rel="noreferrer">
              Offer on Walrus
            </a>
          )}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {address ? (
          <button type="button" className={`${btn} bg-amber-400 hover:bg-amber-300`} disabled={busy || !offer || offer.active === false} onClick={book}>
            {label}
            {(state.step === 'idle' || state.step === 'done' || state.step === 'error') && offer && ` · ${offer.price.toFixed(2)} USDC`}
          </button>
        ) : (
          <Connect />
        )}
        {SUPPORT ? (
          <a className={`${btn} bg-amber-50 hover:bg-amber-100`} href={`https://wa.me/${SUPPORT}?text=${encodeURIComponent(help)}`} target="_blank" rel="noreferrer">
            Demo support
          </a>
        ) : (
          <button type="button" className={`${btn} bg-amber-50`} disabled title="Set NEXT_PUBLIC_SUPPORT_WHATSAPP to enable WhatsApp support">
            Demo support
          </button>
        )}
      </div>

      <div aria-live="polite" className="mt-3 empty:hidden">
        {state.step === 'settling' && <p className="text-sm">Payment sent. Waiting for Arc to confirm…</p>}
        {state.step === 'receipt' && <p className="text-sm">Paid in {(state.settledMs / 1000).toFixed(1)} s. Saving your receipt to Walrus and anchoring it on Arc…</p>}
        {state.step === 'done' && <ReceiptView receipt={state.r.receipt} receiptBlobId={state.r.receiptBlobId} anchorTx={state.r.anchorTx} settledMs={state.settledMs} />}
        {state.step === 'error' && (
          <p role="alert" className="text-sm text-red-800">
            {state.message}{' '}
            {state.hash && (
              <a className={link} href={links.tx(state.hash)} target="_blank" rel="noreferrer">
                Transaction
              </a>
            )}
          </p>
        )}
      </div>
    </section>
  )
}

// Reviews from tickets that staff checked in (the contract accepts no others), each stored on Walrus.
function Verified({ reviews }: { reviews: Stats['reviews'] }) {
  const avg = reviews.reduce((s, r) => s + r.rating, 0) / reviews.length
  const counts = new Map<string, number>()
  for (const r of reviews) for (const t of r.tags) counts.set(t, (counts.get(t) ?? 0) + 1)
  const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3)
  return (
    <p className="mt-1 text-xs" title="Only tickets that staff checked in can be reviewed. Each review is stored on Walrus and anchored on Arc.">
      <span className="font-semibold">Verified visits · demo:</span> <span className="text-amber-600">★</span> {avg.toFixed(1)} of 5 from {reviews.length} {reviews.length === 1 ? 'review' : 'reviews'}
      {top.length > 0 && ` · ${top.map(([t, n]) => (n > 1 ? `${t} ×${n}` : t)).join(', ')}`} ·{' '}
      <a className={link} href={links.blob(reviews.at(-1)!.blobId)} target="_blank" rel="noreferrer">
        latest on Walrus
      </a>
    </p>
  )
}
