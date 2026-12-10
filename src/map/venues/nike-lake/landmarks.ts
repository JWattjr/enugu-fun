import { BoxGeometry, type BufferGeometry, ConeGeometry, CylinderGeometry } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { merge, paint, type Palette } from '../../kit/shapes'

// Square-based cone stretched over a w x d footprint, with a little overhang.
const hipRoof = (w: number, d: number, h: number, o = 0.35) =>
  new ConeGeometry(Math.SQRT2 * (w / 2 + o), h, 4).rotateY(Math.PI / 4).scale(1, 1, (d / 2 + o) / (w / 2 + o))

// A cream block with a terracotta hip roof and rows of windows on its front (+z) face.
function block(p: Palette, w: number, h: number, d: number, x: number, z: number, floors: number, door = false) {
  const parts: BufferGeometry[] = [
    paint(new RoundedBoxGeometry(w, h, d, 2, 0.1).translate(x, h / 2, z), p.wall),
    paint(hipRoof(w, d, 1.8).translate(x, h + 0.9, z), p.roof),
  ]
  const cols = Math.floor(w / 1.5)
  for (let f = 0; f < floors; f++)
    for (let c = 0; c < cols; c++) {
      const wx = x - (cols - 1) * 0.75 + c * 1.5
      if (door && f === 0 && Math.abs(wx - x) < 1.6) continue
      parts.push(paint(new BoxGeometry(0.7, 0.75, 0.08).translate(wx, 0.95 + f * 1.35, z + d / 2 + 0.02), p.waterDeep))
    }
  return parts
}

// Illustrative resort hotel: main block, two wings, entrance canopy, pool and a Nigerian flag. Faces +z.
function hotel(p: Palette) {
  return merge(
    ...block(p, 12, 4.6, 5, 0, 0, 3, true),
    ...block(p, 5, 3.2, 4.5, -8.6, -0.5, 2),
    ...block(p, 5, 3.2, 4.5, 8.6, -0.5, 2),
    paint(new BoxGeometry(1.6, 2.1, 0.08).translate(0, 1.05, 2.53), p.woodDark),
    paint(new RoundedBoxGeometry(4, 0.18, 2, 2, 0.06).translate(0, 2.3, 3.3), p.roof),
    paint(new CylinderGeometry(0.12, 0.12, 2.3, 8).translate(-1.7, 1.15, 4.1), p.wall),
    paint(new CylinderGeometry(0.12, 0.12, 2.3, 8).translate(1.7, 1.15, 4.1), p.wall),
    paint(new RoundedBoxGeometry(8.5, 0.25, 4.2, 2, 0.08).translate(0, 0.12, 8), p.sand),
    paint(new BoxGeometry(7, 0.05, 3).translate(0, 0.27, 8), p.water),
    paint(new CylinderGeometry(0.06, 0.06, 5.2, 6).translate(5.5, 2.6, 4.4), p.wall),
    paint(new BoxGeometry(0.4, 0.7, 0.04).translate(5.75, 4.75, 4.4), p.leafDark),
    paint(new BoxGeometry(0.4, 0.7, 0.04).translate(6.15, 4.75, 4.4), p.wall),
    paint(new BoxGeometry(0.4, 0.7, 0.04).translate(6.55, 4.75, 4.4), p.leafDark),
  )
}

export const nikeLake = {
  'nike-lake/hotel': hotel,
}
