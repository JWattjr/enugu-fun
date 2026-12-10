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
  Shape,
  SphereGeometry,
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

const ball = (r: number, x: number, y: number, z: number) => new IcosahedronGeometry(r, 1).translate(x, y, z)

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
  for (let k = 0; k < 3; k++) parts.push(paint(ball(0.09, x + Math.cos(k * 2.1) * 0.12, y - 0.12, Math.sin(k * 2.1) * 0.12), p.woodDark))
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
  palm,
  bush: (p: Palette) => merge(paint(ball(0.45, 0, 0.3, 0), p.leafDark), paint(ball(0.34, 0.38, 0.22, 0.1), p.leaf)),
  rock: (p: Palette) =>
    merge(
      paint(new DodecahedronGeometry(0.55, 0).scale(1.25, 0.7, 1).translate(0, 0.25, 0), p.rock),
      paint(new DodecahedronGeometry(0.3, 0).scale(1, 0.8, 1.1).translate(0.6, 0.12, 0.3), p.rock),
    ),
  hut: (p: Palette) =>
    merge(
      paint(new RoundedBoxGeometry(2.2, 1.5, 1.8, 2, 0.06).translate(0, 0.75, 0), p.wall),
      paint(new ConeGeometry(1.75, 1.1, 4).rotateY(Math.PI / 4).scale(1, 1, 0.85).translate(0, 2.05, 0), p.roof),
      paint(new BoxGeometry(0.5, 0.9, 0.06).translate(0, 0.45, 0.91), p.woodDark),
      paint(new BoxGeometry(0.45, 0.4, 0.06).translate(-0.65, 0.9, 0.91), p.waterDeep),
      paint(new BoxGeometry(0.45, 0.4, 0.06).translate(0.65, 0.9, 0.91), p.waterDeep),
    ),
  jetty,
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
