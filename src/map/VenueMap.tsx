'use client'
import { CameraControls, Html, Outlines, PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Box3, type Group, MathUtils, type Material, type Mesh, NeutralToneMapping, Vector3 } from 'three'
import { type Builders, type Piece, Pieces } from './kit/Pieces'
import { kit, type Palette, palette as basePalette } from './kit/shapes'
import { Lights, OUTLINE, OUTLINE_PX, styles } from './kit/style'
import { groundHeight, pathsGeometry, type Terrain, terrainGeometry } from './kit/terrain'
import { Water } from './kit/Water'
import { nikeLake } from './venues/nike-lake/landmarks'

type V3 = [number, number, number]
export type Activity = {
  activityId: string
  name: string
  description: string
  spot: V3 // marker position; y is height above the ground
  cameraTarget: { position: V3; lookAt: V3 }
  offerIds: number[]
}
export type Manifest = {
  venueId: number
  name: string
  version: number
  kit: { quiltId: string | null; version: number }
  palette: Partial<Palette>
  terrain: Terrain
  pieces: Piece[]
  activities: Activity[]
}

export type VenueMapProps = {
  manifest: Manifest
  selectedActivityId?: string | null
  onSelectActivity?: (id: string) => void
  playFlyover?: boolean
  onFlyoverEnd?: () => void
  prices?: Record<string, string> // activityId -> price label on its marker
}

// Shared kit plus each venue's landmarks. Toon shading is applied here, at render time.
const builders: Builders = { ...kit, ...nikeLake }
const style = styles.toon
const FOV = 32

export function VenueMap(props: VenueMapProps) {
  const { manifest } = props
  // Phones and tablets: no shadows and a lower pixel ratio.
  const [mobile] = useState(() => typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches)
  const [dpr, setDpr] = useState(mobile ? 1 : 1.5)
  const palette = useMemo(() => ({ ...basePalette, ...manifest.palette }), [manifest])
  const ground = useMemo(() => groundHeight(manifest.terrain), [manifest])
  // Markers mount into this stable wrapper; drei's default target changes after mount and drops them.
  const wrap = useRef<HTMLDivElement>(null!)
  return (
    <div ref={wrap} className="relative h-full w-full overflow-hidden">
      <Canvas
        shadows={mobile ? false : 'percentage'}
        dpr={dpr}
        camera={{ position: [40, 40, 66], fov: FOV, near: 1, far: 600 }}
        gl={{ toneMapping: NeutralToneMapping }}
        style={{ background: style.sky, touchAction: 'none' }}
      >
        <PerformanceMonitor onDecline={() => setDpr(1)} />
        <World manifest={manifest} palette={palette} ground={ground} mobile={mobile} />
        <Markers activities={manifest.activities} ground={ground} selected={props.selectedActivityId} onSelect={props.onSelectActivity} prices={props.prices} portal={wrap} />
        <CameraRig manifest={manifest} selected={props.selectedActivityId} playFlyover={props.playFlyover} onFlyoverEnd={props.onFlyoverEnd} />
        {process.env.NODE_ENV !== 'production' && <DevHandle />}
      </Canvas>
    </div>
  )
}

// Dev only: window.__r3f exposes the renderer so frame cost can be measured from the console.
function DevHandle() {
  const state = useThree()
  useEffect(() => void ((window as unknown as { __r3f: unknown }).__r3f = state), [state])
  return null
}

function World({ manifest, palette, ground, mobile }: { manifest: Manifest; palette: Palette; ground: (x: number, z: number) => number; mobile: boolean }) {
  const material = useMemo(() => style.material(), [])
  const pathMaterial = useMemo(() => {
    const m = material.clone()
    m.polygonOffset = true
    m.polygonOffsetFactor = -2
    return m
  }, [material])
  const terrain = useMemo(() => terrainGeometry(palette, manifest.terrain), [palette, manifest])
  const paths = useMemo(() => pathsGeometry(palette, manifest.terrain), [palette, manifest])
  const still = useMemo(() => manifest.pieces.filter((p) => !p.motion), [manifest])
  const moving = useMemo(() => manifest.pieces.filter((p) => p.motion && builders[p.source]), [manifest])
  const [w, d] = manifest.terrain.size
  return (
    <>
      <Lights style="toon" extent={Math.max(w, d) * 0.62} fog={[w * 1.1, w * 2.6]} shadowMap={mobile ? 1024 : 2048} />
      <mesh geometry={terrain} material={material} receiveShadow>
        <Outlines thickness={OUTLINE_PX} color={OUTLINE} />
      </mesh>
      <mesh geometry={paths} material={pathMaterial} receiveShadow />
      <Water lake={manifest.terrain.lake} palette={palette} look={style.water} />
      <Pieces pieces={still} builders={builders} palette={palette} material={material} outline ground={ground} />
      {moving.map((p) => (
        <Moving key={p.id} piece={p} palette={palette} material={material} ground={ground} />
      ))}
    </>
  )
}

const LEGS: V3[] = [[0.45, 0.8, 0.16], [0.45, 0.8, -0.16], [-0.45, 0.8, 0.16], [-0.45, 0.8, -0.16]]

function Moving({ piece, palette, material, ground }: { piece: Piece; palette: Palette; material: Material; ground: (x: number, z: number) => number }) {
  const ref = useRef<Group>(null!)
  const legs = useRef<(Mesh | null)[]>([])
  const body = useMemo(() => builders[piece.source](palette), [piece.source, palette])
  const leg = useMemo(() => builders[`${piece.source}Leg`]?.(palette), [piece.source, palette])
  const phase = useMemo(() => [...piece.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 997, 7), [piece.id])
  const [x, y, z] = piece.position
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + phase
    const g = ref.current
    const m = piece.motion!
    if (m.type === 'loop') {
      const a = t * m.speed
      const px = x + Math.cos(a) * m.radius
      const pz = z + Math.sin(a) * m.radius
      g.position.set(px, Math.max(ground(px, pz), 0) + y + Math.abs(Math.sin(t * 7)) * 0.05, pz)
      g.rotation.y = Math.atan2(-Math.cos(a) * m.speed, -Math.sin(a) * m.speed) // face the direction of travel
      legs.current.forEach((l, i) => l && (l.rotation.z = Math.sin(t * 7 + (i === 1 || i === 2 ? Math.PI : 0)) * 0.45))
    } else {
      g.position.y = Math.max(ground(x, z), 0) + y + Math.sin(t * 1.6) * 0.05
      g.rotation.z = Math.sin(t * 1.2) * 0.05
    }
  })
  const s = piece.scale ?? 1
  return (
    <group
      ref={ref}
      position={[x, Math.max(ground(x, z), 0) + y, z]}
      rotation={(piece.rotation ?? [0, 0, 0]).map(MathUtils.degToRad) as V3}
      scale={typeof s === 'number' ? [s, s, s] : s}
    >
      <mesh geometry={body} material={material} castShadow>
        <Outlines thickness={OUTLINE_PX} color={OUTLINE} />
      </mesh>
      {leg &&
        LEGS.map((p, i) => (
          <mesh key={i} ref={(el) => void (legs.current[i] = el)} geometry={leg} material={material} position={p} castShadow>
            <Outlines thickness={OUTLINE_PX} color={OUTLINE} />
          </mesh>
        ))}
    </group>
  )
}

function Markers(props: {
  activities: Activity[]
  ground: (x: number, z: number) => number
  selected?: string | null
  onSelect?: (id: string) => void
  prices?: Record<string, string>
  portal: React.RefObject<HTMLDivElement>
}) {
  const [hover, setHover] = useState<string | null>(null)
  return props.activities.map((a) => {
    const [x, y, z] = a.spot
    const on = a.activityId === props.selected
    return (
      <group key={a.activityId} position={[x, Math.max(props.ground(x, z), 0), z]}>
        <Halo on={on} visible={on || hover === a.activityId} />
        <Html position={[0, y, 0]} center zIndexRange={[30, 0]} portal={props.portal}>
          <div className="flex -translate-y-1/2 flex-col items-center">
            <button
              type="button"
              aria-pressed={on}
              onClick={() => props.onSelect?.(a.activityId)}
              onPointerEnter={() => setHover(a.activityId)}
              onPointerLeave={() => setHover(null)}
              onFocus={() => setHover(a.activityId)}
              onBlur={() => setHover(null)}
              className={`flex cursor-pointer flex-col items-center whitespace-nowrap rounded-2xl border-2 border-amber-950 px-3 py-1.5 leading-tight text-amber-950 shadow-[0_3px_0_#451a03] transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300 ${on ? 'bg-amber-400' : 'bg-amber-50'}`}
            >
              <span className="text-sm font-bold">{a.name}</span>
              {props.prices?.[a.activityId] && <span className="text-xs">{props.prices[a.activityId]}</span>}
            </button>
            <span aria-hidden className="h-3 w-0.5 bg-amber-950" />
          </div>
        </Html>
      </group>
    )
  })
}

// Pulsing ring on the ground under a hovered or selected activity.
function Halo({ on, visible }: { on: boolean; visible: boolean }) {
  const ref = useRef<Mesh>(null!)
  useFrame(({ clock }) => ref.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 3) * 0.06))
  return (
    <mesh ref={ref} visible={visible} rotation-x={-Math.PI / 2} position-y={0.14}>
      <ringGeometry args={[2.6, 3.3, 48]} />
      <meshBasicMaterial color={on ? '#f6b537' : '#fff7e0'} transparent opacity={0.85} depthWrite={false} toneMapped={false} />
    </mesh>
  )
}

function CameraRig({ manifest, selected, playFlyover, onFlyoverEnd }: { manifest: Manifest; selected?: string | null; playFlyover?: boolean; onFlyoverEnd?: () => void }) {
  const ref = useRef<CameraControls>(null!)
  const aspect = useThree((s) => s.size.width / s.size.height)
  const [w, d] = manifest.terrain.size

  // Overview: a three-quarter view centred on the activities, far enough back that every marker fits.
  // Candidates look across and along the axis between the two farthest activities, always from the
  // south (buildings face +z); the closer fit wins, so a portrait phone looks along the venue.
  const home = useMemo(() => {
    const spots = manifest.activities.map((a) => a.spot)
    const cx = spots.reduce((s, p) => s + p[0], 0) / spots.length
    const cz = spots.reduce((s, p) => s + p[2], 0) / spots.length
    const pairs = spots.flatMap((a) => spots.map((b) => [b[0] - a[0], b[2] - a[2]]))
    const [ax, az] = pairs.reduce((m, v) => (Math.hypot(v[0], v[1]) > Math.hypot(m[0], m[1]) ? v : m), [1, 0])
    const flat = [[-az, ax], [ax, az]].map(([x, z]) => (z < 0 ? [-x, -z] : [x, z]))
    const tanV = Math.tan(MathUtils.degToRad(FOV / 2))
    const fit = (dir: Vector3) => {
      const right = new Vector3(dir.z, 0, -dir.x).normalize()
      const across = Math.max(...spots.map(([x, , z]) => Math.abs((x - cx) * right.x + (z - cz) * right.z))) + 14
      const deep = Math.max(...spots.map(([x, , z]) => Math.abs((x - cx) * dir.x + (z - cz) * dir.z))) + 10
      return Math.max(across / (tanV * aspect), (deep * 0.8) / tanV)
    }
    const [dir, dist] = flat
      .map(([x, z]) => new Vector3(x, 0, z).normalize().setY(0.75).normalize())
      .map((v) => [v, fit(v)] as const)
      .reduce((a, b) => (b[1] < a[1] ? b : a))
    const lookAt: V3 = [cx, 0, cz]
    return { position: dir.clone().multiplyScalar(Math.min(150, dist)).add(new Vector3(...lookAt)).toArray() as V3, lookAt }
  }, [aspect, manifest])
  const placed = useRef(false)

  useEffect(() => {
    ref.current.setBoundary(new Box3(new Vector3(-w / 2, -2, -d / 2), new Vector3(w / 2, 10, d / 2)))
  }, [w, d])

  useEffect(() => {
    if (playFlyover) return
    const a = manifest.activities.find((x) => x.activityId === selected)
    const { position, lookAt } = a ? a.cameraTarget : home
    void ref.current.setLookAt(...position, ...lookAt, placed.current) // first placement is instant
    placed.current = true
  }, [selected, playFlyover, home, manifest])

  // Scripted intro: drop in from high above, visit each activity with a slow drift, return to the overview.
  useEffect(() => {
    if (!playFlyover) return
    const c = ref.current
    let live = true
    const high = { position: home.position.map((v, i) => v * (i === 1 ? 2.2 : 1.5)) as V3, lookAt: home.lookAt }
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
    // Fixed shot timings (about 4 s each) so the recording is easy to cut.
    ;(async () => {
      await c.setLookAt(...high.position, ...high.lookAt, false)
      c.smoothTime = 0.8
      for (const shot of [home, ...manifest.activities.map((a) => a.cameraTarget), home]) {
        if (!live) return
        void c.setLookAt(...shot.position, ...shot.lookAt, true)
        await wait(2600)
        if (!live) return
        void c.rotate(MathUtils.degToRad(10), 0, true)
        await wait(1400)
      }
      c.smoothTime = 0.25
      if (live) onFlyoverEnd?.()
    })()
    return () => {
      live = false
      c.smoothTime = 0.25
    }
  }, [playFlyover]) // eslint-disable-line react-hooks/exhaustive-deps

  return <CameraControls ref={ref} makeDefault minDistance={8} maxDistance={160} minPolarAngle={0.15} maxPolarAngle={1.25} dollyToCursor />
}
