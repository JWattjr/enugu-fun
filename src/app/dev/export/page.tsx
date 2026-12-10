'use client'
import { Bounds, OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { useEffect, useMemo, useState } from 'react'
import type { BufferGeometry } from 'three'
import { builders, glbName } from '@/map/builders'
import { geometryToGlb, glbToGeometry } from '@/map/kit/glb'
import { palette } from '@/map/kit/shapes'
import { Lights, styles } from '@/map/kit/style'

// Dev tool: every map piece exported to .glb with GLTFExporter (the same files seed.ts puts in the
// Walrus kit quilt). The preview re-imports the piece from its own .glb to prove the round trip.
const all = builders as Record<string, (p: typeof palette) => BufferGeometry>
const names = Object.keys(all)
const toGlb = (name: string) => geometryToGlb(all[name](palette), name)
function save(name: string, data: ArrayBuffer) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([data], { type: 'model/gltf-binary' }))
  a.download = glbName(name)
  a.click()
  URL.revokeObjectURL(a.href)
}
const btn = 'rounded-lg border-2 border-amber-950 bg-amber-50 px-2 py-1 font-semibold hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300'

export default function ExportPage() {
  const [pick, setPick] = useState(names[0])
  const [shown, setShown] = useState<{ geometry: BufferGeometry; bytes: number } | null>(null)
  const material = useMemo(() => styles.toon.material(), [])
  useEffect(() => {
    let live = true
    void toGlb(pick).then(async (data) => {
      const geometry = await glbToGeometry(data)
      if (live) setShown({ geometry, bytes: data.byteLength })
    })
    return () => {
      live = false
    }
  }, [pick])

  return (
    <main className="grid min-h-0 flex-1 grid-cols-[17rem_1fr]">
      <aside className="max-h-[calc(100dvh-3rem)] overflow-y-auto border-r-2 border-amber-950 p-3 text-sm">
        <h1 className="text-base font-bold">Map pieces as .glb</h1>
        <p className="mb-2 text-xs text-amber-900">{names.length} pieces. seed.ts stores these files on Walrus as one quilt.</p>
        <button type="button" className={`${btn} mb-3 w-full`} onClick={async () => { for (const n of names) save(n, await toGlb(n)) }}>
          Download all
        </button>
        <ul className="space-y-1">
          {names.map((n) => (
            <li key={n} className="flex items-center gap-1">
              <button type="button" aria-pressed={n === pick} onClick={() => setPick(n)} className={`flex-1 rounded-md px-2 py-1 text-left font-mono text-xs ${n === pick ? 'bg-amber-400' : 'hover:bg-amber-100'}`}>
                {glbName(n)}
              </button>
              <button type="button" aria-label={`Download ${glbName(n)}`} className={`${btn} text-xs`} onClick={async () => save(n, await toGlb(n))}>
                .glb
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <section className="relative min-h-[420px]">
        <p className="absolute left-3 top-3 z-10 rounded-lg border-2 border-amber-950 bg-amber-50 px-2 py-1 text-xs">
          {glbName(pick)}
          {shown && ` · ${Math.round(shown.bytes / 1024)} KB · re-imported from its own .glb`}
        </p>
        <Canvas camera={{ position: [4, 3, 5], fov: 35 }} style={{ background: styles.toon.sky }}>
          <Lights style="toon" extent={10} />
          <Bounds fit clip observe margin={1.4} key={pick}>
            {shown && <mesh geometry={shown.geometry} material={material} />}
          </Bounds>
          <OrbitControls makeDefault />
        </Canvas>
      </section>
    </main>
  )
}
