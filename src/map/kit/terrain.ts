import { BufferGeometry, CatmullRomCurve3, Color, Float32BufferAttribute, Vector3 } from 'three'
import { paint, type Palette } from './shapes.ts'

// A lake is a short list of circles [x, z, radius]; their smooth union gives any organic shape.
export type Circle = [x: number, z: number, r: number]

// Manifest terrain: slab size, lake, sand paths (polylines of [x, z]), level areas for buildings.
export type Terrain = {
  size: [number, number]
  lake: Circle[]
  paths?: [number, number][][]
  flat?: Circle[]
  hills?: number
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// Signed distance to the shoreline: negative on the water, positive on land.
export function lakeSdf(x: number, z: number, lake: Circle[], k = 2.5) {
  let d = Infinity
  for (const [cx, cz, r] of lake) {
    const b = Math.hypot(x - cx, z - cz) - r
    const h = Math.max(k - Math.abs(d - b), 0) / k
    d = Math.min(d, b) - h * h * k * 0.25
  }
  return d
}

// The shore crosses water level (y = 0) exactly where lakeSdf = 0; gentle hills inland, none on flat areas.
export function groundHeight(t: Terrain) {
  const [w, d] = t.size
  const amp = t.hills ?? 0.6
  return (x: number, z: number) => {
    const s = lakeSdf(x, z, t.lake)
    const base = s < 0 ? Math.max(-1.2, s * 0.8) : Math.min(0.3, s * 0.4)
    let hills = Math.max(0, 0.9 * Math.sin(x * 0.21 + 1.7) * Math.sin(z * 0.17 + 0.4) + 0.4 * Math.sin(x * 0.43 + z * 0.37)) * amp
    hills *= smoothstep(2, 6, s) * smoothstep(0, 3, Math.min(w / 2 - Math.abs(x), d / 2 - Math.abs(z)))
    for (const [fx, fz, r] of t.flat ?? []) hills *= smoothstep(r, r + 4, Math.hypot(x - fx, z - fz))
    return base + hills
  }
}

const patch = (x: number, z: number) => Math.sin(x * 0.37 + z * 0.12) * Math.sin(z * 0.41 - x * 0.15) + 0.5 * Math.sin(x * 1.1 + z * 0.9)

// Terrain slab (diorama style): smooth normals for shading, flat colour per triangle for crisp patches.
export function terrainGeometry(p: Palette, t: Terrain, step = 0.6) {
  const [w, d] = t.size
  const h = groundHeight(t)
  const nx = Math.round(w / step)
  const nz = Math.round(d / step)
  const X = (i: number) => -w / 2 + (i * w) / nx
  const Z = (j: number) => -d / 2 + (j * d) / nz
  const H = new Float32Array((nx + 1) * (nz + 1))
  const N = new Float32Array(H.length * 3)
  const e = 0.05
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
        c.set(lakeSdf(cx, cz, t.lake) < 0.45 ? p.sand : patch(cx, cz) > 0.55 ? p.grassDark : p.grass)
        grid(q[0], q[1])
        grid(q[2], q[3])
        grid(q[4], q[5])
      }

  // Skirt: the slab's sides, a grass lip over earth, walked so each face points outward.
  const side = (pts: [number, number][], n: [number, number]) => {
    for (let s = 0; s < pts.length - 1; s++) {
      const [ax, az] = pts[s]
      const [bx, bz] = pts[s + 1]
      const ta = h(ax, az)
      const tb = h(bx, bz)
      for (const [top, bottom, color] of [[0, 0.3, p.grassDark], [0.3, 3, p.dirt]] as const) {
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

// Sand paths: smooth ribbons laid on the ground. Render with a polygon offset so they win over the grass.
export function pathsGeometry(p: Palette, t: Terrain, width = 1.7) {
  const h = groundHeight(t)
  const pos: number[] = []
  for (const pts of t.paths ?? []) {
    const curve = new CatmullRomCurve3(pts.map(([x, z]) => new Vector3(x, 0, z)))
    const n = Math.ceil(curve.getLength() / 0.5)
    const edge: number[][] = []
    for (let i = 0; i <= n; i++) {
      const c = curve.getPointAt(i / n)
      const tan = curve.getTangentAt(i / n)
      const row = []
      for (const s of [-0.5, 0.5]) {
        const x = c.x - tan.z * s * width
        const z = c.z + tan.x * s * width
        row.push(x, h(x, z) + 0.06, z)
      }
      edge.push(row)
    }
    for (let i = 0; i < n; i++) {
      const [a, b] = [edge[i], edge[i + 1]]
      pos.push(...a.slice(0, 3), ...a.slice(3), ...b.slice(0, 3), ...a.slice(3), ...b.slice(3), ...b.slice(0, 3)) // wound to face up
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  return paint(g, p.sand)
}
