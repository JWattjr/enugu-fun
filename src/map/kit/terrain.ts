import { BufferGeometry, CatmullRomCurve3, Color, Float32BufferAttribute, Vector3 } from 'three'
import type { Palette } from './shapes.ts'

export type XZ = [number, number]
export type Ring = XZ[]
export type Path = { pts: XZ[]; width: number; color: keyof Palette }

// Manifest terrain, in metres: slab size, water bodies (outline + islands), paths/roads, coloured areas.
export type Terrain = {
  size: [number, number]
  water: { ring: Ring; holes?: Ring[] }[]
  paths?: Path[]
  areas?: { ring: Ring; color: keyof Palette }[]
  rise?: number // how far the land climbs away from the water, in metres
}

export function inRing(x: number, z: number, r: Ring) {
  let c = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, zi] = r[i]
    const [xj, zj] = r[j]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c
  }
  return c
}

function ringDist(x: number, z: number, r: Ring) {
  let d = Infinity
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, az] = r[j]
    const dx = r[i][0] - ax
    const dz = r[i][1] - az
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
    d = Math.min(d, Math.hypot(x - ax - t * dx, z - az - t * dz))
  }
  return d
}

// Exact signed distance to the shoreline: negative on the water, positive on land.
export function waterSdf(x: number, z: number, t: Terrain) {
  let d = Infinity
  let wet = false
  for (const w of t.water) {
    d = Math.min(d, ringDist(x, z, w.ring), ...(w.holes ?? []).map((h) => ringDist(x, z, h)))
    if (inRing(x, z, w.ring) && !(w.holes ?? []).some((h) => inRing(x, z, h))) wet = true
  }
  return wet ? -d : d
}

// The distance sampled once on a grid (about 320 cells across) and read back bilinearly: fast for the
// terrain and the scatter, and uploaded as a texture so the water's foam follows the real shoreline.
export type Field = { x0: number; z0: number; step: number; nx: number; nz: number; data: Float32Array; at: (x: number, z: number) => number }
const fields = new WeakMap<Terrain, Field>()
export function waterField(t: Terrain): Field {
  const cached = fields.get(t)
  if (cached) return cached
  const [w, d] = t.size
  const step = Math.max(0.5, Math.max(w, d) / 320)
  const nx = Math.ceil(w / step) + 1
  const nz = Math.ceil(d / step) + 1
  const x0 = -w / 2
  const z0 = -d / 2
  const data = new Float32Array(nx * nz)
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) data[j * nx + i] = waterSdf(x0 + i * step, z0 + j * step, t)
  const at = (x: number, z: number) => {
    const fx = Math.min(nx - 1.001, Math.max(0, (x - x0) / step))
    const fz = Math.min(nz - 1.001, Math.max(0, (z - z0) / step))
    const i = Math.floor(fx)
    const j = Math.floor(fz)
    const u = fx - i
    const v = fz - j
    const a = data[j * nx + i] * (1 - u) + data[j * nx + i + 1] * u
    const b = data[(j + 1) * nx + i] * (1 - u) + data[(j + 1) * nx + i + 1] * u
    return a * (1 - v) + b * v
  }
  const f = { x0, z0, step, nx, nz, data, at }
  fields.set(t, f)
  return f
}

// Ground height: the shore meets the water (y = 0) where the distance is 0; the land climbs gently away.
export function groundHeight(t: Terrain) {
  const f = waterField(t)
  const rise = t.rise ?? 0
  return (x: number, z: number) => {
    const s = f.at(x, z)
    return s < 0 ? Math.max(-1.5, s * 0.5) : Math.min(0.4, s * 0.25) + Math.min(rise, Math.max(0, s - 12) * 0.012)
  }
}

// Colour patches about every 40 m, so grass does not look flat at venue scale.
const patch = (x: number, z: number) => Math.sin(x * 0.09 + z * 0.03) * Math.sin(z * 0.1 - x * 0.04) + 0.5 * Math.sin(x * 0.27 + z * 0.22)

// Terrain slab (diorama style): smooth normals for shading, flat colour per triangle for crisp patches.
export function terrainGeometry(p: Palette, t: Terrain) {
  const [w, d] = t.size
  const h = groundHeight(t)
  const sdf = waterField(t).at
  const step = Math.max(0.6, Math.max(w, d) / 260)
  const nx = Math.round(w / step)
  const nz = Math.round(d / step)
  const X = (i: number) => -w / 2 + (i * w) / nx
  const Z = (j: number) => -d / 2 + (j * d) / nz
  const H = new Float32Array((nx + 1) * (nz + 1))
  const N = new Float32Array(H.length * 3)
  const e = step / 2
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= nz; j++) {
      const k = i * (nz + 1) + j
      const x = X(i)
      const z = Z(j)
      H[k] = h(x, z)
      new Vector3(h(x - e, z) - h(x + e, z), 2 * e, h(x, z - e) - h(x, z + e)).normalize().toArray(N, k * 3)
    }

  const pos: number[] = []
  const nor: number[] = []
  const col: number[] = []
  const c = new Color()
  const grid = (i: number, j: number) => {
    const k = i * (nz + 1) + j
    pos.push(X(i), H[k], Z(j))
    nor.push(N[k * 3], N[k * 3 + 1], N[k * 3 + 2])
    col.push(c.r, c.g, c.b)
  }
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++)
      for (const q of [[i, j, i, j + 1, i + 1, j], [i + 1, j, i, j + 1, i + 1, j + 1]]) {
        const cx = X((q[0] + q[2] + q[4]) / 3)
        const cz = Z((q[1] + q[3] + q[5]) / 3)
        const area = t.areas?.find((a) => inRing(cx, cz, a.ring))
        c.set(sdf(cx, cz) < step * 0.8 ? p.sand : area ? p[area.color] : patch(cx, cz) > 0.55 ? p.grassDark : p.grass)
        grid(q[0], q[1])
        grid(q[2], q[3])
        grid(q[4], q[5])
      }

  // Skirt: the slab's sides, a grass lip over earth, walked so each face points outward.
  const depth = Math.max(3, Math.max(w, d) / 60)
  const side = (pts: XZ[], n: XZ) => {
    for (let s = 0; s < pts.length - 1; s++) {
      const [ax, az] = pts[s]
      const [bx, bz] = pts[s + 1]
      const ta = h(ax, az)
      const tb = h(bx, bz)
      for (const [top, bottom, color] of [[0, depth * 0.1, p.grassDark], [depth * 0.1, depth, p.dirt]] as const) {
        c.set(color)
        for (const v of [[ax, ta - top, az], [ax, ta - bottom, az], [bx, tb - bottom, bz], [ax, ta - top, az], [bx, tb - bottom, bz], [bx, tb - top, bz]]) {
          pos.push(v[0], v[1], v[2])
          nor.push(n[0], 0, n[1])
          col.push(c.r, c.g, c.b)
        }
      }
    }
  }
  const xs = Array.from({ length: nx + 1 }, (_, i) => X(i))
  const zs = Array.from({ length: nz + 1 }, (_, j) => Z(j))
  side(xs.map((x) => [x, d / 2]), [0, 1])
  side([...xs].reverse().map((x) => [x, -d / 2]), [0, -1])
  side([...zs].reverse().map((z) => [w / 2, z]), [1, 0])
  side(zs.map((z) => [-w / 2, z]), [-1, 0])

  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  return g
}

// Paths and roads: smooth ribbons laid on the ground (and over water as causeways). Render with a
// polygon offset so they win over the grass.
export function pathsGeometry(p: Palette, t: Terrain) {
  const h = groundHeight(t)
  const pos: number[] = []
  const col: number[] = []
  const c = new Color()
  for (const path of t.paths ?? []) {
    if (path.pts.length < 2) continue
    c.set(p[path.color])
    const curve = new CatmullRomCurve3(path.pts.map(([x, z]) => new Vector3(x, 0, z)), false, 'centripetal')
    const n = Math.max(1, Math.ceil(curve.getLength() / Math.max(0.5, path.width / 2)))
    const edge: number[][] = []
    for (let i = 0; i <= n; i++) {
      const a = curve.getPointAt(i / n)
      const tan = curve.getTangentAt(i / n)
      const row = []
      for (const s of [-0.5, 0.5]) {
        const x = a.x - tan.z * s * path.width
        const z = a.z + tan.x * s * path.width
        row.push(x, Math.max(h(x, z), 0) + 0.06, z)
      }
      edge.push(row)
    }
    for (let i = 0; i < n; i++) {
      const [a, b] = [edge[i], edge[i + 1]]
      pos.push(...a.slice(0, 3), ...a.slice(3), ...b.slice(0, 3), ...a.slice(3), ...b.slice(3), ...b.slice(0, 3)) // wound to face up
      for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  return g
}
