import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, PlaneGeometry, RedFormat, ShaderMaterial, UniformsLib, UniformsUtils, Vector4 } from 'three'
import type { Palette } from './shapes'
import { type Terrain, waterField } from './terrain'

const vertexShader = /* glsl */ `
varying vec2 vXZ;
#include <fog_pars_vertex>
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vXZ = world.xz;
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`

// uField holds the signed distance to the shoreline (metres), so the foam follows the real outline.
// uScale stretches the foam and waves with the venue's size; fwidth keeps them crisp but not aliased.
const fragmentShader = /* glsl */ `
uniform sampler2D uField;
uniform vec4 uBox;
uniform float uTime;
uniform float uBands;
uniform float uSoft;
uniform float uScale;
uniform vec3 uShallow;
uniform vec3 uDeep;
uniform vec3 uFoam;
varying vec2 vXZ;
#include <fog_pars_fragment>

void main() {
  float k = uScale;
  float wobble = 0.12 * k * sin(vXZ.x * 1.3 / k + uTime * 0.8) * sin(vXZ.y * 1.1 / k - uTime * 0.6);
  float d = -(texture2D(uField, (vXZ - uBox.xy) / uBox.zw).r + wobble) / k; // distance in from the shore
  float aa = fwidth(d);
  float deep = clamp(d / 5.0, 0.0, 1.0);
  if (uBands > 0.0) deep = floor(deep * uBands + 0.5) / uBands;
  vec3 col = mix(uShallow, uDeep, deep);
  float soft = max(uSoft, aa);
  // A solid rim of foam on the shore, plus wave lines that roll in towards it.
  float rim = 1.0 - smoothstep(0.14, 0.14 + max(soft * 2.0, 0.03), d);
  float f = fract(d * 0.9 + uTime * 0.3);
  float wave = (smoothstep(0.7 - soft, 0.7, f) - smoothstep(0.8, 0.8 + soft, f)) * (1.0 - smoothstep(0.5, 1.8, d)) * (1.0 - smoothstep(0.15, 0.4, aa));
  col = mix(col, uFoam, clamp(rim + wave * 0.9, 0.0, 1.0));
  // Sun glints: small dots that twinkle on open water, faded out when zoomed far away.
  vec2 g = vXZ / (1.6 * k);
  float h = fract(sin(dot(floor(g), vec2(12.9898, 78.233))) * 43758.5453);
  float glint = (1.0 - smoothstep(0.05, 0.11, length(fract(g) - 0.5))) * step(0.97, 0.5 + 0.5 * sin(uTime * 1.7 + h * 40.0));
  col = mix(col, uFoam, glint * step(0.3, deep) * (1.0 - smoothstep(0.08, 0.25, aa)));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`

export type WaterLook = { bands: number; soft: number }

export function Water({ terrain, palette, look }: { terrain: Terrain; palette: Palette; look: WaterLook }) {
  const { geometry, material } = useMemo(() => {
    const f = waterField(terrain)
    const pts = terrain.water.flatMap((w) => w.ring)
    const [minX, maxX] = [Math.min(...pts.map((p) => p[0])) - 4, Math.max(...pts.map((p) => p[0])) + 4]
    const [minZ, maxZ] = [Math.min(...pts.map((p) => p[1])) - 4, Math.max(...pts.map((p) => p[1])) + 4]
    const geometry = new PlaneGeometry(maxX - minX, maxZ - minZ).rotateX(-Math.PI / 2).translate((minX + maxX) / 2, 0, (minZ + maxZ) / 2)
    // Half floats filter linearly on every WebGL2 device; full floats need an extension phones may lack.
    const tex = new DataTexture(Uint16Array.from(f.data, (v) => DataUtils.toHalfFloat(v)), f.nx, f.nz, RedFormat, HalfFloatType)
    tex.magFilter = tex.minFilter = LinearFilter
    tex.needsUpdate = true
    const material = new ShaderMaterial({
      vertexShader,
      fragmentShader,
      fog: true,
      uniforms: UniformsUtils.merge([
        UniformsLib.fog,
        {
          uBox: { value: new Vector4(f.x0 - f.step / 2, f.z0 - f.step / 2, f.nx * f.step, f.nz * f.step) }, // texel centres on grid points
          uTime: { value: 0 },
          uBands: { value: look.bands },
          uSoft: { value: look.soft },
          uScale: { value: Math.max(1, Math.max(...terrain.size) / 150) },
          uShallow: { value: new Color(palette.water) },
          uDeep: { value: new Color(palette.waterDeep) },
          uFoam: { value: new Color(palette.foam) },
        },
      ]),
    })
    material.uniforms.uField = { value: tex } // textures must not go through UniformsUtils.merge (it clones them)
    return { geometry, material }
  }, [terrain, palette, look])

  useFrame((_, dt) => {
    material.uniforms.uTime.value += dt
  })
  return <mesh geometry={geometry} material={material} />
}
