'use client'
import { useMemo, useState } from 'react'
import { type Manifest, VenueMap } from '@/map/VenueMap'

export type Offer = { offerId: number; venueId: number; activityId: string; option: string; price: number; terms: string; version: number }

const usdc = (n: number) => n.toFixed(2)
export function priceLabel(prices: number[]) {
  const lo = Math.min(...prices)
  const hi = Math.max(...prices)
  return `${lo === hi ? usdc(lo) : `${usdc(lo)}–${usdc(hi)}`} USDC · demo`
}

const pill = 'pointer-events-auto rounded-full border-2 border-amber-950 bg-amber-50 px-4 py-1.5 text-sm font-semibold text-amber-950 shadow-[0_3px_0_#451a03] hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300'

export function Venue({ manifest, offers, flyover: autoFlyover = false }: { manifest: Manifest; offers: Offer[]; flyover?: boolean }) {
  const [selected, setSelected] = useState<string | null>(null)
  const [flyover, setFlyover] = useState(autoFlyover)
  const prices = useMemo(
    () => Object.fromEntries(manifest.activities.map((a) => [a.activityId, priceLabel(offers.filter((o) => a.offerIds.includes(o.offerId)).map((o) => o.price))])),
    [manifest, offers],
  )
  const activity = manifest.activities.find((a) => a.activityId === selected)

  return (
    <div className="absolute inset-0">
      <VenueMap
        manifest={manifest}
        selectedActivityId={selected}
        onSelectActivity={(id) => setSelected((s) => (s === id ? null : id))}
        playFlyover={flyover}
        onFlyoverEnd={() => setFlyover(false)}
        prices={prices}
      />
      <div className="pointer-events-none absolute inset-x-3 top-3 z-40 flex justify-end gap-2">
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
