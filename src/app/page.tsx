import { Connect } from '@/components/Connect'
import { Venue } from '@/components/Venue'
import manifest from '@/data/nike-lake/manifest.json'
import offers from '@/data/nike-lake/offers.json'
import type { Offer } from '@/lib/venue'
import type { Manifest } from '@/map/VenueMap'

// The bundled copy is only a fallback: the page loads the venue from Walrus through its pointer on Arc.
// /?flyover starts the scripted flyover straight away (for screen recording).
export default async function Home({ searchParams }: { searchParams: Promise<{ flyover?: string }> }) {
  const { flyover } = await searchParams
  return (
    <main className="flex flex-1 flex-col">
      <header className="flex flex-wrap items-center justify-between gap-4 px-4 py-3">
        <div>
          <h1 className="text-xl font-bold">Enugu.fun</h1>
          <p className="text-sm text-amber-900">Everything you see is stored on Walrus. Everything you pay moves on Arc.</p>
        </div>
        <Connect />
      </header>
      <div className="relative min-h-[480px] flex-1">
        <Venue bundled={{ manifest: manifest as unknown as Manifest, offers: offers as Offer[] }} flyover={flyover !== undefined} />
      </div>
    </main>
  )
}
