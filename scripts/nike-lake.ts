// Builds the Nike Lake venue to scale and writes src/data/nike-lake/manifest.json and offers.json.
// Lake, island, wetland, roads and building footprints: OpenStreetMap (© OpenStreetMap contributors, ODbL),
// trimmed in scripts/data/nike-lake-osm.json. Activity positions: measured from satellite imagery and map
// pins (see README). 1 unit = 1 metre. Run: node scripts/nike-lake.ts
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { palette } from '../src/map/kit/shapes.ts'
import { inRing, type Path, type Ring, type Terrain, waterField, type XZ } from '../src/map/kit/terrain.ts'

type Osm = {
  bounds: { x0: number; x1: number; z0: number; z1: number }
  lake: Ring
  islands: Ring[]
  buildings: { id: number; ring: Ring; area: number }[]
  roads: { type: string; surface: string | null; line: XZ[] }[]
  wetlands: { ring: Ring }[]
}
const osm: Osm = JSON.parse(readFileSync('scripts/data/nike-lake-osm.json', 'utf8'))
const B = osm.bounds
// Source data is centred on the lake; the map is centred on its own bounds.
const C: XZ = [(B.x0 + B.x1) / 2, (B.z0 + B.z1) / 2]
const r1 = (v: number) => Math.round(v * 10) / 10
const at = ([x, z]: XZ): XZ => [r1(x - C[0]), r1(z - C[1])]

// Resort grounds (approximate, traced from imagery along Nike Hotel Drive and the shore), lake-centred.
const RESORT: Ring = [[-35, -140], [30, -215], [140, -285], [290, -290], [365, -160], [365, 40], [250, 75], [160, 45], [60, 45], [-15, 25]].map((p) => at(p as XZ))

const ROAD: Record<string, [number, keyof typeof palette]> = {
  primary: [10, 'rock'], secondary: [9, 'rock'], tertiary: [7, 'rock'], residential: [5, 'dirt'], unclassified: [5, 'dirt'],
  service: [4, 'dirt'], track: [3, 'dirt'], footway: [1.8, 'sand'], path: [1.5, 'sand'],
}
const paths: Path[] = osm.roads
  .filter((r) => ROAD[r.type])
  .map((r) => {
    const [width, color] = ROAD[r.type]
    return { pts: r.line.map(at), width, color: r.surface === 'unpaved' && color === 'rock' ? 'dirt' : color }
  })

const terrain: Terrain = {
  size: [B.x1 - B.x0, B.z1 - B.z0],
  water: [{ ring: osm.lake.map(at), holes: osm.islands.map((r) => r.map(at)) }],
  paths,
  areas: osm.wetlands.map((w) => ({ ring: w.ring.map(at), color: 'leafDark' as const })),
  rise: 3,
}
const sdf = waterField(terrain).at

type Motion = { type: 'bob' } | { type: 'loop'; radius: number; speed: number }
type Piece = { id: string; source: string; position: [number, number, number]; rotation?: [number, number, number]; scale?: number | [number, number, number]; motion?: Motion; footprint?: Ring; height?: number }
const pieces: Piece[] = []
const counts: Record<string, number> = {}
const id = (source: string) => `${source.split('/').pop()}-${(counts[source] = (counts[source] ?? 0) + 1)}`

// Buildings: resort ones get terracotta roofs, the neighbourhood around the lake gets mixed roofs.
const centre = (r: Ring): XZ => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length]
const footprints: Ring[] = []
for (const b of osm.buildings) {
  const ring = b.ring.map(at)
  const [cx, cz] = centre(ring)
  const resort = inRing(cx, cz, RESORT)
  const height = resort ? (b.area > 2500 ? 12 : b.area > 600 ? 8 : b.area > 200 ? 6 : 4.5) : b.area > 300 ? 7 : 4.5
  pieces.push({ id: id(resort ? 'building' : 'house'), source: resort ? 'building' : 'house', position: [r1(cx), 0, r1(cz)], footprint: ring, height })
  footprints.push(ring)
}

const insideAny = (x: number, z: number, pad: number) => footprints.some((f) => inRing(x, z, f) || f.some(([fx, fz]) => Math.hypot(fx - x, fz - z) < pad))

// Placement helpers, all in lake-centred metres (the same frame as the measurements), converted with at().
function add(source: string, p: XZ, o: { y?: number; ry?: number; s?: Piece['scale']; motion?: Motion } = {}) {
  const [x, z] = at(p)
  pieces.push({ id: id(source), source, position: [x, o.y ?? 0, z], rotation: [0, Math.round(o.ry ?? 0), 0], scale: o.s ?? 1, ...(o.motion && { motion: o.motion }) })
}
const rot = ([x, z]: XZ, deg: number): XZ => {
  const a = (deg * Math.PI) / 180
  return [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)]
}
const off = ([x, z]: XZ, [dx, dz]: XZ, deg = 0): XZ => {
  const [rx, rz] = rot([dx, dz], deg)
  return [x + rx, z + rz]
}
const wet = (p: XZ) => sdf(...at(p))

// Nearest shoreline point to p (rings of growing radius; the first ring that reaches the shore wins),
// pulled back 1 m onto land, with the direction pointing into the water.
function shore(p: XZ): { land: XZ; dir: XZ } {
  for (let r = 0; r < 300; r += 1) {
    let best: XZ | null = null
    for (let a = 0; a < 360; a += 3) {
      const q: XZ = [p[0] + r * Math.cos((a * Math.PI) / 180), p[1] + r * Math.sin((a * Math.PI) / 180)]
      if (Math.abs(wet(q)) < 0.8 && (!best || Math.abs(wet(q)) < Math.abs(wet(best)))) best = q
    }
    if (!best) continue
    const e = 2
    const g: XZ = [wet([best[0] + e, best[1]]) - wet([best[0] - e, best[1]]), wet([best[0], best[1] + e]) - wet([best[0], best[1] - e])]
    const n = Math.hypot(...g) || 1
    const dir: XZ = [-g[0] / n, -g[1] / n]
    return { land: [best[0] - dir[0], best[1] - dir[1]], dir }
  }
  throw new Error(`no shore near ${p}`)
}
// A loop on open water near c: centred on the deepest point within `search` metres, as wide as fits
// while staying `keep` metres off every shore.
function waterLoop(c: XZ, search: number, keep: number, maxR: number): { c: XZ; r: number } {
  let best = { c, d: 0 }
  for (let x = -search; x <= search; x += 2) for (let z = -search; z <= search; z += 2) {
    const q: XZ = [c[0] + x, c[1] + z]
    const d = -wet(q)
    if (d > best.d) best = { c: q, d }
  }
  return { c: best.c, r: Math.max(0, Math.min(maxR, Math.round(best.d - keep))) }
}
// Nearest spot to p where a circle of radius r is on land, off every building and clear of other activities.
function findFree(p: XZ, r: number): XZ {
  for (let ring = 0; ring < 160; ring += 3)
    for (let a = 0; a < 360; a += ring ? 10 : 360) {
      const q: XZ = [p[0] + ring * Math.cos((a * Math.PI) / 180), p[1] + ring * Math.sin((a * Math.PI) / 180)]
      const [x, z] = at(q)
      if (Math.abs(x) > (B.x1 - B.x0) / 2 - r - 4 || Math.abs(z) > (B.z1 - B.z0) / 2 - r - 4) continue
      if (wet(q) < r + 2) continue
      if ([0.35, 0.7, 1].some((k) => [...Array(24)].some((_, i) => insideAny(x + k * r * Math.cos(i / 3.82), z + k * r * Math.sin(i / 3.82), 1))) || insideAny(x, z, 2)) continue
      if (zones.some(([zp, zr]) => Math.hypot(zp[0] - q[0], zp[1] - q[1]) < zr + r)) continue
      return q
    }
  throw new Error(`no free spot near ${p}`)
}
const deg = ([x, z]: XZ) => (Math.atan2(x, z) * 180) / Math.PI // heading of a direction, for pieces whose front is +z

type Act = { activityId: string; name: string; description: string; icon: string; at: XZ; r: number; h: number; offers: [string, number][]; terms: string }
const acts: Act[] = []
const zones: [XZ, number][] = [] // areas kept clear of scattered trees

// --- Pool, courts and lawn games around the hotel (measured from 2026 imagery) ---
add('pool', [114, -15], { ry: 40 })
add('kidsPool', [129, -3], { ry: 40 })
for (const [dx, dz] of [[-16, -9], [-16, 9], [16, -9], [16, 9]] as XZ[]) add('umbrella', off([114, -15], [dx, dz], 40), { s: 1.3 })
add('figureB', off([114, -15], [3, -9], 40), { s: 1.5, ry: 200 })
add('figureC', off([114, -15], [-6, 9], 40), { s: 1.5, ry: 30 })
acts.push({ activityId: 'swimming-pool', name: 'Swimming pool', description: 'The big outdoor pool beside the hotel, with a children’s pool and loungers.', icon: '🏊', at: [114, -15], r: 20, h: 8, offers: [['Day pass', 0.2]], terms: 'Swimwear only in the water. Children under 12 swim with an adult.' })

add('tennisCourt', [76, 9], { ry: -27 })
add('figureA', off([76, 9], [2, 7], -27), { s: 1.5 })
add('figureB', off([76, 9], [-2, -8], -27), { s: 1.5, ry: 180 })
acts.push({ activityId: 'tennis', name: 'Tennis', description: 'A hard court by the pool. Rackets and balls can be borrowed.', icon: '🎾', at: [76, 9], r: 22, h: 6, offers: [['Court, 1 hour', 0.2]], terms: 'Non-marking shoes on court. Booking holds the court for one hour.' })

add('basketballCourt', [69, -21], { ry: -27 })
acts.push({ activityId: 'basketball', name: 'Basketball', description: 'Full-size outdoor court next to the tennis court.', icon: '🏀', at: [69, -21], r: 18, h: 7, offers: [['Court, 1 hour', 0.1]], terms: 'Ball provided. Booking holds the court for one hour.' })

add('volleyballCourt', [62, 38], { ry: -27 })
acts.push({ activityId: 'volleyball', name: 'Volleyball', description: 'Sand court on the lawn between the courts and the lake.', icon: '🏐', at: [62, 38], r: 14, h: 6, offers: [['Court, 1 hour', 0.1]], terms: 'Ball provided. Booking holds the court for one hour.' })

add('gazebo', [35, 16])
zones.push([[114, -15], 20], [[129, -3], 7], [[76, 9], 21], [[69, -21], 18], [[62, 38], 14], [[35, 16], 6])

// --- Lake: jetty, boats, cruise, fishing, crocodiles ---
const jet = shore([150, 25])
const jettyHeading = deg(jet.dir) + 180 // the jetty runs along its local -z
add('jetty', off(jet.land, [-jet.dir[0] * 2, -jet.dir[1] * 2]), { ry: jettyHeading, s: [1.8, 1.2, 3] })
const end = off(jet.land, [jet.dir[0] * 16, jet.dir[1] * 16])
add('pontoon', off(end, [jet.dir[1] * 5, -jet.dir[0] * 5]), { ry: deg(jet.dir) - 90, motion: { type: 'bob' } })
for (const k of [-1, 1, 2]) add('boat', off(end, [-jet.dir[1] * (3 + k * 2.2), jet.dir[0] * (3 + k * 2.2)]), { ry: deg(jet.dir) - 90, s: 1.3, motion: { type: 'bob' } })
add('figureA', off(jet.land, [jet.dir[0] * 9, jet.dir[1] * 9]), { y: 1.1, s: 1.5, ry: deg(jet.dir) })
const cruise = waterLoop(centre(osm.islands[0]), 90, 5, 30)
if (cruise.r >= 6) add('pontoon', cruise.c, { motion: { type: 'loop', radius: cruise.r, speed: 3 / cruise.r } })
const paddle = waterLoop([215, 200], 60, 3, 12)
if (paddle.r >= 4) add('boat', paddle.c, { s: 1.3, motion: { type: 'loop', radius: paddle.r, speed: -1.5 / paddle.r } })
zones.push([jet.land, 10])
acts.push({ activityId: 'boat-rides', name: 'Boat rides', description: 'Paddle boats from the hotel jetty, or a covered cruise on the lake past Nike Lake Island.', icon: '🚤', at: end, r: 22, h: 6, offers: [['Lake cruise, 30 minutes', 0.4], ['Paddle boat, 1 hour', 0.3]], terms: 'Life jackets must be worn. Children under 12 ride with an adult. Boats return by sunset.' })

const fish = shore([-10, 70])
add('fisher', fish.land, { ry: deg(fish.dir), s: 1.5 })
add('fisher', off(fish.land, [fish.dir[1] * 7, -fish.dir[0] * 7]), { ry: deg(fish.dir), s: 1.5 })
zones.push([fish.land, 8])
acts.push({ activityId: 'fishing', name: 'Fishing', description: 'Cast a line from the shaded bank of the lake’s western arm.', icon: '🎣', at: fish.land, r: 12, h: 5, offers: [['Rod hire, 2 hours', 0.2]], terms: 'Catch and release only. Stay on the bank.' })

const croc = waterLoop([10, 110], 45, 2, 8)
if (croc.r >= 3) add('crocodile', croc.c, { y: -0.25, s: 1.4, motion: { type: 'loop', radius: croc.r, speed: 0.8 / croc.r } })
const bask = shore([170, 110])
add('crocodile', off(bask.land, [bask.dir[0] * 1.5, bask.dir[1] * 1.5]), { y: -0.2, s: 1.4, ry: deg(bask.dir) - 90, motion: { type: 'bob' } })

// --- Adventure zone in the open ground north and east of the hotel (approximate positions) ---
const track = findFree([300, 15], 24)
add('trackRing', track, { s: [21, 1, 21] })
add('quad', track, { motion: { type: 'loop', radius: 18.4, speed: 0.32 } })
add('quad', track, { motion: { type: 'loop', radius: 18.4, speed: 0.27 } })
add('figureA', off(track, [-24, -12]), { s: 1.5, ry: 90 })
zones.push([track, 24])
acts.push({ activityId: 'quad-bikes', name: 'Quad bikes', description: 'Ride a quad bike around the dirt track and the resort grounds with a guide.', icon: '🏍️', at: track, r: 24, h: 6, offers: [['15 minutes', 0.35], ['30 minutes', 0.6]], terms: 'Helmet and closed shoes required. Riders must be 16 or older.' })

const paddock = findFree([100, -165], 26)
add('dirtPad', paddock, { s: [17, 1, 12] })
for (let x = -16; x <= 16; x += 2) for (const z of [-12, 12]) if (!(z === 12 && x < -12)) add('fence', off(paddock, [x + 1, z]))
for (let z = -11; z <= 11; z += 2) for (const x of [-18, 18]) add('fence', off(paddock, [x, z]), { ry: 90 })
add('horse', paddock, { s: 1.2, motion: { type: 'loop', radius: 8, speed: 0.4 } })
add('stable', off(paddock, [27, -4]), { ry: -90, s: 2.5 })
for (const [dx, dz] of [[24, 9], [25.5, 10.5]] as XZ[]) add('hayBale', off(paddock, [dx, dz]), { s: 1.3 })
add('figureC', off(paddock, [-14, 14]), { s: 1.5, ry: 180 })
zones.push([paddock, 26], [off(paddock, [27, -4]), 9])
acts.push({ activityId: 'horse-riding', name: 'Horse riding', description: 'Ride a calm horse around the paddock with a handler beside you.', icon: '🐎', at: paddock, r: 24, h: 6, offers: [['Paddock ride, 15 minutes', 0.3], ['Guided ride, 45 minutes', 0.75]], terms: 'Closed shoes required. A handler stays with every rider.' })

const range = findFree([205, -160], 32)
add('sandPad', range, { s: [30, 1, 10] })
for (const dz of [-5, 0, 5]) {
  add('archeryTarget', off(range, [-24, dz]), { ry: 90, s: 1.3 })
  add('hayBale', off(range, [-26, dz]), { ry: 90, s: 1.3 })
}
add('canopy', off(range, [22, 0]), { ry: 90, s: 2 })
add('figureB', off(range, [19, -3]), { s: 1.5, ry: -90 })
zones.push([range, 32])
acts.push({ activityId: 'archery', name: 'Archery', description: 'A 40-metre range with a coach and all the kit provided.', icon: '🏹', at: range, r: 30, h: 6, offers: [['20 arrows with a coach', 0.25]], terms: 'A coach is present at all times. Stay behind the shooting line until called.' })

const pb = findFree([255, -250], 20)
add('paintballField', pb)
add('figureA', off(pb, [-8, 3]), { s: 1.5, ry: 90 })
add('figureC', off(pb, [8, -3]), { s: 1.5, ry: -90 })
zones.push([pb, 20])
acts.push({ activityId: 'paintball', name: 'Paintball', description: 'Team games among inflatable bunkers at the arena on the north side of the grounds.', icon: '🎯', at: pb, r: 20, h: 6, offers: [['100 paintballs', 0.5]], terms: 'Masks on at all times inside the netting. Players must be 12 or older.' })

const climb = findFree([165, -222], 9)
add('climbingWall', climb, { ry: 160 })
add('figureB', off(climb, [0.5, -0.6], 160), { y: 3.2, s: 1.5, ry: -20 })
zones.push([climb, 9])
acts.push({ activityId: 'climbing-wall', name: 'Climbing wall', description: 'An 8-metre wall with routes for beginners and climbers, with a belay instructor.', icon: '🧗', at: climb, r: 10, h: 11, offers: [['3 climbs with belay', 0.25]], terms: 'Harness and helmet provided. An instructor belays every climb.' })

const udh = findFree([232, -110], 10)
add('upsideDownHouse', udh, { ry: 30, s: 3.5 }) // door faces the default camera (south-east)
add('figureA', off(udh, [5, 6]), { s: 1.5, ry: 200 })
add('figureC', off(udh, [6.5, 4.5]), { s: 1.5, ry: 230 })
zones.push([udh, 10])
acts.push({ activityId: 'upside-down-house', name: 'Upside Down House', description: 'Walk through a furnished house built upside down. Bring a camera.', icon: '🙃', at: udh, r: 10, h: 12, offers: [['Entry', 0.15]], terms: 'Guided entry in small groups. No running on the ceiling.' })

const bikes = findFree([222, -40], 6)
add('bikeRack', bikes, { ry: 90, s: 1.2 })
add('bike', off(bikes, [4, 3]), { ry: 20, s: 1.2 })
zones.push([bikes, 6])
acts.push({ activityId: 'cycling', name: 'Cycling', description: 'Hire a bike and ride the loop road around the resort.', icon: '🚲', at: bikes, r: 8, h: 5, offers: [['Bike hire, 1 hour', 0.15]], terms: 'Helmets provided. Ride on the road, not on the lawns.' })

const spa: XZ = [267.6, -57.1] // MMB Spa (map pin and its building)
acts.push({ activityId: 'spa', name: 'Spa', description: 'Massages and facials at the resort’s wellness spa.', icon: '💆', at: spa, r: 14, h: 11, offers: [['60-minute massage', 0.9], ['Facial', 0.7]], terms: 'Arrive 10 minutes early. Tell the therapist about any health conditions.' })

add('nike-lake/gate', [238, -15], { ry: 90 })
zones.push([[238, -15], 9])

// --- Clearance check: an activity must not sit on a building or in the water ---
for (const a of acts) {
  const [x, z] = at(a.at)
  const hits = [...Array(16)].map((_, i) => [x + (a.r * 0.6) * Math.cos(i / 2.55), z + (a.r * 0.6) * Math.sin(i / 2.55)]).filter(([px, pz]) => insideAny(px, pz, 1)).length
  if (a.activityId !== 'spa' && (hits || insideAny(x, z, 2))) console.warn(`! ${a.activityId} overlaps a building (${hits}/16)`)
  if (sdf(x, z) < 0 && a.activityId !== 'boat-rides') console.warn(`! ${a.activityId} is in the water`)
}

// --- Seeded scatter: dense trees along the water, lighter cover elsewhere; nothing on buildings, roads or activities ---
let seed = 11
const rand = () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const [W, D] = terrain.size
const roadPts = paths.flatMap((p) => p.pts.flatMap(([x, z], i) => (i ? [0.25, 0.5, 0.75, 1].map((t) => [p.pts[i - 1][0] + (x - p.pts[i - 1][0]) * t, p.pts[i - 1][1] + (z - p.pts[i - 1][1]) * t, p.width]) : [[x, z, p.width]])))
const zonesMap = zones.map(([p, r]) => [...at(p), r] as const)
const placed: XZ[] = []
const free = (x: number, z: number, gap: number) =>
  !insideAny(x, z, 3) &&
  roadPts.every(([px, pz, w]) => Math.hypot(x - px, z - pz) > w / 2 + 2.5) &&
  zonesMap.every(([zx, zz, r]) => Math.hypot(x - zx, z - zz) > r) &&
  placed.every(([px, pz]) => Math.hypot(x - px, z - pz) > gap)
function scatter(source: string, n: number, shoreBand: [number, number], gap: number, scale: [number, number], dense = 60) {
  for (let tries = 0, done = 0; done < n && tries < n * 60; tries++) {
    const x = (rand() - 0.5) * (W - 6)
    const z = (rand() - 0.5) * (D - 6)
    const s = sdf(x, z)
    if (s < shoreBand[0] || s > shoreBand[1] || rand() > (s < dense ? 0.95 : 0.3) || !free(x, z, gap)) continue
    pieces.push({ id: id(source), source, position: [r1(x), 0, r1(z)], rotation: [0, Math.round(rand() * 360), 0], scale: Math.round((scale[0] + rand() * (scale[1] - scale[0])) * 100) / 100 })
    placed.push([x, z])
    done++
  }
}
scatter('palm', 70, [4, 40], 7, [2.8, 3.6])
scatter('tree', 60, [6, 90], 6, [3.2, 4.2])
scatter('treeLow', 1000, [4, 9999], 5, [3, 4.6])
scatter('bush', 220, [3, 9999], 3, [2, 3])
scatter('rock', 30, [2, 9999], 4, [1.5, 2.5])

const toMap = (p: XZ) => at(p)
const view = (a: Act) => {
  const [x, z] = toMap(a.at)
  const dist = a.r * 2.4 + 28
  const v = [0.55, 0.62, 1].map((c) => c / Math.hypot(0.55, 0.62, 1))
  return { position: [r1(x + v[0] * dist), r1(v[1] * dist), r1(z + v[2] * dist)], lookAt: [r1(x), 0, r1(z)] }
}
let offerId = 0
const offers: { offerId: number; venueId: number; activityId: string; option: string; price: number; terms: string; version: number }[] = []
const manifest = {
  venueId: 1,
  name: 'Nike Lake Resort',
  version: 2,
  kit: { quiltId: null, version: 1 },
  palette,
  credits: 'Map data © OpenStreetMap contributors',
  terrain,
  pieces,
  activities: acts.map((a) => {
    const ids = a.offers.map(([option, price]) => {
      offers.push({ offerId: ++offerId, venueId: 1, activityId: a.activityId, option, price, terms: `${a.terms} Demo price for an illustrative booking.`, version: 1 })
      return offerId
    })
    const [x, z] = toMap(a.at)
    return { activityId: a.activityId, name: a.name, description: a.description, icon: a.icon, spot: [x, a.h, z], cameraTarget: view(a), offerIds: ids }
  }),
  flyover: ['boat-rides', 'swimming-pool', 'upside-down-house', 'quad-bikes', 'horse-riding', 'paintball'],
}

// Checks: every offer is a demo price of 0.10 to 1.00 USDC; flyover ids exist.
for (const o of offers) if (!(o.price >= 0.1 && o.price <= 1)) throw new Error(`offer ${o.offerId}: price out of demo range`)
for (const f of manifest.flyover) if (!acts.some((a) => a.activityId === f)) throw new Error(`flyover: unknown ${f}`)

mkdirSync('src/data/nike-lake', { recursive: true })
writeFileSync('src/data/nike-lake/manifest.json', JSON.stringify(manifest) + '\n')
writeFileSync('src/data/nike-lake/offers.json', JSON.stringify(offers, null, 2) + '\n')
const kb = Math.round(JSON.stringify(manifest).length / 1024)
console.log(`map ${W} x ${D} m, ${pieces.length} pieces (${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}), ${acts.length} activities, ${offers.length} offers, manifest ${kb} KB`)
console.log(`jetty ${jet.land.map(Math.round)}, cruise r=${cruise.r} at ${cruise.c}, paddle r=${paddle.r}, crocodile r=${croc.r} at ${croc.c}`)
for (const a of acts) console.log(`  ${a.activityId.padEnd(18)} lake-centred ${a.at.map(Math.round).join(', ')}`)
