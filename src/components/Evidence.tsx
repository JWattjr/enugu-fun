import type { ReactNode } from 'react'
import { contract, deployment } from '@/lib/contract'
import { chain, links } from '@/lib/networks'
import type { Offer, VenueSource } from '@/lib/venue'

export type Booking = { purchaseTx: string; receiptBlobId: string | null; anchorTx: string | null }

const link = 'underline decoration-amber-900/40 underline-offset-2 hover:decoration-amber-900'
const short = (s: string) => `${s.slice(0, 6)}…${s.slice(-4)}`

function A({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className={link} href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  )
}

function Row({ step, arc, walrus }: { step: string; arc: ReactNode; walrus: ReactNode }) {
  return (
    <li className="grid grid-cols-[5.5rem_1fr] gap-x-2 border-t border-amber-950/15 py-2 first:border-0">
      <p className="font-bold">{step}</p>
      <div className="space-y-0.5">
        <p>
          <span className="font-semibold">Arc:</span> {arc}
        </p>
        <p>
          <span className="font-semibold">Walrus:</span> {walrus}
        </p>
      </div>
    </li>
  )
}

// Every step of the story with its proof: the Arc transaction and the Walrus blob, linked to explorers.
export function Evidence({ source, offer, booking, onClose }: { source: VenueSource; offer: Offer | null; booking: Booking | null; onClose: () => void }) {
  const seed = deployment?.seed
  const manifestBlobId = source.kind === 'walrus' ? source.manifestBlobId : seed?.manifest.blobId
  const offerTx = offer && seed?.txs[`setOffer${offer.offerId}`]
  const muted = (s: string) => <span className="text-amber-900/70">{s}</span>
  return (
    <section aria-label="Evidence" className="absolute right-3 top-14 z-40 max-h-[calc(100%-4.5rem)] w-[min(24rem,calc(100%-1.5rem))] overflow-y-auto rounded-2xl border-2 border-amber-950 bg-amber-50 p-4 text-xs text-amber-950 shadow-[0_4px_0_#451a03]">
      <div className="mb-1 flex items-start justify-between gap-2">
        <h2 className="text-base font-bold">Evidence</h2>
        <button type="button" aria-label="Close evidence" onClick={onClose} className="-mr-1 -mt-1 rounded-full px-2 text-xl leading-none hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300">
          ×
        </button>
      </div>
      <p className="mb-2">
        Contract <A href={links.address(contract.address ?? '')}>{short(contract.address ?? '')}</A> on {chain.name}.
        {seed?.venueSuiAddress && (
          <>
            {' '}
            Files owned by the venue on Sui: <A href={links.suiAccount(seed.venueSuiAddress)}>{short(seed.venueSuiAddress)}</A>.
          </>
        )}
      </p>
      <ol>
        <Row
          step="Map"
          arc={seed?.txs.setManifest ? <A href={links.tx(seed.txs.setManifest)}>setManifest {short(seed.txs.setManifest)}</A> : muted('not set')}
          walrus={
            <>
              {manifestBlobId ? <A href={links.blob(manifestBlobId)}>manifest {short(manifestBlobId)}</A> : muted('none')}
              {seed?.kit.quiltId && (
                <>
                  {' · '}
                  <A href={links.blob(seed.kit.quiltId)}>kit quilt {short(seed.kit.quiltId)}</A>
                </>
              )}
            </>
          }
        />
        <Row
          step="Offer"
          arc={offerTx ? <A href={links.tx(offerTx)}>setOffer #{offer.offerId} {short(offerTx)}</A> : muted('pick an activity option')}
          walrus={offer?.offerBlobId ? <A href={links.blob(offer.offerBlobId)}>offer {short(offer.offerBlobId)}</A> : muted('pick an activity option')}
        />
        <Row
          step="Purchase"
          arc={
            booking ? (
              <A href={links.tx(booking.purchaseTx)}>purchase {short(booking.purchaseTx)}</A>
            ) : (
              <>
                {muted('book an activity')}
                {seed?.demoBuyer && (
                  <>
                    {muted(', or ')}
                    <A href={`/tickets?address=${seed.demoBuyer}`}>see a real booking</A>
                  </>
                )}
              </>
            )
          }
          walrus={offer?.offerBlobId && booking ? <A href={links.blob(offer.offerBlobId)}>paid against offer {short(offer.offerBlobId)}</A> : muted('book an activity')}
        />
        <Row
          step="Receipt"
          arc={booking?.anchorTx ? <A href={links.tx(booking.anchorTx)}>issueReceipt {short(booking.anchorTx)}</A> : muted(booking ? 'anchoring…' : 'after booking')}
          walrus={booking?.receiptBlobId ? <A href={links.blob(booking.receiptBlobId)}>receipt {short(booking.receiptBlobId)}</A> : muted(booking ? 'storing…' : 'after booking')}
        />
      </ol>
    </section>
  )
}
