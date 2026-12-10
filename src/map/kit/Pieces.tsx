import { Outlines } from '@react-three/drei'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { type BufferGeometry, Euler, type InstancedMesh, MathUtils, type Material, Matrix4, Quaternion, Vector3 } from 'three'
import type { Palette } from './shapes'
import { OUTLINE, OUTLINE_PX } from './style'

// Manifest piece: rotation in degrees; y is height above the ground (or above the water on the lake).
// Optional motion: 'bob' rocks in place, 'loop' circles the position (moving pieces face +x).
export type Motion = { type: 'bob' } | { type: 'loop'; radius: number; speed: number }
export type Piece = {
  id: string
  source: string
  position: [number, number, number]
  rotation?: [number, number, number]
  scale?: number | [number, number, number]
  motion?: Motion
  footprint?: [number, number][] // buildings drawn from a real outline, in metres
  height?: number
}
export type Builders = Record<string, (p: Palette) => BufferGeometry>

// One instanced draw call per kind of piece, all sharing the style's material.
export function Pieces(props: {
  pieces: Piece[]
  builders: Builders
  palette: Palette
  material: Material
  outline: boolean
  ground: (x: number, z: number) => number
}) {
  const { pieces, builders, palette, ground } = props
  const groups = useMemo(() => {
    const bySource = new Map<string, Matrix4[]>()
    for (const p of pieces) {
      if (!builders[p.source]) continue // not a code piece (e.g. a .glb from the kit quilt)
      const [x, y, z] = p.position
      const s = p.scale ?? 1
      const m = new Matrix4().compose(
        new Vector3(x, Math.max(ground(x, z), 0) + y, z),
        new Quaternion().setFromEuler(new Euler(...((p.rotation ?? [0, 0, 0]).map(MathUtils.degToRad) as [number, number, number]))),
        typeof s === 'number' ? new Vector3(s, s, s) : new Vector3(...s),
      )
      bySource.set(p.source, [...(bySource.get(p.source) ?? []), m])
    }
    return [...bySource].map(([source, matrices]) => ({ source, matrices, geometry: builders[source](palette) }))
  }, [pieces, builders, palette, ground])

  return groups.map((g) => <Instanced key={g.source} geometry={g.geometry} matrices={g.matrices} material={props.material} outline={props.outline} />)
}

function Instanced({ geometry, matrices, material, outline }: { geometry: BufferGeometry; matrices: Matrix4[]; material: Material; outline: boolean }) {
  const ref = useRef<InstancedMesh>(null!)
  useLayoutEffect(() => {
    matrices.forEach((m, i) => ref.current.setMatrixAt(i, m))
    ref.current.instanceMatrix.needsUpdate = true
    ref.current.computeBoundingSphere()
  }, [matrices])
  return (
    <instancedMesh ref={ref} args={[geometry, material, matrices.length]} castShadow receiveShadow>
      {outline && <Outlines thickness={OUTLINE_PX} color={OUTLINE} />}
    </instancedMesh>
  )
}
