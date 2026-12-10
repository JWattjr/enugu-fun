import { Header } from '@/components/Header'
import { Venue } from '@/components/Venue'
import manifest from '@/data/nike-lake/manifest.json'
import offers from '@/data/nike-lake/offers.json'
import type { Offer } from '@/lib/venue'
import type { Manifest } from '@/map/VenueMap'

// The bundled copy is only a fallback: the page loads the venue from Walrus through its pointer on Arc.
// For screen recording: /?flyover starts the scripted flyover; /?demo plays it, then walks through a booking.
export default async function Home({ searchParams }: { searchParams: Promise<{ flyover?: string; demo?: string }> }) {
  const { flyover, demo } = await searchParams
  return (
    <main className="flex flex-1 flex-col">
      <h1 className="sr-only">Nike Lake Resort map: book activities in USDC on Arc</h1>
      <Header />
      <div className="relative min-h-[480px] flex-1">
        <Venue bundled={{ manifest: manifest as unknown as Manifest, offers: offers as Offer[] }} flyover={flyover !== undefined} demo={demo !== undefined} />
      </div>
    </main>
  )
}
