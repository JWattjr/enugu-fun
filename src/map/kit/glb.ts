import { type BufferGeometry, Mesh, MeshStandardMaterial } from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

// Each piece is one mesh with vertex colours, so its .glb is tiny and needs no textures. The material
// stored in the file is ignored on load: the map applies its own toon shading at render time.
export async function geometryToGlb(geometry: BufferGeometry, name: string): Promise<ArrayBuffer> {
  const mesh = new Mesh(geometry, new MeshStandardMaterial({ vertexColors: true }))
  mesh.name = name
  return (await new GLTFExporter().parseAsync(mesh, { binary: true })) as ArrayBuffer
}

export async function glbToGeometry(data: ArrayBuffer): Promise<BufferGeometry> {
  const gltf = await new GLTFLoader().parseAsync(data, '')
  let found: BufferGeometry | undefined
  gltf.scene.traverse((o) => {
    if (!found && (o as Mesh).isMesh) found = (o as Mesh).geometry
  })
  if (!found) throw new Error('no mesh in .glb')
  return found
}
