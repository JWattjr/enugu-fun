import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { Color, PlaneGeometry, ShaderMaterial, UniformsLib, UniformsUtils, Vector3 } from 'three'
import type { Palette } from './shapes'
import type { Circle } from './terrain'

const MAX_CIRCLES = 16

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

// Same smooth-union distance as terrain.ts, so the foam sits exactly on the shoreline.
const fragmentShader = /* glsl */ `
#define MAX_CIRCLES ${MAX_CIRCLES}
uniform vec3 uCircles[MAX_CIRCLES];
uniform int uCount;
uniform float uTime;
uniform float uBands;
uniform float uSoft;
uniform vec3 uShallow;
uniform vec3 uDeep;
uniform vec3 uFoam;
varying vec2 vXZ;
#include <fog_pars_fragment>

float lakeSdf(vec2 p) {
  float d = 1e5;
  float k = 2.5;
  for (int i = 0; i < MAX_CIRCLES; i++) {
    if (i >= uCount) break;
    float b = length(p - uCircles[i].xy) - uCircles[i].z;
    float h = max(k - abs(d - b), 0.0) / k;
    d = min(d, b) - h * h * k * 0.25;
  }
  return d;
}

void main() {
  float wobble = 0.12 * sin(vXZ.x * 1.3 + uTime * 0.8) * sin(vXZ.y * 1.1 - uTime * 0.6);
  float d = -(lakeSdf(vXZ) + wobble); // distance in from the shore
  float deep = clamp(d / 5.0, 0.0, 1.0);
  if (uBands > 0.0) deep = floor(deep * uBands + 0.5) / uBands;
  vec3 col = mix(uShallow, uDeep, deep);
  // A solid rim of foam on the shore, plus wave lines that roll in towards it.
  float rim = 1.0 - smoothstep(0.14, 0.14 + max(uSoft * 2.0, 0.03), d);
  float f = fract(d * 0.9 + uTime * 0.3);
  float wave = (smoothstep(0.7 - uSoft, 0.7, f) - smoothstep(0.8, 0.8 + uSoft, f)) * (1.0 - smoothstep(0.5, 1.8, d));
  col = mix(col, uFoam, clamp(rim + wave * 0.9, 0.0, 1.0));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`

export type WaterLook = { bands: number; soft: number }

export function Water({ lake, palette, look }: { lake: Circle[]; palette: Palette; look: WaterLook }) {
  const { geometry, material } = useMemo(() => {
    const minX = Math.min(...lake.map(([x, , r]) => x - r)) - 2
    const maxX = Math.max(...lake.map(([x, , r]) => x + r)) + 2
    const minZ = Math.min(...lake.map(([, z, r]) => z - r)) - 2
    const maxZ = Math.max(...lake.map(([, z, r]) => z + r)) + 2
    const geometry = new PlaneGeometry(maxX - minX, maxZ - minZ).rotateX(-Math.PI / 2).translate((minX + maxX) / 2, 0, (minZ + maxZ) / 2)
    const circles = Array.from({ length: MAX_CIRCLES }, (_, i) => new Vector3(...(lake[i] ?? [0, 0, 0])))
    const material = new ShaderMaterial({
      vertexShader,
      fragmentShader,
      fog: true,
      uniforms: UniformsUtils.merge([
        UniformsLib.fog,
        {
          uCircles: { value: circles },
          uCount: { value: Math.min(lake.length, MAX_CIRCLES) },
          uTime: { value: 0 },
          uBands: { value: look.bands },
          uSoft: { value: look.soft },
          uShallow: { value: new Color(palette.water) },
          uDeep: { value: new Color(palette.waterDeep) },
          uFoam: { value: new Color(palette.foam) },
        },
      ]),
    })
    return { geometry, material }
  }, [lake, palette, look])

  useFrame((_, dt) => {
    material.uniforms.uTime.value += dt
  })
  return <mesh geometry={geometry} material={material} />
}
