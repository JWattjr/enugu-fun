import { Environment, Lightformer } from '@react-three/drei'
import { DataTexture, type Material, MeshPhysicalMaterial, MeshStandardMaterial, MeshToonMaterial, NearestFilter, RGBAFormat } from 'three'
import type { WaterLook } from './Water'

export type StyleName = 'lowpoly' | 'toon' | 'clay'

type Style = {
  label: string
  material: () => Material
  outline: boolean
  water: WaterLook
  sky: string // CSS gradient behind the transparent canvas
  fog: string
  env: boolean // soft image-based light for the PBR styles
}

function toonRamp() {
  const t = new DataTexture(new Uint8Array([150, 150, 150, 255, 208, 208, 208, 255, 255, 255, 255, 255]), 3, 1, RGBAFormat)
  t.minFilter = t.magFilter = NearestFilter
  t.needsUpdate = true
  return t
}

export const styles: Record<StyleName, Style> = {
  lowpoly: {
    label: 'Soft low-poly',
    material: () => new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }),
    outline: false,
    water: { bands: 0, soft: 0.08 },
    sky: 'linear-gradient(#f5c99b, #fbe5c6 45%, #d5ebee)',
    fog: '#f6e2c4',
    env: true,
  },
  toon: {
    label: 'Toon with outlines',
    material: () => new MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp() }),
    outline: true,
    water: { bands: 2, soft: 0.01 },
    sky: 'linear-gradient(#ffc58a, #ffe2b5 45%, #bde5f1)',
    fog: '#ffe2bb',
    env: false,
  },
  clay: {
    label: 'Clay toy',
    material: () =>
      new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, sheen: 0.5, sheenRoughness: 0.6, sheenColor: '#ffe6cc', clearcoat: 0.35, clearcoatRoughness: 0.35 }),
    outline: false,
    water: { bands: 0, soft: 0.05 },
    sky: 'linear-gradient(#f1d3c2, #f8e9d7 50%, #dbeae7)',
    fog: '#f5e6d6',
    env: true,
  },
}

export const OUTLINE = '#3a2617'
// drei's Outlines measure thickness in drawing-buffer pixels unless `screenspace` is set (then it is world units).
export const OUTLINE_PX = 3

// Warm late-afternoon light: a low sun from the west, a peach sky and green bounce from the ground.
// extent: half-size of the area that receives shadows; fog: [near, far] distances.
export function Lights({ style, extent = 25, fog = [50, 120], shadowMap = 2048 }: { style: StyleName; extent?: number; fog?: [number, number]; shadowMap?: number }) {
  const s = styles[style]
  // The sun sits outside the scene and its shadow box spans all of it, whatever the venue's size.
  const sun = [-0.69, 0.61, 0.38].map((c) => c * extent * 2.2) as [number, number, number]
  return (
    <>
      <hemisphereLight args={['#fff1dc', '#8fb36b', { toon: 1.35, lowpoly: 0.8, clay: 0.5 }[style]]} />
      <directionalLight
        position={sun}
        intensity={{ toon: 2.3, lowpoly: 2.1, clay: 2.5 }[style]}
        color="#ffd6a0"
        castShadow
        shadow-mapSize={[shadowMap, shadowMap]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      >
        <orthographicCamera attach="shadow-camera" args={[-extent, extent, extent, -extent, 1, extent * 5]} />
      </directionalLight>
      {/* Cool fill from the side away from the sun, for depth in the shaded faces. */}
      <directionalLight position={sun.map((c, i) => (i === 1 ? c * 0.6 : -c)) as [number, number, number]} intensity={0.35} color="#bcd7ff" />
      {s.env && (
        <Environment resolution={64} frames={1}>
          <Lightformer form="rect" intensity={style === 'clay' ? 0.7 : 1.4} color="#fff3e0" position={[0, 12, 0]} rotation-x={Math.PI / 2} scale={[40, 40, 1]} />
          <Lightformer form="rect" intensity={style === 'clay' ? 1.2 : 2} color="#ffc98f" position={[-20, 5, 8]} rotation-y={Math.PI / 2} scale={[30, 8, 1]} />
        </Environment>
      )}
      <fog attach="fog" args={[s.fog, ...fog]} />
    </>
  )
}
