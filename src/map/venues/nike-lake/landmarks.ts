import { BoxGeometry, CylinderGeometry } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { merge, paint, type Palette } from '../../kit/shapes.ts'

// Entrance arch on Nike Hotel Drive: two cream pillars, a terracotta beam and green-white-green flags.
// The real hotel, villas and halls come from their OpenStreetMap footprints, not from code.
function gate(p: Palette) {
  return merge(
    ...[-5, 5].map((x) => paint(new RoundedBoxGeometry(1.2, 6, 1.2, 2, 0.1).translate(x, 3, 0), p.wall)),
    paint(new RoundedBoxGeometry(11.8, 1.2, 1.6, 2, 0.15).translate(0, 6.4, 0), p.roof),
    ...[-5, 5].flatMap((x) => [
      paint(new CylinderGeometry(0.05, 0.05, 2.4, 6).translate(x, 8.2, 0), p.wall),
      ...[0, 1, 2].map((i) => paint(new BoxGeometry(0.4, 0.7, 0.04).translate(x + 0.25 + i * 0.4, 9, 0), i === 1 ? p.wall : p.leafDark)),
    ]),
  )
}

export const nikeLake = {
  'nike-lake/gate': gate,
}
