'use client'
import { OrbitControls, Outlines } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { useMemo } from 'react'
import { NeutralToneMapping } from 'three'
import { type Circle, type Terrain, groundHeight, terrainGeometry } from '@/map/kit/terrain'
import { Water } from '@/map/kit/Water'
import { type Piece, Pieces } from '@/map/kit/Pieces'
import { kit, palette } from '@/map/kit/shapes'
import { Lights, OUTLINE, OUTLINE_PX, type StyleName, styles } from '@/map/kit/style'

const SIZE: [number, number] = [34, 26]
const LAKE: Circle[] = [[-4, 0.5, 4.2], [1.5, -0.5, 4.8], [6.5, 1, 3.2]]
const TERRAIN: Terrain = { size: SIZE, lake: LAKE }

const at = (source: string, x: number, z: number, y = 0, ry = 0, scale = 1): Piece => ({ id: `${source}-${x}-${z}`, source, position: [x, y, z], rotation: [0, ry, 0], scale })
const PIECES: Piece[] = [
  at('hut', -10.5, -5, 0, 40),
  at('jetty', 1.5, 5.2),
  at('boat', 2.7, 0.9, 0, 10),
  at('boat', 0.1, 1.9, 0, -25),
  ...[[-12, 8], [-8.5, 9.5], [-13.5, 2], [12, -8], [14, -2], [10, 9], [13.5, 6], [-3, -9.5], [4, -10.5], [-14, -9], [8.5, -9.5], [-6, -10]].map(([x, z], i) => at('tree', x, z, 0, i * 47, 0.9 + (i % 3) * 0.12)),
  at('palm', -6.5, 6.8, 0, 20),
  at('palm', 6.8, 6.4, 0, 160, 1.1),
  at('palm', 11.5, -4, 0, 250),
  at('rock', -9.2, 3.2, 0, 30),
  at('rock', 10, 3.6, 0, 110, 0.8),
  at('rock', 5, -6.8, 0, 200, 1.2),
  ...[[-11, -1.5], [-5.5, -7.5], [9, -5.5], [-2.5, 8]].map(([x, z], i) => at('bush', x, z, 0, i * 70)),
  at('figureA', 1.6, 2.6, 0.7, 180),
  at('figureB', -2.2, 6.6, 0, 200),
  at('figureC', -1.4, 7.1, 0, 160),
]

function Scene({ style, close }: { style: StyleName; close: boolean }) {
  const s = styles[style]
  const material = useMemo(() => s.material(), [s])
  const ground = useMemo(() => groundHeight(TERRAIN), [])
  const terrain = useMemo(() => terrainGeometry(palette, TERRAIN, 0.5), [])
  return (
    <>
      <Lights style={style} />
      <mesh geometry={terrain} material={material} receiveShadow>
        {s.outline && <Outlines thickness={OUTLINE_PX} color={OUTLINE} />}
      </mesh>
      <Water lake={LAKE} palette={palette} look={s.water} />
      <Pieces pieces={PIECES} builders={kit} palette={palette} material={material} outline={s.outline} ground={ground} />
      <OrbitControls target={close ? [0, 0, 2.5] : [0, 0, 0]} />
    </>
  )
}

export function Frames({ only, close }: { only?: StyleName; close: boolean }) {
  const list: StyleName[] = only && styles[only] ? [only] : ['lowpoly', 'toon', 'clay']
  return (
    <div className={`grid h-dvh ${list.length > 1 ? 'grid-cols-3' : ''}`}>
      {list.map((style) => (
        <figure key={style} className="relative">
          <Canvas
            shadows="percentage"
            dpr={[1, 2]}
            camera={{ position: close ? [9, 6.5, 14] : [33, 30, 41], fov: 30 }}
            gl={{ toneMapping: NeutralToneMapping }}
            style={{ background: styles[style].sky }}
          >
            <Scene style={style} close={close} />
          </Canvas>
          <figcaption className="absolute left-3 top-3 rounded-md bg-amber-50/90 px-2 py-1 text-sm font-semibold">{styles[style].label}</figcaption>
        </figure>
      ))}
    </div>
  )
}
