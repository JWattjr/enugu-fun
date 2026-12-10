import { useQuery } from '@tanstack/react-query'
import { formatUnits } from 'viem'
import { usePublicClient } from 'wagmi'
import type { Stats } from '@/app/api/stats/route'
import type { Manifest } from '@/map/VenueMap'
import { hexToBlobId, ZERO32 } from './blobId'
import { contract } from './contract'

export type Offer = {
  offerId: number
  venueId: number
  activityId: string
  option: string
  price: number // USDC; when read from Arc this is the on-chain price
  terms: string
  version: number
  active?: boolean
  offerBlobId?: string
}
export type VenueSource =
  | { kind: 'walrus'; manifestBlobId: string; offersFromWalrus: number }
  | { kind: 'bundled'; reason: string }
export type VenueData = { manifest: Manifest; offers: Offer[]; source: VenueSource }

const usdc = (n: number) => n.toFixed(2)
export function priceLabel(prices: number[]) {
  if (!prices.length) return 'Unavailable'
  const lo = Math.min(...prices)
  const hi = Math.max(...prices)
  return `${lo === hi ? usdc(lo) : `${usdc(lo)}–${usdc(hi)}`} USDC · demo`
}

async function json<T>(path: string): Promise<T> {
  const res = await fetch(path, { signal: AbortSignal.timeout(20_000) })
  if (!res.ok) throw new Error(`${path} returned ${res.status}`)
  return res.json()
}

// Bookings and verified-visit reviews for this venue: /api/stats reads them from Arc and checks each
// review's bytes on Walrus against its anchor.
export const useStats = () => useQuery<Stats>({ queryKey: ['stats'], queryFn: () => json<Stats>('/api/stats'), staleTime: 15_000 })

// The venue as published: manifest pointer and offer prices from Arc, their JSON from Walrus (through
// our /api/walrus proxy). If any of that fails the bundled copy is used, and the source says why.
export function useVenue(venueId: number, bundled: { manifest: Manifest; offers: Offer[] }) {
  const client = usePublicClient()
  return useQuery<VenueData>({
    queryKey: ['venue', venueId, contract.address],
    staleTime: Infinity,
    retry: false,
    queryFn: async () => {
      try {
        if (!client || !contract.address) throw new Error('no EnuguFun contract on this network')
        const c = { address: contract.address, abi: contract.abi }
        const venue = await client.readContract({ ...c, functionName: 'getVenue', args: [BigInt(venueId)] })
        if (venue.manifestBlobId === ZERO32) throw new Error('the venue has no manifest pointer on Arc yet')
        const manifestBlobId = hexToBlobId(venue.manifestBlobId)
        const manifest = await json<Manifest>(`/api/walrus/blobs/${manifestBlobId}`)
        let fromWalrus = 0
        const offers = await Promise.all(
          manifest.activities.flatMap((a) => a.offerIds).map(async (id) => {
            const o = await client.readContract({ ...c, functionName: 'getOffer', args: [BigInt(id)] })
            const offerBlobId = hexToBlobId(o.offerBlobId)
            const doc = await json<Offer>(`/api/walrus/blobs/${offerBlobId}`)
              .then((d) => (fromWalrus++, d))
              .catch(() => bundled.offers.find((b) => b.offerId === id)!)
            return { ...doc, offerId: id, price: Number(formatUnits(o.price, 18)), active: o.active, offerBlobId }
          }),
        )
        return { manifest, offers, source: { kind: 'walrus', manifestBlobId, offersFromWalrus: fromWalrus } }
      } catch (e) {
        const reason = (e as { shortMessage?: string }).shortMessage ?? (e as Error).message.split('\n')[0]
        return { ...bundled, source: { kind: 'bundled', reason } }
      }
    },
  })
}
