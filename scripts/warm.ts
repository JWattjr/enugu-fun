// Warms the site's CDN after a deploy (each deploy starts with an empty cache): reads the venue's offers
// and map pieces once through the site's Walrus proxy, so visitors get them from the CDN instead of a
// cold Walrus aggregator. Run: node scripts/warm.ts https://enugu-fun.vercel.app
import { readFileSync } from 'node:fs'
import { NETWORK } from '../src/lib/networks.ts'
import { builders, glbName } from '../src/map/builders.ts'

const site = process.argv[2]?.replace(/\/$/, '')
if (!site) throw new Error('Usage: node scripts/warm.ts <site URL>')
const seed = JSON.parse(readFileSync('deployments.json', 'utf8'))[NETWORK].seed
const manifest = await (await fetch(`${site}/api/walrus/blobs/${seed.manifest.blobId}`)).json()

// Exactly the pieces the map asks for (useKit in src/map/VenueMap.tsx). Only real builder names: the
// aggregator doesn't answer 404 for a name missing from a quilt, it hangs until the request times out.
const sources = [...new Set<string>(manifest.pieces.filter((p: { footprint?: unknown }) => !p.footprint).flatMap((p: { source: string }) => [p.source, `${p.source}Leg`]))].filter((s) => s in builders)
const paths = [
  ...Object.values(seed.offers as Record<string, { blobId: string }>).map((o) => `blobs/${o.blobId}`),
  ...sources.map((s) => `blobs/by-quilt-id/${manifest.kit.quiltId}/${glbName(s)}`),
]
const started = performance.now()
const results = await Promise.all(
  paths.map(async (path) => {
    const t = performance.now()
    const res = await fetch(`${site}/api/walrus/${path}`)
    await res.arrayBuffer()
    return { path, status: res.status, cache: res.headers.get('x-vercel-cache') ?? '-', s: (performance.now() - t) / 1000 }
  }),
)
const found = results.filter((r) => r.status !== 404)
for (const r of found) console.log(`${r.status} ${r.cache.padEnd(5)} ${r.s.toFixed(1).padStart(5)} s  ${r.path.split('/').pop()}`)
console.log(`${found.length} files (${found.filter((r) => r.status === 200).length} ok) in ${((performance.now() - started) / 1000).toFixed(0)} s`)
