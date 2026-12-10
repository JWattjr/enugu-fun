'use client'
import { useState } from 'react'
import { useConnection, usePublicClient, useSignMessage, useSwitchChain, useWriteContract } from 'wagmi'
import { contract } from '@/lib/contract'
import { chain, links } from '@/lib/networks'
import { cleanReview, MAX_TAGS, type Review, reviewMessage, stars, TAGS } from '@/lib/review'
import { friendly } from './ActivityCard'

const link = 'underline decoration-amber-900/40 underline-offset-2 hover:decoration-amber-900'
const btn = 'rounded-full border-2 border-amber-950 bg-amber-400 px-4 py-1.5 text-sm font-semibold shadow-[0_3px_0_#451a03] hover:bg-amber-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300 disabled:opacity-60'
const ring = 'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300'

export function ReviewView({ review, blobId, tx }: { review: Pick<Review, 'rating' | 'tags'>; blobId: string; tx?: string | null }) {
  return (
    <p className="mt-2 text-sm">
      <span className="font-semibold">Verified-visit review: </span>
      <span className="text-amber-600" role="img" aria-label={`${review.rating} of 5 stars`}>
        {stars(review.rating)}
      </span>
      {review.tags.length > 0 && ` · ${review.tags.join(' · ')}`} ·{' '}
      <a className={link} href={links.blob(blobId)} target="_blank" rel="noreferrer">
        Review on Walrus
      </a>
      {tx && (
        <>
          {' · '}
          <a className={link} href={links.tx(tx)} target="_blank" rel="noreferrer">
            Anchored on Arc
          </a>
        </>
      )}
    </p>
  )
}

// Rate a checked-in visit. The owner signs the review (free, no gas), /api/review stores it on Walrus as
// a permanent blob, then the owner's wallet anchors it on Arc (attachReview: once, only after check-in).
export function ReviewForm({ ticketId, onDone }: { ticketId: number; onDone: () => void }) {
  const { chainId } = useConnection()
  const client = usePublicClient({ chainId: chain.id })
  const { mutateAsync: sign } = useSignMessage()
  const { mutateAsync: write } = useWriteContract()
  const { mutateAsync: switchChain } = useSwitchChain()
  const [rating, setRating] = useState(0)
  const [tags, setTags] = useState<string[]>([])
  const [step, setStep] = useState<'idle' | 'sign' | 'store' | 'anchor'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<{ review: Review; blobId: string; tx: string } | null>(null)
  const clean = cleanReview(rating, tags)

  async function post() {
    if (!clean || !client || !contract.address) return
    setError(null)
    try {
      setStep('sign')
      const signature = await sign({ message: reviewMessage(ticketId, clean.rating, clean.tags) })
      setStep('store')
      const res = await fetch('/api/review', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ticketId, ...clean, signature }) })
      const body = await res.json()
      if (!res.ok) throw new Error(body.error)
      setStep('anchor')
      if (chainId !== chain.id) await switchChain({ chainId: chain.id })
      const hash = await write({ address: contract.address, abi: contract.abi, functionName: 'attachReview', args: [BigInt(ticketId), body.reviewBlobHex, body.reviewHash], chainId: chain.id })
      const tx = await client.waitForTransactionReceipt({ hash })
      if (tx.status !== 'success') throw new Error('Anchoring the review was reverted on Arc.')
      setDone({ review: body.review, blobId: body.reviewBlobId, tx: hash })
      onDone()
    } catch (e) {
      setError(friendly(e))
    } finally {
      setStep('idle')
    }
  }

  if (done) return <ReviewView review={done.review} blobId={done.blobId} tx={done.tx} />
  const label = { idle: 'Sign and post review', sign: 'Sign in your wallet (free)…', store: 'Storing on Walrus…', anchor: 'Anchor it on Arc: confirm in your wallet…' }[step]
  return (
    <fieldset className="mt-3 space-y-2 border-t-2 border-amber-950/10 pt-3" disabled={step !== 'idle'}>
      <legend className="sr-only">Rate your visit</legend>
      <p className="text-sm font-semibold">Rate your visit. Staff checked you in, so it counts as a verified visit.</p>
      <div className="flex gap-1" role="group" aria-label="Stars">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" aria-label={`${n} of 5 stars`} aria-pressed={rating === n} onClick={() => setRating(n)} className={`rounded px-0.5 text-2xl leading-none ${n <= rating ? 'text-amber-600' : 'text-amber-900/30'} ${ring}`}>
            ★
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Tags, up to ${MAX_TAGS}`}>
        {TAGS.map((t) => {
          const on = tags.includes(t)
          return (
            <button key={t} type="button" aria-pressed={on} disabled={!on && tags.length >= MAX_TAGS} onClick={() => setTags(on ? tags.filter((x) => x !== t) : [...tags, t])} className={`rounded-full border-2 px-2.5 py-0.5 text-xs disabled:opacity-40 ${on ? 'border-amber-950 bg-amber-200 font-semibold' : 'border-amber-950/30'} ${ring}`}>
              {t}
            </button>
          )
        })}
      </div>
      <p className="text-xs text-amber-900">Only the stars and tags are stored, publicly, on Walrus. There is no text box on purpose.</p>
      <button type="button" className={btn} disabled={!clean} onClick={post}>
        {label}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-800">
          {error}
        </p>
      )}
    </fieldset>
  )
}
