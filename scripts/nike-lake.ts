// Lays out the Nike Lake venue and writes src/data/nike-lake/manifest.json and offers.json.
// Run: node scripts/nike-lake.ts      (prices and layout are illustrative)
import { mkdirSync, writeFileSync } from 'node:fs'
import { palette } from '../src/map/kit/shapes.ts'
import { lakeSdf, type Terrain } from '../src/map/kit/terrain.ts'

const terrain: Terrain = {
  size: [96, 68],
  lake: [[-30, 2, 6], [-22, 4, 7.5], [-13, 4, 8.5], [-3, 5, 9], [7, 7, 8.5], [16, 10, 7], [24, 13, 5.5], [30, 15, 4]],
  paths: [
    [[-6, -14], [-1, -12.5], [0.8, -8], [2, -4.4]], // hotel -> jetty
    [[5.5, -16], [9, -11], [14, -7.5], [18, -7.5], [18, -9.3]], // hotel -> paddock gate
    [[-17.5, -15], [-26, -10], [-36, -5], [-40, 5], [-36, 14], [-28, 18], [-20, 21]], // hotel -> archery range
  ],
  flat: [[-6, -13, 13], [24, -14, 10], [-26, 23, 12], [2, -5, 4]],
  hills: 0.7,
}

type Motion = { type: 'bob' } | { type: 'loop'; radius: number; speed: number }
type Piece = { id: string; source: string; position: [number, number, number]; rotation: [number, number, number]; scale: number | [number, number, number]; motion?: Motion }

const pieces: Piece[] = []
const counts: Record<string, number> = {}
function add(source: string, x: number, z: number, o: { y?: number; ry?: number; s?: Piece['scale']; motion?: Motion } = {}) {
  counts[source] = (counts[source] ?? 0) + 1
  const r = (v: number) => Math.round(v * 100) / 100
  pieces.push({ id: `${source.split('/').pop()}-${counts[source]}`, source, position: [r(x), o.y ?? 0, r(z)], rotation: [0, Math.round(o.ry ?? 0), 0], scale: o.s ?? 1, ...(o.motion && { motion: o.motion }) })
}

// Hotel, pool umbrellas, jetty and boats.
add('nike-lake/hotel', -6, -17)
add('umbrella', -11.6, -8.4)
add('umbrella', -11.6, -10.9)
add('jetty', 2, -4.6, { ry: 180 })
add('boat', 3.4, 0.6, { ry: 90, motion: { type: 'bob' } })
add('boat', 0.6, 0.9, { ry: 90, motion: { type: 'bob' } })
add('boat', 3.6, -1.3, { ry: 80, motion: { type: 'bob' } })
add('boat', -12, 6, { motion: { type: 'loop', radius: 4, speed: 0.15 } })
add('boat', 12, 9.5, { motion: { type: 'loop', radius: 3, speed: -0.12 } })

// Horse paddock: dirt ground, fence with a gate in the south-west corner, a horse on a loop, stable and hay.
add('dirtPad', 24, -14, { s: [6.6, 1, 4.6] })
for (let x = 18; x <= 30; x += 2) add('fence', x, -19)
for (let x = 20; x <= 30; x += 2) add('fence', x, -9)
for (let z = -18; z <= -10; z += 2) add('fence', 17, z, { ry: 90 })
for (let z = -18; z <= -10; z += 2) add('fence', 31, z, { ry: 90 })
add('horse', 24, -14, { motion: { type: 'loop', radius: 3.4, speed: 0.5 } })
add('stable', 35.5, -14, { ry: -90 })
add('hayBale', 33.5, -19.5)
add('hayBale', 34.3, -18.4, { ry: 40 })
add('hayBale', 33.2, -9.6, { ry: 15 })

// Archery range: sand field, three targets facing the shooting line, a canopy and hay backstops.
add('sandPad', -26, 23, { s: [11, 1, 6.5] })
for (const z of [19.5, 23, 26.5]) {
  add('archeryTarget', -35, z, { ry: 90 })
  add('hayBale', -37, z, { ry: 90 })
}
add('canopy', -16.5, 23, { ry: 90 })

// Visitors.
add('figureA', 2.3, -0.4, { y: 0.7, ry: 170 })
add('figureB', -12.6, -6.6, { ry: 120 })
add('figureC', -3, -7.6, { ry: 200 })
add('figureB', 20, -7.6, { ry: 180 })
add('figureC', 21.2, -7.3, { ry: 210 })
add('figureA', -18.2, 21, { ry: -90 })
add('figureC', -18.2, 25, { ry: -90 })

// Seeded scatter of trees, palms, bushes and rocks, kept off the water, paths and activity areas.
let seed = 7
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const [W, D] = terrain.size
const zones = [[-19, -22, 7, -5.5], [15, -21, 38.5, -7], [-40, 15, -13, 31], [-1, -7, 5, 3]]
const pathPts = (terrain.paths ?? []).flatMap((p) => p.flatMap(([x, z], i) => (i ? [0.25, 0.5, 0.75, 1].map((t) => [p[i - 1][0] + (x - p[i - 1][0]) * t, p[i - 1][1] + (z - p[i - 1][1]) * t]) : [[x, z]])))
const placed: [number, number][] = pieces.map((p) => [p.position[0], p.position[2]])
const free = (x: number, z: number, gap: number) =>
  !zones.some(([a, b, c, d]) => x > a && x < c && z > b && z < d) &&
  pathPts.every(([px, pz]) => Math.hypot(x - px, z - pz) > 2.2) &&
  placed.every(([px, pz]) => Math.hypot(x - px, z - pz) > gap)

function scatter(source: string, n: number, shore: [number, number], gap: number, scale: [number, number]) {
  for (let tries = 0, done = 0; done < n && tries < 5000; tries++) {
    const x = (rand() - 0.5) * (W - 4)
    const z = (rand() - 0.5) * (D - 4)
    const s = lakeSdf(x, z, terrain.lake)
    if (s < shore[0] || s > shore[1] || !free(x, z, gap)) continue
    add(source, x, z, { ry: rand() * 360, s: Math.round((scale[0] + rand() * (scale[1] - scale[0])) * 100) / 100 })
    placed.push([x, z])
    done++
  }
}
scatter('palm', 16, [1.3, 4.5], 2.5, [0.95, 1.25])
scatter('tree', 70, [2.5, 99], 2.2, [0.85, 1.3])
scatter('bush', 26, [1.5, 99], 1.4, [0.8, 1.3])
scatter('rock', 14, [0.8, 99], 1.5, [0.7, 1.4])

const manifest = {
  venueId: 1,
  name: 'Nike Lake Resort',
  version: 1,
  kit: { quiltId: null, version: 1 },
  palette,
  terrain,
  pieces,
  activities: [
    {
      activityId: 'paddle-boats',
      name: 'Paddle boats',
      description: 'Pedal a boat out across Nike Lake from the hotel jetty.',
      spot: [2, 2.6, -1],
      cameraTarget: { position: [14, 10, 14], lookAt: [2, 0, -1] },
      offerIds: [1, 2],
    },
    {
      activityId: 'horse-riding',
      name: 'Horse riding',
      description: 'Ride a calm horse around the paddock with a handler beside you.',
      spot: [24, 3.6, -14],
      cameraTarget: { position: [36, 21, 7], lookAt: [25, 0, -14] },
      offerIds: [3, 4],
    },
    {
      activityId: 'archery',
      name: 'Archery',
      description: 'Shoot at the lakeside range with a coach and all the kit provided.',
      spot: [-26, 3.2, 23],
      cameraTarget: { position: [-9, 16, 42], lookAt: [-26, 0, 22] },
      offerIds: [5, 6],
    },
  ],
}

const terms = {
  'paddle-boats': 'Life jackets must be worn. Children under 12 ride with an adult. Boats return to the jetty by sunset.',
  'horse-riding': 'Closed shoes required. A handler stays with every rider. Rides pause in heavy rain.',
  archery: 'A coach is present at all times. Stay behind the shooting line until called.',
}
const offers = [
  [1, 'paddle-boats', '30 minutes', 0.25],
  [2, 'paddle-boats', '1 hour', 0.4],
  [3, 'horse-riding', 'Paddock ride, 15 minutes', 0.3],
  [4, 'horse-riding', 'Guided ride, 45 minutes', 0.75],
  [5, 'archery', '10 arrows', 0.1],
  [6, 'archery', '30 arrows with coaching', 0.35],
].map(([offerId, activityId, option, price]) => ({
  offerId,
  venueId: 1,
  activityId,
  option,
  price,
  terms: `${terms[activityId as keyof typeof terms]} Demo price for an illustrative booking.`,
  version: 1,
}))

// Checks: every offer is referenced, belongs to its activity, and is a demo price of 0.10 to 1.00 USDC.
for (const a of manifest.activities) for (const id of a.offerIds) if (offers.find((o) => o.offerId === id)?.activityId !== a.activityId) throw new Error(`offer ${id} missing for ${a.activityId}`)
for (const o of offers) if (!(Number(o.price) >= 0.1 && Number(o.price) <= 1)) throw new Error(`offer ${o.offerId}: price out of demo range`)
if (terrain.lake.length > 16) throw new Error('the water shader takes at most 16 lake circles')

mkdirSync('src/data/nike-lake', { recursive: true })
writeFileSync('src/data/nike-lake/manifest.json', JSON.stringify(manifest, null, 1) + '\n')
writeFileSync('src/data/nike-lake/offers.json', JSON.stringify(offers, null, 2) + '\n')
console.log(`manifest: ${pieces.length} pieces (${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}), offers: ${offers.length}`)
