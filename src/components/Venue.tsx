'use client'
import { useMemo, useState } from 'react'
import { contract } from '@/lib/contract'
import { chain, walrus } from '@/lib/networks'
import { type Offer, useVenue, type VenueSource } from '@/lib/venue'
import { type Manifest, VenueMap } from '@/map/VenueMap'

const usdc = (n: number) => n.toFixed(2)
export function priceLabel(prices: number[]) {
  if (!prices.length) return 'Unavailable'
  const lo = Math.min(...prices)
  const hi = Math.max(...prices)
  return `${lo === hi ? usdc(lo) : `${usdc(lo)}–${usdc(hi)}`} USDC · demo`
}

const pill = 'pointer-events-auto rounded-full border-2 border-amber-950 bg-amber-50 px-4 py-1.5 text-sm font-semibold text-amber-950 shadow-[0_3px_0_#451a03] hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300'
const VENUE_ID = Number(process.env.NEXT_PUBLIC_VENUE_ID ?? 1)

export function Venue({ bundled, flyover: autoFlyover = false }: { bundled: { manifest: Manifest; offers: Offer[] }; flyover?: boolean }) {
  const { data } = useVenue(VENUE_ID, bundled)
  const [selected, setSelected] = useState<string | null>(null)
  const [flyover, setFlyover] = useState(autoFlyover)
  const [kit, setKit] = useState<[number, number, boolean] | null>(null)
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
        onFlyoverEnd={() => setFlyover(false)}
        prices={prices}
        onKit={(a, b, done) => setKit([a, b, done])}
      />
      <Source source={data.source} kit={kit} />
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
      </div>
      {activity && !flyover && (
        <section aria-live="polite" className="absolute bottom-3 left-3 z-40 max-w-sm rounded-2xl border-2 border-amber-950 bg-amber-50 p-4 shadow-[0_4px_0_#451a03]">
          <h2 className="text-lg font-bold">{activity.name}</h2>
          <p className="text-sm">{activity.description}</p>
          <p className="mt-1 text-sm font-semibold">{prices[activity.activityId]}</p>
        </section>
      )}
    </div>
  )
}

const link = 'underline decoration-amber-900/40 underline-offset-2 hover:decoration-amber-900'

// Where the map came from: Walrus via the pointer on Arc, or the bundled copy (and why).
function Source({ source, kit }: { source: VenueSource; kit: [number, number, boolean] | null }) {
  return (
    <p className="absolute left-3 top-3 z-40 max-w-[calc(100%-12rem)] rounded-xl border-2 border-amber-950 bg-amber-50/95 px-3 py-1.5 text-xs leading-snug text-amber-950">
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
          {kit && (!kit[2] ? ` · loading the Walrus kit ${kit[0]}/${kit[1]}` : kit[0] === kit[1] ? ` · all ${kit[1]} piece types from the Walrus kit` : ` · ${kit[0]}/${kit[1]} piece types from the Walrus kit, the rest from code`)}
        </>
      ) : (
        <>Showing the bundled copy: {source.reason}</>
      )}
    </p>
  )
}
