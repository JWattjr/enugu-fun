'use client'
import { CameraControls, Html, Outlines, PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { type RefObject, useEffect, useMemo, useRef, useState } from 'react'
import { Box3, type Group, MathUtils, type Material, type Mesh, NeutralToneMapping, Vector3 } from 'three'
import { builders as codeBuilders, glbName } from './builders'
import { glbToGeometry } from './kit/glb'
import { type Builders, type Piece, Pieces } from './kit/Pieces'
import { footprintGeometry, type Palette, palette as basePalette } from './kit/shapes'
import { Lights, OUTLINE, OUTLINE_PX, styles } from './kit/style'
import { groundHeight, pathsGeometry, type Terrain, terrainGeometry } from './kit/terrain'
import { Water } from './kit/Water'

type V3 = [number, number, number]
export type Activity = {
  activityId: string
  name: string
  description: string
  icon?: string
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
  terrain: Terrain // in metres
  pieces: Piece[]
  activities: Activity[]
  flyover?: string[] // activityIds the intro flyover visits, in order
  credits?: string // shown on the map, e.g. map data attribution
}

export type VenueMapProps = {
  manifest: Manifest
  selectedActivityId?: string | null
  onSelectActivity?: (id: string) => void
  playFlyover?: boolean
  onFlyoverEnd?: () => void
  prices?: Record<string, string> // activityId -> price label on its marker
  onKit?: (fromWalrus: number, total: number, done: boolean) => void // piece types loaded from the Walrus quilt so far
}

const style = styles.toon

// Piece geometry: from the venue's Walrus kit quilt when the manifest names one (one .glb per piece
// type). Pieces draw from code straight away; once every file has arrived (or given up after 90 s, as a
// cold aggregator cache can be slow) the Walrus versions are swapped in at once. They look identical.
// Toon shading is applied at render time.
function useKit(manifest: Manifest, onKit?: VenueMapProps['onKit']) {
  const [kit, setKit] = useState<Builders>(codeBuilders as Builders)
  useEffect(() => {
    const quiltId = manifest.kit.quiltId
    const sources = [...new Set(manifest.pieces.filter((p) => !p.footprint).flatMap((p) => [p.source, `${p.source}Leg`]))].filter((s) => s in codeBuilders)
    onKit?.(0, sources.length, !quiltId)
    if (!quiltId) return
    let live = true
    let arrived = 0
    Promise.all(
      sources.map(async (s) => {
        try {
          const res = await fetch(`/api/walrus/blobs/by-quilt-id/${quiltId}/${glbName(s)}`, { signal: AbortSignal.timeout(90_000) })
          if (!res.ok) throw new Error(String(res.status))
          const g = await glbToGeometry(await res.arrayBuffer())
          if (live) onKit?.(++arrived, sources.length, false)
          return [s, () => g] as const
        } catch {
          return null
        }
      }),
    ).then((loaded) => {
      if (!live) return
      setKit({ ...(codeBuilders as Builders), ...Object.fromEntries(loaded.filter((l) => l !== null)) })
      onKit?.(arrived, sources.length, true)
    })
    return () => {
      live = false
    }
  }, [manifest]) // eslint-disable-line react-hooks/exhaustive-deps
  return kit
}
const FOV = 32
const ground0 = (g: (x: number, z: number) => number, x: number, z: number) => Math.max(g(x, z), 0)

export function VenueMap(props: VenueMapProps) {
  const { manifest } = props
  // Phones and tablets: no shadows and a lower pixel ratio.
  const [mobile] = useState(() => typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches)
  const [dpr, setDpr] = useState(mobile ? 1 : 1.5)
  const palette = useMemo(() => ({ ...basePalette, ...manifest.palette }), [manifest])
  const ground = useMemo(() => groundHeight(manifest.terrain), [manifest])
  const kit = useKit(manifest, props.onKit)
  const span = Math.max(...manifest.terrain.size)
  // Markers mount into this stable wrapper; drei's default target changes after mount and drops them.
  const wrap = useRef<HTMLDivElement>(null!)
  return (
    <div ref={wrap} className="relative h-full w-full overflow-hidden">
      <Canvas
        shadows={mobile ? false : 'percentage'}
        dpr={dpr}
        camera={{ position: [span * 0.5, span * 0.6, span], fov: FOV, near: Math.max(0.3, span / 3000), far: span * 5 }}
        gl={{ toneMapping: NeutralToneMapping }}
        style={{ background: style.sky, touchAction: 'none' }}
      >
        <PerformanceMonitor onDecline={() => setDpr(1)} />
        <World manifest={manifest} palette={palette} ground={ground} mobile={mobile} kit={kit} />
        <Markers activities={manifest.activities} ground={ground} span={span} selected={props.selectedActivityId} onSelect={props.onSelectActivity} prices={props.prices} portal={wrap} />
        <CameraRig manifest={manifest} selected={props.selectedActivityId} playFlyover={props.playFlyover} onFlyoverEnd={props.onFlyoverEnd} />
        {process.env.NODE_ENV !== 'production' && <DevHandle />}
      </Canvas>
      {manifest.credits && <p className="pointer-events-none absolute bottom-1 right-2 text-[10px] text-amber-950/80">{manifest.credits}</p>}
    </div>
  )
}

// Dev only: window.__r3f exposes the renderer so frame cost can be measured from the console.
function DevHandle() {
  const state = useThree()
  useEffect(() => void ((window as unknown as { __r3f: unknown }).__r3f = state), [state])
  return null
}

function World({ manifest, palette, ground, mobile, kit }: { manifest: Manifest; palette: Palette; ground: (x: number, z: number) => number; mobile: boolean; kit: Builders }) {
  const material = useMemo(() => style.material(), [])
  const pathMaterial = useMemo(() => {
    const m = material.clone()
    m.polygonOffset = true
    m.polygonOffsetFactor = -2
    return m
  }, [material])
  const terrain = useMemo(() => terrainGeometry(palette, manifest.terrain), [palette, manifest])
  const paths = useMemo(() => pathsGeometry(palette, manifest.terrain), [palette, manifest])
  // Buildings with a real footprint merge into one mesh per source; 'house' roofs vary like a real street.
  const buildings = useMemo(() => {
    const roofs = [palette.roof, palette.rock, palette.woodDark, palette.dirt]
    const bySource = new Map<string, Piece[]>()
    for (const p of manifest.pieces) if (p.footprint) bySource.set(p.source, [...(bySource.get(p.source) ?? []), p])
    return [...bySource.values()].map((list) =>
      footprintGeometry(list.map((p, i) => ({ ring: p.footprint!, height: p.height ?? 4, roof: p.source === 'house' ? roofs[i % roofs.length] : palette.roof })), palette.wall, palette.waterDeep, ground),
    )
  }, [manifest, palette, ground])
  const still = useMemo(() => manifest.pieces.filter((p) => !p.motion && !p.footprint), [manifest])
  const moving = useMemo(() => manifest.pieces.filter((p) => p.motion && kit[p.source]), [manifest, kit])
  const [w, d] = manifest.terrain.size
  const span = Math.max(w, d)
  return (
    <>
      <Lights style="toon" extent={span * 0.62} fog={[span * 1.1, span * 2.6]} shadowMap={mobile ? 1024 : 4096} />
      <mesh geometry={terrain} material={material} receiveShadow />
      <mesh geometry={paths} material={pathMaterial} receiveShadow />
      <Water terrain={manifest.terrain} palette={palette} look={style.water} />
      {buildings.map((g, i) => (
        <mesh key={i} geometry={g} material={material} castShadow receiveShadow>
          <Outlines thickness={OUTLINE_PX} color={OUTLINE} />
        </mesh>
      ))}
      <Pieces pieces={still} builders={kit} palette={palette} material={material} outline ground={ground} />
      {moving.map((p) => (
        <Moving key={p.id} piece={p} kit={kit} palette={palette} material={material} ground={ground} />
      ))}
    </>
  )
}

const LEGS: V3[] = [[0.45, 0.8, 0.16], [0.45, 0.8, -0.16], [-0.45, 0.8, 0.16], [-0.45, 0.8, -0.16]]

function Moving({ piece, kit, palette, material, ground }: { piece: Piece; kit: Builders; palette: Palette; material: Material; ground: (x: number, z: number) => number }) {
  const ref = useRef<Group>(null!)
  const legs = useRef<(Mesh | null)[]>([])
  const body = useMemo(() => kit[piece.source](palette), [kit, piece.source, palette])
  const leg = useMemo(() => kit[`${piece.source}Leg`]?.(palette), [kit, piece.source, palette])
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
      g.position.set(px, ground0(ground, px, pz) + y + Math.abs(Math.sin(t * 7)) * 0.05, pz)
      g.rotation.y = Math.atan2(-Math.cos(a) * m.speed, -Math.sin(a) * m.speed) // face the direction of travel
      legs.current.forEach((l, i) => l && (l.rotation.z = Math.sin(t * 7 + (i === 1 || i === 2 ? Math.PI : 0)) * 0.45))
    } else {
      g.position.y = ground0(ground, x, z) + y + Math.sin(t * 1.6) * 0.05
      g.rotation.z = Math.sin(t * 1.2) * 0.05
    }
  })
  const s = piece.scale ?? 1
  return (
    <group
      ref={ref}
      position={[x, ground0(ground, x, z) + y, z]}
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

// Markers: an icon when far away, the full label (name and price) when close, hovered, focused or selected.
function Markers(props: {
  activities: Activity[]
  ground: (x: number, z: number) => number
  span: number
  selected?: string | null
  onSelect?: (id: string) => void
  prices?: Record<string, string>
  portal: RefObject<HTMLDivElement>
}) {
  const { activities, ground } = props
  const camera = useThree((s) => s.camera)
  const [hover, setHover] = useState<string | null>(null)
  const [near, setNear] = useState<Record<string, boolean>>({})
  const nearRef = useRef(near)
  const spots = useMemo(() => activities.map((a) => new Vector3(a.spot[0], ground0(ground, a.spot[0], a.spot[2]) + a.spot[1], a.spot[2])), [activities, ground])
  useFrame(() => {
    let changed = false
    const next = { ...nearRef.current }
    activities.forEach((a, i) => {
      const n = camera.position.distanceTo(spots[i]) < props.span * 0.32
      if (next[a.activityId] !== n) {
        next[a.activityId] = n
        changed = true
      }
    })
    if (changed) setNear((nearRef.current = next))
  })
  return activities.map((a, i) => {
    const on = a.activityId === props.selected
    const full = on || hover === a.activityId || near[a.activityId] || !a.icon
    const price = props.prices?.[a.activityId]
    return (
      <group key={a.activityId} position={[spots[i].x, spots[i].y - a.spot[1], spots[i].z]}>
        <Halo on={on} visible={on || hover === a.activityId} size={MathUtils.clamp(new Vector3(...a.cameraTarget.position).distanceTo(new Vector3(...a.cameraTarget.lookAt)) / 5, 3, props.span / 30)} />
        <Html position={[0, a.spot[1], 0]} center zIndexRange={[30, 0]} portal={props.portal}>
          <div className="flex -translate-y-1/2 flex-col items-center">
            <button
              type="button"
              aria-pressed={on}
              aria-label={`${a.name}${price ? `, ${price}` : ''}`}
              title={a.name}
              onClick={() => props.onSelect?.(a.activityId)}
              onPointerEnter={() => setHover(a.activityId)}
              onPointerLeave={() => setHover(null)}
              onFocus={() => setHover(a.activityId)}
              onBlur={() => setHover(null)}
              className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-2xl border-2 border-amber-950 leading-tight text-amber-950 shadow-[0_3px_0_#451a03] transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300 ${full ? 'px-3 py-1.5' : 'px-1.5 py-1'} ${on ? 'bg-amber-400' : 'bg-amber-50'}`}
            >
              {a.icon && <span aria-hidden className="text-base">{a.icon}</span>}
              {full && (
                <span className="flex flex-col items-start">
                  <span className="text-sm font-bold">{a.name}</span>
                  {price && <span className="text-xs">{price}</span>}
                </span>
              )}
            </button>
            <span aria-hidden className="h-3 w-0.5 bg-amber-950" />
          </div>
        </Html>
      </group>
    )
  })
}

// Pulsing ring on the ground under a hovered or selected activity.
function Halo({ on, visible, size }: { on: boolean; visible: boolean; size: number }) {
  const ref = useRef<Mesh>(null!)
  useFrame(({ clock }) => ref.current.scale.setScalar(size * (1 + Math.sin(clock.elapsedTime * 3) * 0.06)))
  return (
    <mesh ref={ref} visible={visible} rotation-x={-Math.PI / 2} position-y={0.3}>
      <ringGeometry args={[0.8, 1, 48]} />
      <meshBasicMaterial color={on ? '#f6b537' : '#fff7e0'} transparent opacity={0.85} depthWrite={false} toneMapped={false} />
    </mesh>
  )
}

function CameraRig({ manifest, selected, playFlyover, onFlyoverEnd }: { manifest: Manifest; selected?: string | null; playFlyover?: boolean; onFlyoverEnd?: () => void }) {
  const ref = useRef<CameraControls>(null!)
  const aspect = useThree((s) => s.size.width / s.size.height)
  const [w, d] = manifest.terrain.size
  const span = Math.max(w, d)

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
    const margin = span * 0.06
    const fit = (dir: Vector3) => {
      const right = new Vector3(dir.z, 0, -dir.x).normalize()
      const across = Math.max(...spots.map(([x, , z]) => Math.abs((x - cx) * right.x + (z - cz) * right.z))) + margin * 1.4
      const deep = Math.max(...spots.map(([x, , z]) => Math.abs((x - cx) * dir.x + (z - cz) * dir.z))) + margin
      return Math.max(across / (tanV * aspect), (deep * 0.8) / tanV)
    }
    const [dir, dist] = flat
      .map(([x, z]) => new Vector3(x, 0, z).normalize().setY(0.75).normalize())
      .map((v) => [v, fit(v)] as const)
      .reduce((a, b) => (b[1] < a[1] ? b : a))
    const lookAt: V3 = [cx, 0, cz]
    return { position: dir.clone().multiplyScalar(Math.min(span * 1.5, dist)).add(new Vector3(...lookAt)).toArray() as V3, lookAt }
  }, [aspect, manifest, span])
  const placed = useRef(false)

  useEffect(() => {
    ref.current.setBoundary(new Box3(new Vector3(-w / 2, -2, -d / 2), new Vector3(w / 2, span / 8, d / 2)))
  }, [w, d, span])

  useEffect(() => {
    if (playFlyover) return
    const a = manifest.activities.find((x) => x.activityId === selected)
    const { position, lookAt } = a ? a.cameraTarget : home
    void ref.current.setLookAt(...position, ...lookAt, placed.current) // first placement is instant
    placed.current = true
  }, [selected, playFlyover, home, manifest])

  // Scripted intro: drop in from high above, visit the featured activities with a slow drift, return.
  useEffect(() => {
    if (!playFlyover) return
    const c = ref.current
    let live = true
    const high = { position: home.position.map((v, i) => v * (i === 1 ? 2.2 : 1.5)) as V3, lookAt: home.lookAt }
    const ids = manifest.flyover ?? manifest.activities.map((a) => a.activityId)
    const shots = ids.map((id) => manifest.activities.find((a) => a.activityId === id)?.cameraTarget).filter((s) => s !== undefined)
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
    // Fixed shot timings (about 4 s each) so the recording is easy to cut.
    ;(async () => {
      await c.setLookAt(...high.position, ...high.lookAt, false)
      c.smoothTime = 0.8
      for (const shot of [home, ...shots, home]) {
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

  return <CameraControls ref={ref} makeDefault minDistance={6} maxDistance={span * 1.6} minPolarAngle={0.15} maxPolarAngle={1.25} dollyToCursor />
}
