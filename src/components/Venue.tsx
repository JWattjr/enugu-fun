'use client'
import { useMemo, useState } from 'react'
import { contract } from '@/lib/contract'
import { chain, links, walrus } from '@/lib/networks'
import { type Offer, priceLabel, useStats, useVenue, type VenueSource } from '@/lib/venue'
import { type Manifest, VenueMap } from '@/map/VenueMap'
import { ActivityCard } from './ActivityCard'
import { type Booking, Evidence } from './Evidence'

const pill = 'pointer-events-auto rounded-full border-2 border-amber-950 bg-amber-50 px-4 py-1.5 text-sm font-semibold text-amber-950 shadow-[0_3px_0_#451a03] hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300 aria-pressed:bg-amber-400'
const VENUE_ID = Number(process.env.NEXT_PUBLIC_VENUE_ID ?? 1)

// demo: play the flyover, then open the first featured activity and book it (the wallet still asks you
// to approve), then open the evidence panel. For screen recording: /?demo
export function Venue({ bundled, flyover: autoFlyover = false, demo = false }: { bundled: { manifest: Manifest; offers: Offer[] }; flyover?: boolean; demo?: boolean }) {
  const { data, refetch, isFetching } = useVenue(VENUE_ID, bundled)
  const [selected, setSelected] = useState<string | null>(null)
  const [flyover, setFlyover] = useState(autoFlyover || demo)
  const [kit, setKit] = useState<[number, number, boolean] | null>(null)
  const [evidence, setEvidence] = useState(false)
  const [picked, setPicked] = useState<Offer | null>(null)
  const [booking, setBooking] = useState<Booking | null>(null)
  const [demoStep, setDemoStep] = useState<'flyover' | 'booking' | 'done'>(demo ? 'flyover' : 'done')
  const prices = useMemo(
    () => Object.fromEntries((data?.manifest.activities ?? []).map((a) => [a.activityId, priceLabel(data!.offers.filter((o) => a.offerIds.includes(o.offerId) && o.active !== false).map((o) => o.price))])),
    [data],
  )

  if (!data)
    return (
      <div className="absolute inset-0 grid place-items-center" style={{ background: 'linear-gradient(#ffc58a, #ffe2b5 45%, #bde5f1)' }}>
        <p role="status" className="rounded-full border-2 border-amber-950 bg-amber-50 px-4 py-2 text-sm font-semibold">
          Reading the venue from Arc and Walrus…
        </p>
      </div>
    )

  const activity = data.manifest.activities.find((a) => a.activityId === selected)
  return (
    <div className="absolute inset-0">
      <VenueMap
        manifest={data.manifest}
        selectedActivityId={selected}
        onSelectActivity={(id) => setSelected((s) => (s === id ? null : id))}
        playFlyover={flyover}
        onFlyoverEnd={() => {
          setFlyover(false)
          if (demoStep !== 'flyover') return
          setDemoStep('booking')
          setTimeout(() => setSelected(data.manifest.flyover?.[0] ?? data.manifest.activities[0].activityId), 600)
        }}
        prices={prices}
        onKit={(a, b, done) => setKit([a, b, done])}
      />
      <Source source={data.source} kit={kit} retrying={isFetching} onRetry={() => void refetch()} />
      <div className="pointer-events-none absolute right-3 top-3 z-40 flex justify-end gap-2">
        {selected && (
          <button type="button" className={pill} onClick={() => setSelected(null)}>
            Back to map
          </button>
        )}
        <button
          type="button"
          className={pill}
          onClick={() => {
            setSelected(null)
            setFlyover((f) => !f)
          }}
        >
          {flyover ? 'Stop flyover' : 'Play flyover'}
        </button>
        <button type="button" className={pill} aria-pressed={evidence} onClick={() => setEvidence((e) => !e)}>
          Evidence
        </button>
      </div>
      {evidence && <Evidence source={data.source} offer={picked} booking={booking} onClose={() => setEvidence(false)} />}
      {activity && !flyover && (
        <ActivityCard
          key={activity.activityId}
          activity={activity}
          offers={data.offers}
          venueName={data.manifest.name}
          onClose={() => setSelected(null)}
          onPick={setPicked}
          autoBook={demoStep === 'booking'}
          onBooked={(b) => {
            setBooking(b)
            if (demoStep === 'booking' && b.receiptBlobId) {
              setDemoStep('done')
              setEvidence(true)
            }
          }}
        />
      )}
    </div>
  )
}

const link = 'underline decoration-amber-900/40 underline-offset-2 hover:decoration-amber-900'

// Where the map came from (Walrus via the pointer on Arc, or the bundled copy and why), and live
// numbers from Arc once they load. They are left out until then, never shown as a blank.
function Source({ source, kit, retrying, onRetry }: { source: VenueSource; kit: [number, number, boolean] | null; retrying: boolean; onRetry: () => void }) {
  const stats = useStats().data
  return (
    <p className="absolute left-3 top-14 z-40 max-w-[calc(100%-1.5rem)] sm:top-3 sm:max-w-[calc(100%-12rem)] rounded-xl border-2 border-amber-950 bg-amber-50/95 px-3 py-1.5 text-xs leading-snug text-amber-950">
      {source.kind === 'walrus' ? (
        <>
          Loaded from{' '}
          <a className={link} href={`${walrus.walruscan}/blob/${source.manifestBlobId}`} target="_blank" rel="noreferrer">
            Walrus
          </a>{' '}
          via the{' '}
          <a className={link} href={`${chain.blockExplorers.default.url}/address/${contract.address}`} target="_blank" rel="noreferrer">
            pointer on Arc
          </a>
          {kit && (!kit[2] ? ` · loading map pieces from Walrus ${kit[0]}/${kit[1]}` : kit[0] === kit[1] ? ` · all ${kit[1]} map pieces from Walrus` : ` · ${kit[0]}/${kit[1]} map pieces from Walrus, the rest from code`)}
        </>
      ) : (
        <>
          Showing the bundled copy ({source.reason}){' '}
          <button type="button" className={link} disabled={retrying} onClick={onRetry}>
            {retrying ? 'Retrying…' : 'Retry Arc and Walrus'}
          </button>
        </>
      )}
      {stats && stats.bookings > 0 && (
        <span className="block">
          {stats.bookings} {stats.bookings === 1 ? 'booking' : 'bookings'} paid on Arc
          {stats.reviews.length > 0 && ` · ${stats.reviews.length} verified ${stats.reviews.length === 1 ? 'review' : 'reviews'}`}
          {stats.latestReceipt && (
            <>
              {' · '}
              <a className={link} href={links.blob(stats.latestReceipt.blobId)} target="_blank" rel="noreferrer">
                latest receipt
              </a>
            </>
          )}
        </span>
      )}
    </p>
  )
}
