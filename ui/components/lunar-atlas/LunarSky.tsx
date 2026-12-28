// The sky over Moon Base Zero: the Milky Way, the stars, and the sun itself.
//
// WHAT IS TRUE AND WHAT IS A CHOICE. A camera exposed for sunlit regolith records
// no stars at all, which is why every Apollo surface frame has an empty black sky.
// This sky is what the eye would find by turning away from the ground for a few
// minutes: black, but full. It is kept well under the brightness of anything
// standing on the ridge, so the base is still what the frame is exposed for.
//
// The band is laid by hand rather than by star chart. Its place here is a
// composition decision — it rises behind the settlement from the home camera — and
// nothing in the scene claims otherwise.
//
// Everything here draws FIRST and writes no depth: the backdrop, then the stars,
// then the sun. Whatever is really there (terrain, hardware, Earth) is painted over
// it, so a ridge occludes the sun by standing in front of it and no depth
// comparison is asked of a buffer that cannot answer one at that range (see the
// depth note in EarthGlobe).
import { useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { capLocalDirection } from '@/lib/lunar-atlas/southpole'
import { exposureFor } from '@/lib/lunar-atlas/sun'

const NO_RAYCAST = () => {}

// Drawn before the scene's own objects, in this order.
const ORDER_BACKDROP = -100
const ORDER_STARS = -90
const ORDER_SUN = -80

// ---------------------------------------------------------------------------
// The galactic frame
// ---------------------------------------------------------------------------

// The galactic centre, as a bearing and elevation from the ridge, and how steeply
// the band climbs through it. The home camera looks along bearing ~124.
const CORE_BEARING_DEG = 121
const CORE_ELEV_DEG = 9
const BAND_CLIMB_DEG = 38

const GALAXY = (() => {
  const core = new THREE.Vector3(...capLocalDirection(CORE_BEARING_DEG, CORE_ELEV_DEG))
  const higher = new THREE.Vector3(...capLocalDirection(CORE_BEARING_DEG, CORE_ELEV_DEG + 1))
  const up = higher.addScaledVector(core, -higher.dot(core)).normalize()
  const side = new THREE.Vector3().crossVectors(core, up).normalize()
  const climb = (BAND_CLIMB_DEG * Math.PI) / 180
  const along = side.multiplyScalar(Math.cos(climb)).addScaledVector(up, Math.sin(climb)).normalize()
  const pole = new THREE.Vector3().crossVectors(core, along).normalize()
  return { core, along, pole }
})()

// ---------------------------------------------------------------------------
// The Milky Way
// ---------------------------------------------------------------------------

// Linear screen brightness of the brightest cloud, after exposure and before the
// tone curve. Mid-grey is 0.18.
const BAND_PEAK = 0.062

// The band and a margin, not the whole sky: past this latitude the light is nil, and
// spending the texture on it would cost the band half its sharpness.
const BAKE_LAT = 0.62
const BAKE_W = 4096
const BAKE_H = 808

const BAKE_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`

// In galactic coordinates: u is longitude with the core at the middle, v latitude.
const BAKE_FRAGMENT = /* glsl */ `
varying vec2 vUv;
float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
    f.z);
}
float fbm(vec3 p) {
  float a = 0.5;
  float s = 0.0;
  for (int i = 0; i < 8; i++) {
    s += a * noise(p);
    p = p * 2.03 + vec3(11.3, 4.7, 7.9);
    a *= 0.56;
  }
  return s;
}
void main() {
  float lon = (vUv.x - 0.5) * 6.2831853;
  float lat = (vUv.y - 0.5) * ${(2 * BAKE_LAT).toFixed(3)};
  vec3 d = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));

  // Longitude's pull toward the core: 1 there, 0 at the anticentre.
  float toCore = 0.5 + 0.5 * cos(lon);
  float warp = (fbm(d * 3.1 + 5.0) - 0.5) * 0.16;
  float b = lat + warp;

  float width = mix(0.07, 0.125, toCore * toCore);
  float disc = exp(-pow(abs(b) / width, 1.6));
  float bulge = exp(-(lon * lon / 0.12 + b * b / 0.014));
  float halo = exp(-abs(b) / (width * 2.6)) * 0.1;

  float clouds = smoothstep(0.28, 0.78, fbm(d * 7.0));
  float light = disc * mix(0.35, 1.0, clouds) * mix(0.28, 0.85, toCore) + bulge * 0.75 + halo * mix(0.3, 1.0, toCore);

  // Dust: dark lanes along the plane, torn into filaments, thickest at the core.
  float torn = fbm(d * vec3(9.0, 22.0, 9.0) + 21.0);
  float lane = exp(-pow(abs(b + 0.012 + (fbm(d * 5.0 + 9.0) - 0.5) * 0.09) / 0.052, 2.0));
  float dust = lane * smoothstep(0.34, 0.62, torn) * mix(0.55, 1.0, toCore);
  float wisps = smoothstep(0.52, 0.8, fbm(d * 13.0 + 40.0)) * disc * 0.45;
  light *= 1.0 - clamp(dust * 0.9 + wisps, 0.0, 0.94);

  // Unresolved stars: grain that lives only where the band is.
  float grain = pow(noise(d * 520.0), 4.0) + 0.6 * pow(noise(d * 270.0 + 3.0), 5.0);
  light *= 0.84 + grain * 1.5;

  vec3 cool = vec3(0.52, 0.67, 1.0);
  vec3 warm = vec3(1.0, 0.82, 0.65);
  vec3 tone = mix(cool, warm, clamp(bulge * 1.15 + toCore * disc * 0.45 + dust * 0.4, 0.0, 1.0));
  // Emission nebulae, sparse and small.
  float h2 = smoothstep(0.7, 0.86, fbm(d * 17.0 + 71.0)) * disc;
  vec3 col = tone * light + vec3(1.0, 0.3, 0.42) * h2 * 0.18;
  col *= 1.0 - smoothstep(${(BAKE_LAT * 0.6).toFixed(3)}, ${(BAKE_LAT * 0.97).toFixed(3)}, abs(lat));
  gl_FragColor = vec4(col, 1.0);
}`

// Rendered at the far plane from the view rotation alone, so it has no parallax and
// no size to get wrong.
const BACKDROP_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = clip.xyww;
}`

const BACKDROP_FRAGMENT = /* glsl */ `
uniform sampler2D band;
uniform vec3 core;
uniform vec3 along;
uniform vec3 pole;
uniform float gain;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float lon = atan(dot(d, along), dot(d, core));
  float lat = asin(clamp(dot(d, pole), -1.0, 1.0));
  vec3 c = texture2D(band, vec2(lon / 6.2831853 + 0.5, lat / ${(2 * BAKE_LAT).toFixed(3)} + 0.5)).rgb;
  gl_FragColor = vec4(c * gain, 1.0);
}`

// Baked once on the GPU. Eight octaves of noise several times over per sample is not
// something to pay every frame for a sky that never changes.
function useMilkyWay(): THREE.Texture {
  const gl = useThree((s) => s.gl)
  const target = useMemo(
    () =>
      new THREE.WebGLRenderTarget(BAKE_W, BAKE_H, {
        type: THREE.HalfFloatType,
        depthBuffer: false,
        wrapS: THREE.RepeatWrapping,
        // No mipmaps: the longitude wrap is a discontinuity in uv, and a mip chain
        // draws it as a seam from pole to pole.
        generateMipmaps: false,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
      }),
    []
  )
  useEffect(() => {
    const material = new THREE.ShaderMaterial({
      vertexShader: BAKE_VERTEX,
      fragmentShader: BAKE_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    })
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
    quad.frustumCulled = false
    const scene = new THREE.Scene()
    scene.add(quad)
    const before = gl.getRenderTarget()
    gl.setRenderTarget(target)
    gl.render(scene, new THREE.Camera())
    gl.setRenderTarget(before)
    quad.geometry.dispose()
    material.dispose()
  }, [gl, target])
  useEffect(() => () => target.dispose(), [target])
  return target.texture
}

function MilkyWay({ exposure }: { exposure: number }) {
  const band = useMilkyWay()
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: BACKDROP_VERTEX,
        fragmentShader: BACKDROP_FRAGMENT,
        uniforms: {
          band: { value: band },
          core: { value: GALAXY.core },
          along: { value: GALAXY.along },
          pole: { value: GALAXY.pole },
          gain: { value: 0 },
        },
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
      }),
    [band]
  )
  useEffect(() => () => material.dispose(), [material])
  useEffect(() => {
    material.uniforms.gain.value = BAND_PEAK / exposure
  }, [material, exposure])
  return (
    <mesh
      material={material}
      renderOrder={ORDER_BACKDROP}
      frustumCulled={false}
      raycast={NO_RAYCAST}
    >
      <sphereGeometry args={[1, 32, 16]} />
    </mesh>
  )
}

// ---------------------------------------------------------------------------
// The stars
// ---------------------------------------------------------------------------
//
//   - POINTS, a pixel or two across, not sprites that scale with distance: those
//     came out as thousands of evenly bright discs, which is what a game skybox
//     looks like.
//   - A MAGNITUDE DISTRIBUTION. Real star counts rise about 2.5x per magnitude, so
//     for every bright star there are dozens at the limit of sight. A handful carry
//     the sky and the rest are dust.
//   - Concentrated along the same band the backdrop draws.
//
// Brightness is authored as a SCREEN value and divided by the exposure, so the stars
// hold still while the exposure opens up under a low sun.
const STAR_COUNT = 16000
const STAR_PEAK = 2.2
const STAR_MAG_SPAN = 6.4

function buildStarfield(): THREE.BufferGeometry {
  // Deterministic, so the sky is the same sky on every load.
  let seed = 20260101
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return seed / 0x100000000
  }
  const positions = new Float32Array(STAR_COUNT * 3)
  const colors = new Float32Array(STAR_COUNT * 3)
  const sizes = new Float32Array(STAR_COUNT)
  const v = new THREE.Vector3()
  const tint = new THREE.Color()
  const k = Math.pow(10, 0.4 * STAR_MAG_SPAN)
  for (let i = 0; i < STAR_COUNT; i++) {
    if (rand() < 0.55) {
      // Toward the plane: a Gaussian in galactic latitude, about 6° wide.
      const lon = rand() * Math.PI * 2
      const g = Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(rand() * Math.PI * 2)
      const lat = g * 0.11
      v.copy(GALAXY.core)
        .multiplyScalar(Math.cos(lon) * Math.cos(lat))
        .addScaledVector(GALAXY.along, Math.sin(lon) * Math.cos(lat))
        .addScaledVector(GALAXY.pole, Math.sin(lat))
    } else {
      const z = rand() * 2 - 1
      const t = rand() * Math.PI * 2
      const r = Math.sqrt(1 - z * z)
      v.set(r * Math.cos(t), z, r * Math.sin(t))
    }
    positions.set([v.x, v.y, v.z], i * 3)

    // Counts go as 10^(0.4 m): invert that CDF so most stars land at the faint end.
    const mag = Math.log10(1 + rand() * (k - 1)) / 0.4
    const flux = Math.pow(10, -0.4 * mag)
    // Star colour by temperature, mostly near white: a few blue-white, a few orange.
    const temp = rand()
    if (temp < 0.2) tint.setRGB(0.68, 0.8, 1)
    else if (temp > 0.84) tint.setRGB(1, 0.78, 0.56)
    else tint.setRGB(1, 0.96, 0.92)
    // The curve a long exposure has: the faint end lifted into sight, the bright end
    // spent on size rather than on brighter pixels.
    const brightness = 0.045 + Math.pow(flux, 0.55)
    colors.set([tint.r * brightness, tint.g * brightness, tint.b * brightness], i * 3)
    sizes[i] = 1.15 + 3.4 * Math.pow(flux, 0.42)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1))
  return geo
}

const STAR_VERTEX = /* glsl */ `
attribute float size;
attribute vec3 color;
uniform float pixelRatio;
varying vec3 vColor;
void main() {
  vColor = color;
  vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = clip.xyww;
  gl_PointSize = size * pixelRatio;
}`

const STAR_FRAGMENT = /* glsl */ `
uniform float gain;
varying vec3 vColor;
void main() {
  // A hot core in a soft skirt, so a star lands on the pixel grid as a star.
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = exp(-d * d * 4.5) * (1.0 - smoothstep(0.75, 1.0, d));
  gl_FragColor = vec4(vColor * gain * a, 1.0);
}`

function Starfield({ exposure }: { exposure: number }) {
  const geometry = useMemo(buildStarfield, [])
  useEffect(() => () => geometry.dispose(), [geometry])
  const dpr = useThree((s) => s.viewport.dpr)
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: STAR_VERTEX,
        fragmentShader: STAR_FRAGMENT,
        uniforms: { gain: { value: 1 }, pixelRatio: { value: 1 } },
        // Additive but not `transparent`, which is what keeps it in the opaque pass
        // and therefore UNDER Earth and the ridge instead of over them.
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
      }),
    []
  )
  useEffect(() => () => material.dispose(), [material])
  useEffect(() => {
    material.uniforms.gain.value = STAR_PEAK / exposure
    material.uniforms.pixelRatio.value = dpr
  }, [material, exposure, dpr])
  return (
    <points
      geometry={geometry}
      material={material}
      renderOrder={ORDER_STARS}
      frustumCulled={false}
      raycast={NO_RAYCAST}
    />
  )
}

// ---------------------------------------------------------------------------
// The sun
// ---------------------------------------------------------------------------

// The scene has always been lit by a sun nobody could turn round and look at. This
// is its disc and the glare a lens makes of it: no haze, because there is no air,
// but every camera ever pointed at it has drawn a star of it anyway.
const GLARE_HALF_ANGLE = 0.34

const SUN_VERTEX = /* glsl */ `
uniform vec3 sunDir;
uniform vec3 upHint;
uniform float spread;
varying vec2 vAt;
void main() {
  vAt = position.xy;
  vec3 z = mat3(viewMatrix) * sunDir;
  vec3 x = normalize(cross(mat3(viewMatrix) * upHint, z));
  vec3 y = cross(z, x);
  vec3 p = z + (x * position.x + y * position.y) * spread;
  vec4 clip = projectionMatrix * vec4(p, 1.0);
  gl_Position = clip.xyww;
}`

const SUN_FRAGMENT = /* glsl */ `
uniform float gain;
varying vec2 vAt;
void main() {
  float r = length(vAt);
  float az = atan(vAt.y, vAt.x);
  // The disc, a touch over true size so it survives a phone's pixel grid.
  float core = smoothstep(0.028, 0.016, r) * 90.0;
  // Falls off as a lens scatters: steep, then a long faint skirt that reaches zero
  // before the quad ends.
  float edge = 1.0 - smoothstep(0.25, 1.0, r);
  float glow = (0.0042 / (r * r + 0.0009) + 0.012 / (r + 0.05)) * edge;
  // Six blades in the iris. Needles, tapering, each a little different.
  float needle = pow(abs(cos(az * 3.0 + 0.6)), 900.0 * r + 40.0);
  float reach = 0.55 + 0.45 * sin(az * 2.0 + 0.7);
  float star = needle * exp(-r * 7.0 / (0.35 + reach)) * 1.5 * edge;
  vec3 col = vec3(1.0, 0.97, 0.92) * (core + glow * 1.4 + star);
  gl_FragColor = vec4(col * gain, 1.0);
}`

function SunDisc({ dir, exposure }: { dir: THREE.Vector3; exposure: number }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SUN_VERTEX,
        fragmentShader: SUN_FRAGMENT,
        uniforms: {
          sunDir: { value: new THREE.Vector3() },
          upHint: { value: new THREE.Vector3(...capLocalDirection(0, 90)) },
          spread: { value: Math.tan(GLARE_HALF_ANGLE) },
          gain: { value: 1 },
        },
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
      }),
    []
  )
  useEffect(() => () => material.dispose(), [material])
  useEffect(() => {
    material.uniforms.sunDir.value.copy(dir).normalize()
    material.uniforms.gain.value = 1 / exposure
  }, [material, dir, exposure])
  return (
    <mesh
      material={material}
      renderOrder={ORDER_SUN}
      frustumCulled={false}
      raycast={NO_RAYCAST}
    >
      <planeGeometry args={[2, 2]} />
    </mesh>
  )
}

export default function LunarSky({
  sunDir,
  elevationDeg,
}: {
  sunDir: THREE.Vector3
  elevationDeg: number
}) {
  const exposure = exposureFor(elevationDeg)
  return (
    <>
      <MilkyWay exposure={exposure} />
      <Starfield exposure={exposure} />
      <SunDisc dir={sunDir} exposure={exposure} />
    </>
  )
}
