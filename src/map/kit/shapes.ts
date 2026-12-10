import {
  BoxGeometry,
  BufferGeometry,
  CapsuleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Path,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Warm late-afternoon palette, 16 colours. A venue manifest can override any of them.
export const palette = {
  grass: '#8cc152',
  grassDark: '#64a043',
  sand: '#efd59f',
  dirt: '#c48d5b',
  water: '#46b8cc',
  waterDeep: '#257fa3',
  foam: '#f7fcf6',
  wood: '#a86a40',
  woodDark: '#6b4128',
  roof: '#dc6440',
  wall: '#f6e7c6',
  leaf: '#4fa046',
  leafDark: '#2f7542',
  rock: '#aba59c',
  accent: '#f6b537',
  skin: '#8a573a',
}
export type Palette = typeof palette

// Every piece is ONE non-indexed geometry with per-vertex colour. A single shared material then
// renders the whole map in any style, pieces instance cheaply, and they export to .glb unchanged.
export function paint(g: BufferGeometry, color: string) {
  const geo = g.index ? g.toNonIndexed() : g
  geo.deleteAttribute('uv')
  const c = new Color(color)
  const colors = new Float32Array(geo.attributes.position.count * 3)
  for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i)
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return geo
}

export const merge = (...parts: BufferGeometry[]) => mergeGeometries(parts)!

const ball = (r: number, x: number, y: number, z: number, detail = 1) => new IcosahedronGeometry(r, detail).translate(x, y, z)
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new BoxGeometry(w, h, d).translate(x, y, z)
const rod = (r: number, len: number, x: number, y: number, z: number) => new CylinderGeometry(r, r, len, 6).translate(x, y, z)

// Court lines: a rectangle outline plus any extra lines, as thin white strips at height y.
function lines(p: Palette, w: number, l: number, y: number, extra: [number, number, number, number][] = [], t = 0.08) {
  return [[0, -l / 2, w, t], [0, l / 2, w, t], [-w / 2, 0, t, l], [w / 2, 0, t, l], ...extra].map(([x, z, lw, ll]) => paint(box(lw, 0.02, ll, x, y, z), p.foam))
}

function hut(p: Palette) {
  return merge(
    paint(new RoundedBoxGeometry(2.2, 1.5, 1.8, 2, 0.06).translate(0, 0.75, 0), p.wall),
    paint(new ConeGeometry(1.75, 1.1, 4).rotateY(Math.PI / 4).scale(1, 1, 0.85).translate(0, 2.05, 0), p.roof),
    paint(box(0.5, 0.9, 0.06, 0, 0.45, 0.91), p.woodDark),
    paint(box(0.45, 0.4, 0.06, -0.65, 0.9, 0.91), p.waterDeep),
    paint(box(0.45, 0.4, 0.06, 0.65, 0.9, 0.91), p.waterDeep),
  )
}

// Paintball: inflatable bunkers (drums, wedges, blocks) in a 30 x 20 m field with net posts around it.
function paintballField(p: Palette) {
  const parts: BufferGeometry[] = [paint(box(30, 0.2, 20, 0, -0.02, 0), p.grassDark)]
  const bunkers: [string, number, number, string][] = [
    ['drum', -9, -4, p.accent], ['drum', 9, 4, p.accent], ['wedge', -4, 5, p.roof], ['wedge', 4, -5, p.roof],
    ['block', 0, 0, p.water], ['block', -12, 5, p.water], ['block', 12, -5, p.water], ['drum', -3, -7, p.roof], ['drum', 3, 7, p.roof],
  ]
  for (const [kind, x, z, c] of bunkers)
    parts.push(paint(kind === 'drum' ? new CylinderGeometry(0.9, 0.9, 1.8, 12).translate(x, 0.9, z) : kind === 'wedge' ? new ConeGeometry(1.4, 1.9, 3).translate(x, 0.95, z) : new RoundedBoxGeometry(2.6, 1.3, 1.2, 2, 0.3).translate(x, 0.65, z), c))
  for (let i = 0; i <= 6; i++) for (const z of [-10, 10]) parts.push(paint(rod(0.08, 4, -15 + i * 5, 2, z), p.woodDark))
  for (const x of [-15, 15]) for (const z of [-5, 0, 5]) parts.push(paint(rod(0.08, 4, x, 2, z), p.woodDark))
  return merge(...parts)
}

// Climbing wall: an 8 m tilted panel with coloured holds, frame posts and a crash mat. Climbs face +z.
function climbingWall(p: Palette) {
  const parts: BufferGeometry[] = [
    paint(box(6, 8, 0.5, 0, 4, 0).rotateX(-0.12), p.wood),
    paint(rod(0.15, 8.6, -3.2, 4.3, -0.6), p.woodDark),
    paint(rod(0.15, 8.6, 3.2, 4.3, -0.6), p.woodDark),
    paint(box(7, 0.4, 3, 0, 0.2, 2), p.water),
  ]
  const colors = [p.accent, p.roof, p.water, p.leaf]
  for (let i = 0; i < 28; i++) {
    const x = -2.6 + ((i * 37) % 52) / 10
    const y = 0.8 + ((i * 53) % 70) / 10
    parts.push(paint(ball(0.16, x, y, 0.3 + y * 0.12, 0), colors[i % 4]))
  }
  return merge(...parts)
}

const wheel = (x: number, y: number, z: number, r: number) => new CylinderGeometry(r, r, 0.3, 12).rotateX(Math.PI / 2).translate(x, y, z)

function bike(p: Palette, dz = 0) {
  return [
    paint(new TorusGeometry(0.33, 0.04, 5, 14).translate(0.5, 0.36, dz), p.woodDark),
    paint(new TorusGeometry(0.33, 0.04, 5, 14).translate(-0.5, 0.36, dz), p.woodDark),
    paint(new CylinderGeometry(0.035, 0.035, 1.05, 6).rotateZ(Math.PI / 2).translate(0, 0.6, dz), p.roof),
    paint(rod(0.035, 0.55, -0.15, 0.6, dz), p.roof),
    paint(rod(0.035, 0.6, 0.45, 0.65, dz), p.roof),
    paint(box(0.25, 0.06, 0.12, -0.15, 0.9, dz), p.woodDark),
    paint(box(0.06, 0.06, 0.5, 0.45, 0.95, dz), p.woodDark),
  ]
}

function palm(p: Palette) {
  const parts: BufferGeometry[] = []
  let x = 0
  let y = 0
  for (let i = 0; i < 6; i++) {
    const lean = 0.07 * i // trunk curves more as it rises
    const dx = Math.sin(lean) * 0.5
    const dy = Math.cos(lean) * 0.5
    const r = 0.13 - i * 0.01
    parts.push(paint(new CylinderGeometry(r - 0.01, r, 0.52, 7).rotateZ(-lean).translate(x + dx / 2, y + dy / 2, 0), i % 2 ? p.wood : p.woodDark))
    x += dx
    y += dy
  }
  for (let k = 0; k < 7; k++) {
    const frond = new ConeGeometry(0.24, 1.6, 4).rotateZ(-Math.PI / 2).scale(1, 0.22, 1).translate(0.8, 0, 0)
    parts.push(paint(frond.rotateZ(-0.45 - (k % 2) * 0.2).rotateY((k / 7) * Math.PI * 2).translate(x, y, 0), k % 2 ? p.leaf : p.leafDark))
  }
  for (let k = 0; k < 3; k++) parts.push(paint(ball(0.09, x + Math.cos(k * 2.1) * 0.12, y - 0.12, Math.sin(k * 2.1) * 0.12, 0), p.woodDark))
  return merge(...parts)
}

function jetty(p: Palette) {
  const parts: BufferGeometry[] = []
  for (let i = 0; i < 12; i++) parts.push(paint(new BoxGeometry(1.6, 0.1, 0.42).translate(0, 0.35, -0.25 - i * 0.5), p.wood))
  for (const z of [-0.2, -3, -5.8]) for (const x of [-0.72, 0.72]) parts.push(paint(new CylinderGeometry(0.09, 0.09, 1.6, 6).translate(x, -0.25, z), p.woodDark))
  return merge(...parts)
}

const figure = (shirt: keyof Palette) => (p: Palette) =>
  merge(
    paint(new CylinderGeometry(0.06, 0.06, 0.24, 6).translate(-0.08, 0.12, 0), p.woodDark),
    paint(new CylinderGeometry(0.06, 0.06, 0.24, 6).translate(0.08, 0.12, 0), p.woodDark),
    paint(new CapsuleGeometry(0.17, 0.3, 3, 8).translate(0, 0.47, 0), p[shirt]),
    paint(new SphereGeometry(0.16, 10, 8).translate(0, 0.92, 0), p.skin),
  )

// Shared, reusable pieces. Venue landmarks live in /src/map/venues/<venue>.
export const kit = {
  tree: (p: Palette) =>
    merge(
      paint(new CylinderGeometry(0.13, 0.2, 1.3, 7).translate(0, 0.65, 0), p.wood),
      paint(ball(0.9, 0, 1.8, 0), p.leaf),
      paint(ball(0.62, 0.5, 1.45, 0.25), p.leafDark),
      paint(ball(0.55, -0.4, 2.3, -0.2), p.leaf),
    ),
  // Light tree for big scatters (about 60 triangles).
  treeLow: (p: Palette) =>
    merge(
      paint(new CylinderGeometry(0.13, 0.2, 1.3, 5).translate(0, 0.65, 0), p.wood),
      paint(ball(0.95, 0, 1.8, 0, 0), p.leaf),
      paint(ball(0.65, 0.45, 1.45, 0.2, 0), p.leafDark),
    ),
  palm,
  bush: (p: Palette) => merge(paint(ball(0.45, 0, 0.3, 0, 0), p.leafDark), paint(ball(0.34, 0.38, 0.22, 0.1, 0), p.leaf)),
  rock: (p: Palette) =>
    merge(
      paint(new DodecahedronGeometry(0.55, 0).scale(1.25, 0.7, 1).translate(0, 0.25, 0), p.rock),
      paint(new DodecahedronGeometry(0.3, 0).scale(1, 0.8, 1.1).translate(0.6, 0.12, 0.3), p.rock),
    ),
  hut,
  // A house standing on its roof, on a small plinth.
  upsideDownHouse: (p: Palette) => merge(hut(p).rotateZ(Math.PI).translate(0, 2.75, 0), paint(new CylinderGeometry(0.6, 0.8, 0.25, 8).translate(0, 0.1, 0), p.rock)),
  jetty,
  // Courts and pools at real size, in metres; lengths run along z.
  tennisCourt: (p: Palette) =>
    merge(
      paint(box(18, 0.12, 36, 0, 0.06, 0), p.roof),
      paint(box(10.97, 0.14, 23.77, 0, 0.07, 0), p.waterDeep),
      ...lines(p, 10.97, 23.77, 0.15, [[0, 0, 0.08, 12.8], [-4.115, 0, 0.08, 23.77], [4.115, 0, 0.08, 23.77], [0, -6.4, 8.23, 0.08], [0, 6.4, 8.23, 0.08]]),
      paint(box(12.8, 0.9, 0.05, 0, 0.6, 0), p.foam),
      paint(rod(0.06, 1.07, -6.4, 0.6, 0), p.woodDark),
      paint(rod(0.06, 1.07, 6.4, 0.6, 0), p.woodDark),
    ),
  basketballCourt: (p: Palette) =>
    merge(
      paint(box(17, 0.12, 30, 0, 0.06, 0), p.rock),
      paint(box(15, 0.14, 28, 0, 0.07, 0), p.dirt),
      ...lines(p, 15, 28, 0.15, [[0, 0, 15, 0.08], [0, -11.2, 4.9, 0.08], [0, 11.2, 4.9, 0.08], [-2.45, -12.6, 0.08, 2.8], [2.45, -12.6, 0.08, 2.8], [-2.45, 12.6, 0.08, 2.8], [2.45, 12.6, 0.08, 2.8]]),
      ...[-1, 1].flatMap((s) => [paint(rod(0.1, 3.05, 0, 1.52, s * 14.6), p.rock), paint(box(1.8, 1.05, 0.06, 0, 3.3, s * 14.2), p.foam), paint(new TorusGeometry(0.23, 0.03, 4, 12).rotateX(Math.PI / 2).translate(0, 3.05, s * 13.9), p.roof)]),
    ),
  volleyballCourt: (p: Palette) =>
    merge(
      paint(box(14, 0.12, 24, 0, 0.06, 0), p.sand),
      ...lines(p, 9, 18, 0.13, [[0, 0, 9, 0.08], [0, -3, 9, 0.06], [0, 3, 9, 0.06]], 0.1),
      paint(box(9.5, 1, 0.04, 0, 2, 0), p.foam),
      paint(rod(0.07, 2.5, -4.75, 1.25, 0), p.woodDark),
      paint(rod(0.07, 2.5, 4.75, 1.25, 0), p.woodDark),
    ),
  pool: (p: Palette) => merge(paint(box(29, 0.3, 15, 0, 0.05, 0), p.wall), paint(box(25, 0.06, 11, 0, 0.22, 0), p.water), ...lines(p, 25, 11, 0.26, [], 0.25)),
  kidsPool: (p: Palette) => merge(paint(box(8, 0.3, 8, 0, 0.05, 0), p.wall), paint(box(6, 0.06, 6, 0, 0.22, 0), p.water)),
  gazebo: (p: Palette) =>
    merge(
      paint(new CylinderGeometry(3, 3.1, 0.3, 16).translate(0, 0.15, 0), p.sand),
      ...Array.from({ length: 6 }, (_, i) => paint(rod(0.12, 2.6, Math.cos(i * 1.047) * 2.6, 1.5, Math.sin(i * 1.047) * 2.6), p.woodDark)),
      paint(new ConeGeometry(3.6, 1.6, 12).translate(0, 3.6, 0), p.roof),
    ),
  // Quad bike track: a dirt ring of unit radius (scale it), 25% wide.
  trackRing: (p: Palette) => {
    const s = new Shape().absarc(0, 0, 1, 0, Math.PI * 2, false)
    s.holes.push(new Path().absarc(0, 0, 0.75, 0, Math.PI * 2, true))
    return paint(new ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: false, curveSegments: 48 }).rotateX(-Math.PI / 2).translate(0, -0.23, 0), p.dirt)
  },
  paintballField,
  climbingWall,
  bikeRack: (p: Palette) => merge(...[-0.9, -0.3, 0.3, 0.9].flatMap((dz) => bike(p, dz)), paint(box(0.08, 0.5, 2.4, -0.9, 0.25, 0), p.rock)),
  bike: (p: Palette) => merge(...bike(p), paint(new CapsuleGeometry(0.15, 0.3, 3, 8).translate(-0.1, 1.25, 0), p.accent), paint(new SphereGeometry(0.14, 10, 8).translate(-0.05, 1.62, 0), p.skin)),
  // Moving pieces face +x.
  quad: (p: Palette) =>
    merge(
      paint(new RoundedBoxGeometry(1.7, 0.45, 1, 2, 0.12).translate(0, 0.7, 0), p.roof),
      paint(box(0.6, 0.2, 0.5, -0.2, 0.98, 0), p.woodDark),
      paint(box(0.08, 0.08, 0.8, 0.55, 1.15, 0), p.woodDark),
      ...[[-0.6, 0.55], [-0.6, -0.55], [0.6, 0.55], [0.6, -0.55]].map(([x, z]) => paint(wheel(x, 0.38, z, 0.38), p.woodDark)),
      paint(new CapsuleGeometry(0.17, 0.32, 3, 8).translate(-0.15, 1.45, 0), p.water),
      paint(new SphereGeometry(0.17, 10, 8).translate(-0.1, 1.9, 0), p.accent),
    ),
  pontoon: (p: Palette) =>
    merge(
      paint(new CylinderGeometry(0.4, 0.4, 7, 10).rotateZ(Math.PI / 2).translate(0, 0.05, 1), p.rock),
      paint(new CylinderGeometry(0.4, 0.4, 7, 10).rotateZ(Math.PI / 2).translate(0, 0.05, -1), p.rock),
      paint(box(7.2, 0.2, 3, 0, 0.5, 0), p.wood),
      ...[[-3, -1.3], [-3, 1.3], [2.6, -1.3], [2.6, 1.3]].map(([x, z]) => paint(rod(0.05, 2, x, 1.5, z), p.wall)),
      paint(new RoundedBoxGeometry(6.2, 0.15, 3.2, 2, 0.06).translate(-0.2, 2.55, 0), p.accent),
      paint(box(6, 0.5, 0.05, -0.2, 0.85, 1.45), p.wall),
      paint(box(6, 0.5, 0.05, -0.2, 0.85, -1.45), p.wall),
    ),
  crocodile: (p: Palette) =>
    merge(
      paint(new CapsuleGeometry(0.32, 1.6, 4, 10).rotateZ(Math.PI / 2).scale(1, 0.6, 1).translate(0, 0.15, 0), p.leafDark),
      paint(new ConeGeometry(0.3, 1.7, 6).rotateZ(Math.PI / 2).scale(1, 0.5, 1).translate(-1.95, 0.12, 0), p.leafDark),
      paint(box(1, 0.2, 0.4, 1.4, 0.12, 0), p.leafDark),
      paint(ball(0.08, 1.1, 0.28, 0.12, 0), p.accent),
      paint(ball(0.08, 1.1, 0.28, -0.12, 0), p.accent),
      ...[[0.6, 0.35], [0.6, -0.35], [-0.6, 0.35], [-0.6, -0.35]].map(([x, z]) => paint(box(0.25, 0.12, 0.2, x, 0.04, z), p.leafDark)),
    ),
  // Angler on a stool with a rod over the water (+z).
  fisher: (p: Palette) =>
    merge(
      paint(box(0.4, 0.4, 0.4, 0, 0.2, 0), p.woodDark),
      paint(new CapsuleGeometry(0.17, 0.3, 3, 8).translate(0, 0.75, 0), p.leaf),
      paint(new SphereGeometry(0.16, 10, 8).translate(0, 1.2, 0), p.skin),
      paint(new ConeGeometry(0.3, 0.12, 10).translate(0, 1.36, 0), p.accent),
      paint(rod(0.02, 3.2, 0, 0, 0).rotateX(1.05).translate(0, 1.6, 1.4), p.woodDark),
    ),
  // Moving pieces face +x.
  boat: (p: Palette) =>
    merge(
      paint(new RoundedBoxGeometry(1.9, 0.45, 1.1, 2, 0.18).translate(0, 0.12, 0), p.accent),
      paint(new BoxGeometry(1.5, 0.08, 0.9).translate(0, 0.36, 0), p.wall),
      paint(new RoundedBoxGeometry(0.25, 0.35, 0.8, 2, 0.08).translate(-0.3, 0.55, 0), p.water),
      paint(new CylinderGeometry(0.28, 0.28, 0.18, 10).rotateX(Math.PI / 2).translate(0.1, 0.2, 0.62), p.roof),
      paint(new CylinderGeometry(0.28, 0.28, 0.18, 10).rotateX(Math.PI / 2).translate(0.1, 0.2, -0.62), p.roof),
    ),
  horse: (p: Palette) =>
    merge(
      paint(new CapsuleGeometry(0.32, 1, 4, 10).rotateZ(Math.PI / 2).translate(0, 1.05, 0), p.wood),
      paint(new CylinderGeometry(0.15, 0.22, 0.8, 8).rotateZ(-0.6).translate(0.72, 1.45, 0), p.wood),
      paint(new RoundedBoxGeometry(0.56, 0.26, 0.24, 2, 0.08).rotateZ(-0.35).translate(1.02, 1.74, 0), p.wood),
      paint(new BoxGeometry(0.5, 0.12, 0.05).rotateZ(-0.6).translate(0.62, 1.66, 0), p.woodDark),
      paint(new CylinderGeometry(0.04, 0.1, 0.65, 6).rotateZ(0.5).translate(-0.86, 0.95, 0), p.woodDark),
      paint(new RoundedBoxGeometry(0.5, 0.08, 0.62, 2, 0.03).translate(-0.05, 1.38, 0), p.roof),
      paint(new CapsuleGeometry(0.15, 0.25, 3, 8).translate(-0.05, 1.68, 0), p.water),
      paint(new SphereGeometry(0.14, 10, 8).translate(-0.05, 2.08, 0), p.skin),
    ),
  // Pivot at the hip so the leg can swing.
  horseLeg: (p: Palette) => paint(new CylinderGeometry(0.07, 0.06, 0.78, 6).translate(0, -0.39, 0), p.woodDark),
  fence: (p: Palette) =>
    merge(
      paint(new CylinderGeometry(0.07, 0.08, 0.95, 6).translate(-1, 0.47, 0), p.woodDark),
      paint(new CylinderGeometry(0.07, 0.08, 0.95, 6).translate(1, 0.47, 0), p.woodDark),
      paint(new BoxGeometry(2.1, 0.09, 0.06).translate(0, 0.38, 0), p.wood),
      paint(new BoxGeometry(2.1, 0.09, 0.06).translate(0, 0.74, 0), p.wood),
    ),
  hayBale: (p: Palette) => paint(new CylinderGeometry(0.45, 0.45, 0.9, 12).rotateZ(Math.PI / 2).translate(0, 0.45, 0), p.accent),
  // Target faces +z.
  archeryTarget: (p: Palette) =>
    merge(
      paint(new BoxGeometry(0.1, 1.6, 0.1).rotateX(0.25).translate(-0.45, 0.75, -0.2), p.wood),
      paint(new BoxGeometry(0.1, 1.6, 0.1).rotateX(0.25).translate(0.45, 0.75, -0.2), p.wood),
      paint(new BoxGeometry(0.1, 1.5, 0.1).rotateX(-0.35).translate(0, 0.7, -0.45), p.woodDark),
      ...([[0.75, p.wall], [0.6, p.woodDark], [0.45, p.water], [0.3, p.roof], [0.15, p.accent]] as const).map(([r, c], i) =>
        paint(new CylinderGeometry(r, r, 0.08, 28).rotateX(Math.PI / 2).translate(0, 1.25, i * 0.012), c),
      ),
    ),
  canopy: (p: Palette) =>
    merge(
      ...[[-1.4, -0.9], [1.4, -0.9], [-1.4, 0.9], [1.4, 0.9]].map(([x, z]) => paint(new CylinderGeometry(0.06, 0.06, 2, 6).translate(x, 1, z), p.woodDark)),
      paint(new ConeGeometry(2.3, 0.8, 4).rotateY(Math.PI / 4).scale(1, 1, 0.7).translate(0, 2.35, 0), p.roof),
    ),
  stable: (p: Palette) =>
    merge(
      paint(new RoundedBoxGeometry(4, 2, 3, 2, 0.06).translate(0, 1, 0), p.wood),
      paint(new ExtrudeGeometry(new Shape([new Vector2(-1.5, 0), new Vector2(1.5, 0), new Vector2(0, 1.05)]), { depth: 4, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-2, 2, 0), p.wall),
      paint(new BoxGeometry(4.5, 0.14, 2.15).rotateX(0.61).translate(0, 2.58, 0.8), p.roof),
      paint(new BoxGeometry(4.5, 0.14, 2.15).rotateX(-0.61).translate(0, 2.58, -0.8), p.roof),
      paint(new BoxGeometry(1.4, 1.5, 0.06).translate(0, 0.75, 1.52), p.woodDark),
    ),
  umbrella: (p: Palette) =>
    merge(
      paint(new CylinderGeometry(0.04, 0.04, 2.1, 6).translate(0, 1.05, 0), p.wall),
      paint(new ConeGeometry(1.1, 0.45, 8).translate(0, 2.1, 0), p.roof),
    ),
  // Flat ground patches, scaled per piece (x and z radii).
  dirtPad: (p: Palette) => paint(new CylinderGeometry(1, 1, 0.3, 40).translate(0, -0.08, 0), p.dirt),
  sandPad: (p: Palette) => paint(new CylinderGeometry(1, 1, 0.3, 40).translate(0, -0.08, 0), p.sand),
  figureA: figure('roof'),
  figureB: figure('water'),
  figureC: figure('accent'),
}
export type KitName = keyof typeof kit

// Buildings from real footprints (OpenStreetMap outlines): walls extruded to `height`, roof coloured,
// sunk to the lowest ground under the outline so they never float. All merged into one geometry.
export type Footprint = { ring: [number, number][]; height: number; roof: string }
export function footprintGeometry(list: Footprint[], wall: string, ground: (x: number, z: number) => number) {
  const wc = new Color(wall)
  const rc = new Color()
  const parts = list.map((f) => {
    const base = Math.min(...f.ring.map(([x, z]) => ground(x, z))) - 0.4
    const g = new ExtrudeGeometry(new Shape(f.ring.map(([x, z]) => new Vector2(x, -z))), { depth: f.height + 0.4, bevelEnabled: false })
      .rotateX(-Math.PI / 2)
      .translate(0, base, 0)
    g.deleteAttribute('uv')
    rc.set(f.roof)
    const col = new Float32Array(g.attributes.position.count * 3)
    for (const grp of g.groups) for (let i = grp.start; i < grp.start + grp.count; i++) (grp.materialIndex === 0 ? rc : wc).toArray(col, i * 3)
    g.setAttribute('color', new Float32BufferAttribute(col, 3))
    g.clearGroups()
    return g
  })
  return merge(...parts)
}
