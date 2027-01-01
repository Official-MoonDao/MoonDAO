// On-surface 3D model for a project. If the project supplies a `modelURI` (GLB),
// it's loaded via drei useGLTF and normalized (centered, scaled, seated on the
// ground) with the project's optional ModelTransform; while it loads or if it
// fails, a detailed procedural stand-in for the project type is shown. When no
// modelURI is given, the procedural model is used directly. Everything is
// oriented so its "up" is the local surface normal and seated at the surface.
//
// The procedural installations are intentionally detailed — modules with
// airlocks and lit windows, solar farms, radiators, landing gear, rovers with
// rocker-bogie wheels, ISRU tanks and piping — so that drilling into a project
// reveals a legible little outpost rather than a blob.

import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import {
  ComponentType,
  ReactNode,
  RefObject,
  Suspense,
  useEffect,
  useMemo,
  useRef,
} from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { solarArrayFrame } from '@/lib/lunar-atlas/groundArray'
import { MACHINE_FOOTPRINT_M, plotGroundM } from '@/lib/lunar-atlas/footprints'
import { DISPLAY_FLOOR_M, drawnSizeM } from '@/lib/lunar-atlas/display'
import { HOME_CAM, HOME_TARGET } from '@/lib/lunar-atlas/homeview'
import { M_TO_UNITS } from '@/lib/lunar-atlas/southpole'
import { GLOBE_RADIUS } from '@/lib/lunar-atlas/textures'
import {
  BREACH_LOT_RADIUS_M,
  MASS_DRIVER_ID,
  TRACK_LENGTH_M,
  bentLegs,
  trackBentStations,
  trackDeckY,
} from '@/lib/lunar-atlas/trackplan'
import type { ModelTransform, Project, ProjectType } from '@/lib/lunar-atlas/types'
import type { Vec3 } from '@/lib/lunar-atlas/geo'
import { CREW, MACHINES, MachineModel } from './models'
import { ROCK_VARIANTS, makeRockMaterial, rockGeometry } from './rocks'
import { REGOLITH_MATERIAL_NAME, finishHardwareMaterial } from './surfaceDetail'

// Fallback seat while the height maps decode (ridge heights are within
// ±0.12% of the sphere radius, so the sphere itself is a fine placeholder).
const SURFACE = GLOBE_RADIUS
// Every model (GLB or procedural) is normalized so its largest dimension is
// ~this many local units; dividing a real size by it gives the world scale.
const UNIT_MAX_DIM = 1.7

// TRUE SCALE: each installation renders at its real-world size on the 16 km
// ridge patch. Sizes are the largest dimension in meters — public figures
// where they exist, honest estimates otherwise. Per-project entries override
// the per-type defaults (a Starship is not the same size as a Blue Moon).
const TYPE_SIZE_M: Partial<Record<ProjectType, number>> = {
  habitat: 11,
  lander: 16,
  rover: 4.5,
  power: 22,
  isru_plant: 19,
  construction: 14,
  comms_pnt: 15,
  orbital: 20,
  // Breach to muzzle. A launcher able to reach lunar escape velocity runs for
  // kilometers, so this is still only its near segment — but the segment is now
  // authored at true 1:1 size, and its length lives in one place (trackplan)
  // because the layout tests and the terrain sampling need the same number.
  mass_driver: TRACK_LENGTH_M,
}
const PROJECT_SIZE_M: Record<string, number> = {
  // NASA's PROMISE, Curiosity's body on Curiosity's wheels (JPL's own model, 3.02 m long).
  'nasa-promise': 3.02,
}

// Real-world largest dimension (meters) of the model a project renders —
// also used by the marker layer to size beacon pins to their model.
export function projectSizeM(project: Project): number {
  return MACHINES[project.id]?.sizeM ?? PROJECT_SIZE_M[project.id] ?? TYPE_SIZE_M[project.type] ?? 10
}

// The size a project's model is actually DRAWN at, which is projectSizeM for
// everything but the smallest hardware — see drawnSizeM for why that exception
// exists. Use this for anything measuring the thing on screen (how high to
// float its label, how close to fly the camera) and projectSizeM for anything
// stating a fact about the real machine.
export function displaySizeM(project: Project): number {
  return drawnSizeM(projectSizeM(project))
}

// World scale (scene units per local model unit) for a project's model.
export function projectScale(project: Project): number {
  return (displaySizeM(project) * M_TO_UNITS) / UNIT_MAX_DIM
}

// Radius in meters of the ground a project occupies, for laying out plots that
// must not overlap.
export function footprintRadiusM(project: Project): number {
  // The mass driver is the one asset a DISC cannot describe: 600 m long and 6 m
  // wide, so the disc containing it is 300 m across and would reserve a quarter
  // of the base. Only its BREACH WORKS stand on a lot; the guideway runs out of
  // that lot into open regolith on a heading picked for the ground, and is
  // checked as a corridor instead (see trackplan, and the corridor test in
  // cypress/integration/unit/lunar-atlas-baseplan.cy.ts).
  //
  // This replaced a FOOTPRINT_FRACTION entry that had to be solved jointly with
  // the district's `turn` — 0.32 paired with 45 degrees — because the fraction
  // was standing in for "how much of a 105 m model swings where". Nothing has to
  // be co-solved now: the lot is sized to the hardware that is actually on it,
  // and the track's direction is set by trackplan rather than by whatever angle
  // happened to miss both roads.
  if (project.id === MASS_DRIVER_ID) return BREACH_LOT_RADIUS_M
  return MACHINE_FOOTPRINT_M[project.id] ?? projectSizeM(project) / 2
}

// Radius in meters of the plot a project is given, which for a lander is what it was given
// to land on, whatever its own legs span: a paved pad for the crewed ones, a cleared patch
// for the small.
export function plotRadiusM(project: Project): number {
  return plotGroundM(project) ?? footprintRadiusM(project)
}

// The same footprint, but for the model as DRAWN — the ground the scuffed
// regolith has to cover. Only the disturbance layer wants this: a patch sized
// to a 38 cm rover under a rover drawn at 1.4 m is a halo of clean ground
// around a machine that is supposed to have driven in on it. The packer keeps
// the true radius above, because lots are real ground.
export function displayFootprintRadiusM(project: Project): number {
  return (
    footprintRadiusM(project) * (displaySizeM(project) / projectSizeM(project))
  )
}

// Machines built from the parts kit have their front on +X. This turns it a little toward
// the sun from the line to the home camera, so the visitor sees the front and one side,
// both of them lit.
const MACHINE_FRONT_AZ = Math.PI / 2 - THREE.MathUtils.degToRad(26)

// Which local-frame azimuth of a model is its "presentation" side — the
// direction SurfaceAnchor aims at the home camera. Angles are atan2(x, z),
// so 0 = local +Z and PI/2 = local +X.
//
// The rule is BROADSIDE: aim the camera down each asset's SHORTER horizontal
// axis so the longer one spans the frame. A rover or lander reads as itself
// in profile; head-on or corner-on it's an unreadable lump. Values come from
// each GLB's authored bounding box, so they are properties of the asset
// files, not of the curated dataset.
const MODEL_FRONT_AZ: Record<string, number> = {
  // Turned by its modelTransform so its nose is +X, like every kit machine.
  '/moonbase/models/promise-rover.glb': MACHINE_FRONT_AZ,
}

const MODEL_UP = new THREE.Vector3(0, 1, 0)

// The yaw (about the model's own up axis) that puts `frontAz` on the base's
// common heading. Models hold this heading as the user orbits — ground
// installations shouldn't pivot to track the camera — so the base always
// looks deliberately arranged from the angle it is first seen at.
//
// The bearing is taken from the hub to the home viewpoint, NOT from each site
// to it. Sites spread over 150 m aiming individually at a camera 130 m away
// splay by tens of degrees, and that splay is what made the settlement read as
// unrelated hardware dropped on a plain; on one shared axis it reads as
// surveyed. `turn` is the site's deliberate departure from that axis
// (see BASE_PLAN).
function facingYaw(
  alignedToSurface: THREE.Quaternion,
  frontAz: number,
  turn: number
) {
  const toCam = new THREE.Vector3(...HOME_CAM)
    .sub(new THREE.Vector3(...HOME_TARGET))
    .applyQuaternion(alignedToSurface.clone().invert())
  return Math.atan2(toCam.x, toCam.z) - frontAz + turn
}


// The yaw that points a model's NOSE along a world-space direction, for the
// one case where facingYaw's rule is wrong: a vehicle under way faces where it
// is going, not the viewer.
//
// Every rover here is authored driving down its own +X — bumpers at positive X,
// tailgates at negative — so +X is what has to land on the travel direction. A
// yaw of `a` about the model's up carries +X to (cos a, 0, -sin a), which puts
// it on a local direction (x, ·, z) at a = atan2(-z, x).
function headingYaw(alignedToSurface: THREE.Quaternion, world: Vec3) {
  const along = new THREE.Vector3(...world).applyQuaternion(
    alignedToSurface.clone().invert()
  )
  return Math.atan2(-along.z, along.x)
}

// Self-hosted Draco decoder (copied from three's examples into public/draco/).
// The drei default fetches it from gstatic.com, which the app's CSP blocks.
const DRACO_PATH = '/draco/'

const HULL = '#d7dbe2'
const HULL_DARK = '#9aa0ab'
const METAL = '#6b7280'
const DARK = '#3a3f4a'
const PANEL = '#12325f'
const PANEL_EDGE = '#2a4d86'
// Worked-regolith site surfaces. These are LIT (unlike the natural terrain,
// whose lighting is baked into its albedo) for two reasons: built structure
// should respond to the sun like the hardware standing on it, and an unlit
// material cannot receive shadows — an unlit pad deck would make a lander's
// own shadow disappear the moment it crossed its pad. Colors are therefore
// albedos, not final tones, so they run brighter than the terrain's.
const PAD_SURFACE = '#a6a298' // compacted/graded pad deck
const PAD_WALL = '#b2aea4' // a laid slab, marginally lighter than the raw deck
const PAD_SLAB_ALT = '#a09c92'

// Machines drawn with another competitor's rather than on ground of their own, keyed
// rider -> host. VIPER stands at the foot of the lander that delivers it. Selection reads
// this: opening Water Ice has to keep the host lit, or it would dim one of its own.
export const CARRIED_BY: Record<string, string> = {
  'blue-origin-viper': 'blue-origin-blue-moon-mk1',
}

// A later flight of a vehicle that already has a model, keyed flight -> the
// project that model was built for.
//
// IM-4 is a Nova-C. It is not the Touchdown entry — that one is IM-1, IM-2
// and IM-3 — but it is the same lander, and a second copy on the next pad
// would be a duplicate of a machine the base already shows. Water Ice points
// at the Nova-C on the landing ground. There is no separate mesh.
export const SAME_VEHICLE: Record<string, string> = {
  'im-4-volatiles': 'im-nova-c',
  // Night Shift is run by companies, with machines that already stand in other races. Each
  // has an entry of its own so that backing it there is not also backing it here.
  'astrolab-night': 'astrolab-flip',
  'lunar-outpost-night': 'lunar-outpost-lunar-dawn',
  'firefly-night': 'firefly-blue-ghost',
  'ispace-night': 'ispace-apex',
}

// Rover body reused standalone and parked in the base compound.
function RoverBody({ accent }: { accent: string }) {
  const wheels: [number, number][] = [
    [-0.4, -0.3],
    [0, -0.3],
    [0.4, -0.3],
    [-0.4, 0.3],
    [0, 0.3],
    [0.4, 0.3],
  ]
  return (
    <group>
      {/* chassis */}
      <mesh position={[0, 0.3, 0]}>
        <boxGeometry args={[1.0, 0.26, 0.66]} />
        <meshStandardMaterial color={HULL} roughness={0.7} metalness={0.2} />
      </mesh>
      {/* crew/instrument deck */}
      <mesh position={[-0.1, 0.5, 0]}>
        <boxGeometry args={[0.5, 0.18, 0.5]} />
        <meshStandardMaterial color={HULL_DARK} roughness={0.7} />
      </mesh>
      {/* solar/roof panel */}
      <mesh position={[0.28, 0.46, 0]}>
        <boxGeometry args={[0.5, 0.02, 0.55]} />
        <meshStandardMaterial color={PANEL} metalness={0.3} roughness={0.35} />
      </mesh>
      {/* mast + sensor head */}
      <mesh position={[-0.32, 0.66, 0]}>
        <cylinderGeometry args={[0.02, 0.02, 0.34, 6]} />
        <meshStandardMaterial color={METAL} />
      </mesh>
      <mesh position={[-0.32, 0.86, 0.02]}>
        <boxGeometry args={[0.1, 0.08, 0.14]} />
        <meshStandardMaterial color={DARK} />
      </mesh>
      <mesh position={[-0.32, 0.86, 0.1]}>
        <sphereGeometry args={[0.03, 8, 8]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.4} toneMapped={false} />
      </mesh>
      {/* rocker-bogie wheels */}
      {wheels.map(([x, z], i) => (
        <group key={i}>
          <mesh position={[x, 0.14, z]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.15, 0.15, 0.1, 14]} />
            <meshStandardMaterial color="#20242c" roughness={0.9} />
          </mesh>
          <mesh position={[x, 0.28, z]}>
            <boxGeometry args={[0.03, 0.16, 0.03]} />
            <meshStandardMaterial color={METAL} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

// A truss member between two points, in the parent group's units. Lattice
// structure is what makes heavy equipment read as equipment rather than as a
// box on legs. Shared by the ISRU pipe runs, the reactor's stand and the
// printer gantry.
function Strut({
  from,
  to,
  r = 0.07,
  color = METAL,
  glow = 0,
  seg = 6,
}: {
  from: [number, number, number]
  to: [number, number, number]
  r?: number
  color?: string
  // Emissive strength, for runs carrying concentrated heat. 0 = inert metal.
  glow?: number
  // Six sides is plenty for a thin member, but reads as a hexagonal prism once
  // the radius grows to walk-through size.
  seg?: number
}) {
  const { position, quaternion, length } = useMemo(() => {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(...to)
    const axis = b.clone().sub(a)
    const length = axis.length() || 1e-6
    return {
      position: a.clone().add(b).multiplyScalar(0.5),
      quaternion: new THREE.Quaternion().setFromUnitVectors(
        MODEL_UP,
        axis.divideScalar(length)
      ),
      length,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from[0], from[1], from[2], to[0], to[1], to[2]])
  return (
    <mesh position={position} quaternion={quaternion}>
      <cylinderGeometry args={[r, r, length, seg]} />
      <meshStandardMaterial
        color={color}
        metalness={0.5}
        roughness={0.55}
        emissive={color}
        emissiveIntensity={glow}
      />
    </mesh>
  )
}

// ---------------------------------------------------------------------------
// Suited astronaut — shared across every site
// ---------------------------------------------------------------------------
//
// This used to be a GLB (astronaut.glb): a single rigid mesh, no skeleton, no
// skin, frozen in whatever reference pose it was exported in — arms and legs
// out to the sides, which is exactly what a Vitruvian Man silhouette is. There
// is no way to re-pose a mesh with no joints, so it was replaced outright with
// a procedural rig built the same way every other piece of moving hardware on
// this map is (the LTV's rocker-bogie wheels, the print gantry's slewing
// boom): hinge groups a real skeleton would use — two hips, two knees, two
// shoulders — driven by `useFrame` rather than a baked clip, because nothing
// here has an animation track to bake from in the first place.
//
// Authored at a fixed 1.85 m standing height regardless of context, exactly
// like `GLBModel`'s `fitHeight`: `AstronautRig` and `PatrollingAstronaut` both
// take a `fitHeight` prop and rescale internally, so a call site inside a
// true-meters model (`ILRSBase`) and one inside a normalized generic-model
// scale (`AstronautCompanion`) both just pass the height they want in THEIR
// own local units, the same as the old `GLBModel` calls did.

const ASTRO_SUIT = HULL
const ASTRO_SUIT_DARK = HULL_DARK
const ASTRO_VISOR = '#9c8250' // gold-coated glass, the real reason EVA visors read gold on camera
const ASTRO_JOINT = METAL

const ASTRO_HIP_Y = 0.92
const ASTRO_SHOULDER_Y = 1.42
const ASTRO_HIP_X = 0.13
const ASTRO_SHOULDER_X = 0.22
const ASTRO_LEG_UP = 0.46
const ASTRO_LEG_LO = 0.44
const ASTRO_ARM_UP = 0.27
const ASTRO_ARM_LO = 0.25
// A suit's joints do not fully straighten under pressure, so even standing
// still the arms hang bent slightly forward rather than dead vertical — one
// more thing that reads as a person rather than a mannequin.
const ASTRO_ARM_BASE = 0.14

const ASTRO_STRIDE_OMEGA = 6.2 // rad/s — a brisk walking cadence
const ASTRO_LEG_SWING = 0.5
const ASTRO_ARM_SWING = 0.4
const ASTRO_KNEE_BEND = 0.9
const ASTRO_BOB = 0.03

// Cheap deterministic pseudo-random from an integer, so instances started
// from a plain `seed` prop (0, 1, 2…) desynchronize their gait and wander
// path instead of every astronaut on the base walking in lockstep.
function hash1(n: number): number {
  const s = Math.sin(n * 127.1) * 43758.5453
  return s - Math.floor(s)
}

// A bounded, never-repeating-soon wander: two circles of different periods
// summed (an epicycle), which is the cheapest path that looks like an idle
// patrol rather than a lap or a random-walk jitter. Returns a UNIT-scale
// offset (roughly ±1) plus the direction of travel, so callers just multiply
// by their own patrol radius.
function astroWander(
  t: number,
  seed: number
): { x: number; z: number; heading: number } {
  const w1 = 0.1 + hash1(seed * 3 + 1) * 0.035
  const w2 = 0.24 + hash1(seed * 3 + 2) * 0.05
  const p1 = hash1(seed * 3 + 3) * Math.PI * 2
  const p2 = hash1(seed * 3 + 4) * Math.PI * 2
  const a1 = 0.62
  const a2 = 0.38
  const x = a1 * Math.cos(t * w1 + p1) + a2 * Math.cos(t * w2 + p2)
  const z = a1 * Math.sin(t * w1 + p1) + a2 * Math.sin(t * w2 + p2)
  // The velocity, not the position, is what a walker's heading actually is.
  const dx = -a1 * w1 * Math.sin(t * w1 + p1) - a2 * w2 * Math.sin(t * w2 + p2)
  const dz = a1 * w1 * Math.cos(t * w1 + p1) + a2 * w2 * Math.cos(t * w2 + p2)
  return { x, z, heading: Math.atan2(dx, dz) }
}

// The rig: two hinged legs (hip + knee) and two hinged arms (shoulder only —
// suit elbows barely bend), a torso that bobs once per stride, and a helmet
// with a gold visor. Standing pose keeps the limbs hanging under the body
// rather than out to the sides, which is the actual fix for the old model's
// Vitruvian-Man read; the walk cycle is what sells it as a person instead of
// a statue.
function AstronautRig({
  accent,
  fitHeight = 1.85,
  seed = 0,
}: {
  accent: string
  fitHeight?: number
  seed?: number
}) {
  const lHip = useRef<THREE.Group>(null)
  const rHip = useRef<THREE.Group>(null)
  const lKnee = useRef<THREE.Group>(null)
  const rKnee = useRef<THREE.Group>(null)
  const lShoulder = useRef<THREE.Group>(null)
  const rShoulder = useRef<THREE.Group>(null)
  const torso = useRef<THREE.Group>(null)
  const phase = useMemo(() => hash1(seed * 7 + 11) * Math.PI * 2, [seed])

  useFrame((state) => {
    const t = state.clock.elapsedTime * ASTRO_STRIDE_OMEGA + phase
    const swing = Math.sin(t) * ASTRO_LEG_SWING
    const armSwing = Math.sin(t) * ASTRO_ARM_SWING
    if (lHip.current) lHip.current.rotation.x = swing
    if (rHip.current) rHip.current.rotation.x = -swing
    // Each knee only bends on its own leg's forward swing — a trailing leg
    // stays straight, a leading one bends — rather than both hinging in
    // lockstep, which is what made an early pass read as goose-stepping.
    if (lKnee.current) lKnee.current.rotation.x = ASTRO_KNEE_BEND * Math.max(0, -swing)
    if (rKnee.current) rKnee.current.rotation.x = ASTRO_KNEE_BEND * Math.max(0, swing)
    // Contralateral: the arm opposite a forward leg swings forward with it.
    if (lShoulder.current) lShoulder.current.rotation.x = ASTRO_ARM_BASE - armSwing
    if (rShoulder.current) rShoulder.current.rotation.x = ASTRO_ARM_BASE + armSwing
    if (torso.current) {
      // Two bobs per stride (one per footfall), plus a small idle sway.
      torso.current.position.y = ASTRO_HIP_Y + Math.abs(Math.sin(t)) * ASTRO_BOB
      torso.current.rotation.z = Math.sin(t) * 0.025
    }
  })

  const torsoH = ASTRO_SHOULDER_Y - ASTRO_HIP_Y

  return (
    <group scale={fitHeight / 1.85}>
      {[1, -1].map((side) => (
        <group
          key={`leg${side}`}
          ref={side === 1 ? lHip : rHip}
          position={[side * ASTRO_HIP_X, ASTRO_HIP_Y, 0]}
        >
          <mesh>
            <sphereGeometry args={[0.09, 8, 8]} />
            <meshStandardMaterial color={ASTRO_JOINT} metalness={0.4} roughness={0.5} />
          </mesh>
          <mesh position={[0, -ASTRO_LEG_UP / 2, 0]}>
            <cylinderGeometry args={[0.075, 0.095, ASTRO_LEG_UP, 10]} />
            <meshStandardMaterial color={ASTRO_SUIT} roughness={0.75} />
          </mesh>
          <group ref={side === 1 ? lKnee : rKnee} position={[0, -ASTRO_LEG_UP, 0]}>
            <mesh>
              <sphereGeometry args={[0.075, 8, 8]} />
              <meshStandardMaterial color={ASTRO_JOINT} metalness={0.4} roughness={0.5} />
            </mesh>
            <mesh position={[0, -ASTRO_LEG_LO / 2, 0]}>
              <cylinderGeometry args={[0.065, 0.08, ASTRO_LEG_LO, 10]} />
              <meshStandardMaterial color={ASTRO_SUIT} roughness={0.75} />
            </mesh>
            <mesh position={[0, -ASTRO_LEG_LO - 0.05, 0.03]}>
              <boxGeometry args={[0.11, 0.1, 0.2]} />
              <meshStandardMaterial color={ASTRO_SUIT_DARK} roughness={0.85} />
            </mesh>
          </group>
        </group>
      ))}

      {[1, -1].map((side) => (
        <group
          key={`arm${side}`}
          ref={side === 1 ? lShoulder : rShoulder}
          position={[side * ASTRO_SHOULDER_X, ASTRO_SHOULDER_Y, 0]}
        >
          <mesh>
            <sphereGeometry args={[0.075, 8, 8]} />
            <meshStandardMaterial color={ASTRO_JOINT} metalness={0.4} roughness={0.5} />
          </mesh>
          <mesh position={[0, -ASTRO_ARM_UP / 2, 0]}>
            <cylinderGeometry args={[0.06, 0.075, ASTRO_ARM_UP, 8]} />
            <meshStandardMaterial color={ASTRO_SUIT} roughness={0.75} />
          </mesh>
          <mesh position={[0, -ASTRO_ARM_UP - ASTRO_ARM_LO / 2, 0]}>
            <cylinderGeometry args={[0.05, 0.06, ASTRO_ARM_LO, 8]} />
            <meshStandardMaterial color={ASTRO_SUIT} roughness={0.75} />
          </mesh>
          <mesh position={[0, -ASTRO_ARM_UP - ASTRO_ARM_LO - 0.04, 0]}>
            <sphereGeometry args={[0.065, 8, 8]} />
            <meshStandardMaterial color={ASTRO_SUIT_DARK} roughness={0.8} />
          </mesh>
        </group>
      ))}

      <group ref={torso} position={[0, ASTRO_HIP_Y, 0]}>
        <mesh position={[0, torsoH / 2, 0]}>
          <cylinderGeometry args={[0.17, 0.2, torsoH, 12]} />
          <meshStandardMaterial color={ASTRO_SUIT} roughness={0.7} />
        </mesh>
        {/* PLSS backpack, worn on the back rather than floating free of it */}
        <mesh position={[0, torsoH * 0.6, -0.19]}>
          <boxGeometry args={[0.34, 0.4, 0.18]} />
          <meshStandardMaterial color={ASTRO_JOINT} metalness={0.3} roughness={0.6} />
        </mesh>
        {/* Chest status light — the house's small operator-colored accent */}
        <mesh position={[0.1, torsoH * 0.75, 0.17]}>
          <sphereGeometry args={[0.025, 6, 6]} />
          <meshStandardMaterial
            color={accent}
            emissive={accent}
            emissiveIntensity={2.2}
            toneMapped={false}
          />
        </mesh>
        <group position={[0, torsoH + 0.11, 0]}>
          <mesh>
            <sphereGeometry args={[0.185, 16, 12]} />
            <meshStandardMaterial color={ASTRO_SUIT} roughness={0.55} metalness={0.1} />
          </mesh>
          <mesh position={[0, -0.02, 0.1]}>
            <sphereGeometry
              args={[0.15, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2.1]}
            />
            <meshStandardMaterial color={ASTRO_VISOR} metalness={0.6} roughness={0.25} />
          </mesh>
        </group>
      </group>
    </group>
  )
}

// A suited figure that wanders a bounded patrol around `center` instead of
// standing frozen for a screenshot. `center` and `radius` are in whatever
// local units the call site already uses — the same convention `fitHeight`
// followed as a `GLBModel` prop — so dropping this in place of the old
// `<GLBModel url={ASTRONAUT_URI}>` calls needed no unit conversion.
function PatrollingAstronaut({
  center = [0, 0],
  radius = 2.5,
  seed = 0,
  accent,
  fitHeight = 1.85,
}: {
  center?: [number, number]
  radius?: number
  seed?: number
  accent: string
  fitHeight?: number
}) {
  const group = useRef<THREE.Group>(null)
  useFrame((state) => {
    if (!group.current) return
    const w = astroWander(state.clock.elapsedTime, seed)
    group.current.position.set(center[0] + w.x * radius, 0, center[1] + w.z * radius)
    group.current.rotation.y = w.heading
  })
  return (
    <group ref={group}>
      <AstronautRig accent={accent} fitHeight={fitHeight} seed={seed} />
    </group>
  )
}

// ---------------------------------------------------------------------------
// Site clutter — small props shared across every installation
// ---------------------------------------------------------------------------
//
// Every generic-type model above is built from ONE story: the reactor, the
// dish, the dome. A real site also has the stuff that piles up around a
// story — the resupply that hasn't been unpacked yet, the cable spooled off
// a reel because a run needed lengthening, the spoil a dig leaves behind.
// None of it is a competitor's hardware, so none of it belongs in any
// per-project model; it belongs here, as a handful of small shared props
// hand-placed into the generic models the same deliberate way the ISRU
// plant's own staged feedstock or the print site's paver stacks already are.
//
// Every prop below is authored directly in real meters, exactly like `Strut`
// and `LandingPad` — there is no `fitHeight`-style rescale prop, because
// every call site that uses these (IsruPlant, Power, Habitat, CommsPnt,
// ConstructionSite, CrewedBase, ILRSBase) already authors its OWN local
// geometry in real meters before its outer `scale={..._M}` wrapper
// normalizes the whole assembly, so a 1.3 m pallet is written as 1.3 no
// matter which model it is dropped into.

const MLI_GOLD = '#b8934a' // multi-layer insulation blanket — the standard soft-cargo wrap
const MLI_GOLD_DK = '#8a6c34' // shadow in a crinkle fold
const STRAP_DARK = '#1c1c1c'
const CRATE_WHITE = '#dcded4' // hard-case composite, not painted bare metal
const REEL_CABLE = '#2b2f36'
const TAILINGS_COLOR = '#8f8a7d' // loose worked regolith — lighter/rawer than the compacted PAD_SURFACE beside it

// A single MLI-wrapped soft cargo module or a hard case, strapped to a
// pallet — the two things an actual resupply flight carries. `hard` swaps
// the crate variant; `seed` only nudges yaw so a few of these in one shot
// don't read as one mesh copy-pasted three times.
function CargoPallet({ hard = false, seed = 0 }: { hard?: boolean; seed?: number }) {
  const yaw = hash1(seed * 11 + 3) * Math.PI * 2
  const crateH = hard ? 0.82 : 0.78
  const baseTop = 0.1
  return (
    <group rotation={[0, yaw, 0]}>
      {/* Pallet base, standing proud of the ground rather than seated exactly
          at grade — see the "nothing floats" rule, which cuts both ways: a
          footing sunk IN is invisible, one resolved exactly at y=0 reads as
          hovering the instant the ground isn't perfectly flat under it. */}
      <mesh position={[0, baseTop / 2, 0]}>
        <boxGeometry args={[1.3, baseTop, 1.05]} />
        <meshStandardMaterial color={METAL} roughness={0.7} metalness={0.4} />
      </mesh>
      <mesh position={[0, baseTop + crateH / 2, 0]}>
        <boxGeometry args={[1.15, crateH, 0.95]} />
        <meshStandardMaterial
          color={hard ? CRATE_WHITE : MLI_GOLD}
          roughness={hard ? 0.6 : 0.55}
          metalness={hard ? 0.1 : 0.25}
        />
      </mesh>
      {/* Crinkled MLI reads as folds of slightly darker gold banding, not a
          flat gold box — that single cue is what sells "blanket" over
          "painted crate". */}
      {!hard &&
        [-0.24, -0.04, 0.16, 0.32].map((dy) => (
          <mesh key={dy} position={[0, baseTop + crateH / 2 + dy, 0.476]}>
            <boxGeometry args={[1.13, 0.035, 0.01]} />
            <meshStandardMaterial color={MLI_GOLD_DK} roughness={0.6} metalness={0.2} />
          </mesh>
        ))}
      {/* Cargo straps over the top, standing proud of the crate face. */}
      {[-0.28, 0.28].map((dz) => (
        <mesh key={dz} position={[0, baseTop + crateH + 0.012, dz]}>
          <boxGeometry args={[1.18, 0.022, 0.09]} />
          <meshStandardMaterial color={STRAP_DARK} roughness={0.9} />
        </mesh>
      ))}
    </group>
  )
}

// A cable reel standing on edge like a wheel — the axle horizontal, the
// wound cable and both flanges sharing one rotation so nothing has to be
// re-derived per mesh. Sunk a hair into the ground at the tire-contact rule
// every wheeled thing on this map already follows (see the LTV's rockers).
export function CableReel() {
  const R = 0.42
  const W = 0.34
  const rot: [number, number, number] = [0, 0, Math.PI / 2]
  return (
    <group position={[0, R * 0.97, 0]}>
      {[-W / 2, W / 2].map((x) => (
        <mesh key={x} position={[x, 0, 0]} rotation={rot}>
          <cylinderGeometry args={[R, R, 0.045, 24]} />
          <meshStandardMaterial color={HULL_DARK} roughness={0.8} metalness={0.15} />
        </mesh>
      ))}
      <mesh rotation={rot}>
        <cylinderGeometry args={[R * 0.8, R * 0.8, W * 0.93, 24]} />
        <meshStandardMaterial color={REEL_CABLE} roughness={0.92} />
      </mesh>
      <mesh rotation={rot}>
        <cylinderGeometry args={[R * 0.12, R * 0.12, W * 1.08, 10]} />
        <meshStandardMaterial color={METAL} metalness={0.5} roughness={0.4} />
      </mesh>
    </group>
  )
}

// Loose regolith spoil, built as several overlapping, non-uniformly-scaled
// blobs off one shared geometry rather than one clean dome: real tailings
// are a jumble of separate dumped loads, and a single graded mound reads as
// a hill, not a spoil pile. Sunk into the ground on purpose — the "footing
// below grade" rule applies to a heap exactly like it does to a footpad.
const TAILINGS_LUMP_GEO = new THREE.IcosahedronGeometry(1, 1)

function TailingsPile({ size = 1.6, seed = 0 }: { size?: number; seed?: number }) {
  const lumps = useMemo(() => {
    return Array.from({ length: 3 }, (_, i) => {
      const k = seed * 7 + i * 5
      const a = hash1(k + 1) * Math.PI * 2
      const r = size * (0.14 + hash1(k + 2) * 0.12)
      const s = size * (0.3 + hash1(k + 3) * 0.16)
      const h = s * (0.5 + hash1(k + 4) * 0.22)
      return { x: Math.cos(a) * r, z: Math.sin(a) * r, s, h, yaw: hash1(k + 5) * Math.PI * 2 }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, seed])
  return (
    <group>
      {lumps.map((l, i) => (
        <mesh
          key={i}
          geometry={TAILINGS_LUMP_GEO}
          position={[l.x, l.h * 0.3, l.z]}
          rotation={[0, l.yaw, 0]}
          scale={[l.s, l.h, l.s]}
        >
          <meshStandardMaterial color={TAILINGS_COLOR} roughness={1} />
        </mesh>
      ))}
    </group>
  )
}

// ---------------------------------------------------------------------------
// Logistics prop library — reusable, "operational" small clutter
// ---------------------------------------------------------------------------
//
// Everything above this line (CargoPallet, CableReel, TailingsPile,
// UtilityCart, ScorchMark) is one-off clutter, each authored once for the
// spot it was needed. This is a small standardized FAMILY instead: every
// kilogram that reaches the Moon is manifested cargo, so nothing here is a
// bare box — every prop is either a recognizable logistics unit (a crate
// family with corner handles and a placard, not one cube reused), something
// staged for a specific job (spare parts racked beside a wheel, bricks
// palletized for a pour), or something already doing work (a battery rack
// mid-charge, a junction box with its runs actually terminating in it).
//
// Reused, not redesigned, the same way the earlier clutter pass's props are:
// each takes a small `seed` for deterministic yaw/variant/color variation so
// three of the same call don't read as one mesh copy-pasted, and every
// dimension is real meters like everything else in this file.

const CRATE_GRAY = '#9a9d97' // second hard-case tone — a run of crates in one color reads as one mesh reused
const STENCIL_DARK = '#2b2c2c'
const HAZARD = '#d99a2b'
const BRICK_COLOR = '#9c9184' // sintered/pressed regolith paver — warmer, more uniform than loose TAILINGS_COLOR spoil

type CrateVariant = 'small' | 'medium' | 'large' | 'case'

const CRATE_DIMS: Record<CrateVariant, [number, number, number]> = {
  small: [0.5, 0.42, 0.42],
  medium: [0.85, 0.62, 0.62],
  large: [1.25, 0.88, 0.85],
  // A long, low case rather than a cube — antenna sections, drill strings,
  // and instrument packages all ship in this proportion, not a box.
  case: [1.55, 0.32, 0.38],
}
const CRATE_VARIANTS: CrateVariant[] = ['small', 'medium', 'large', 'case']

// One standardized hard-sided cargo crate, in one of four size/proportion
// families rather than one cube resized — "use three or four crate sizes
// rather than one repeated cube" is the whole brief this answers. Corner
// reinforcement blocks double as the handles a suited crew would actually
// grab, and the stenciled placard plus hazard-corner stripe are what read as
// "manifested cargo" instead of a rendering primitive.
export function CargoCrate({
  variant = 'medium',
  seed = 0,
}: {
  variant?: CrateVariant
  seed?: number
}) {
  const [w, h, d] = CRATE_DIMS[variant]
  const body = hash1(seed * 13 + 1) > 0.5 ? CRATE_GRAY : CRATE_WHITE
  const yaw = hash1(seed * 13 + 2) * Math.PI * 2
  const corner = Math.min(w, d) * 0.09
  const corners: [number, number][] = [
    [-w / 2 + corner / 2, -d / 2 + corner / 2],
    [w / 2 - corner / 2, -d / 2 + corner / 2],
    [-w / 2 + corner / 2, d / 2 - corner / 2],
    [w / 2 - corner / 2, d / 2 - corner / 2],
  ]
  return (
    <group position={[0, h / 2, 0]} rotation={[0, yaw, 0]}>
      <mesh>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial color={body} roughness={0.55} metalness={0.15} />
      </mesh>
      {corners.map(([cx, cz], i) => (
        <mesh key={i} position={[cx, 0, cz]}>
          <boxGeometry args={[corner, h * 1.02, corner]} />
          <meshStandardMaterial color={METAL} roughness={0.5} metalness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, h * 0.12, d / 2 + 0.002]}>
        <planeGeometry args={[w * 0.4, h * 0.22]} />
        <meshStandardMaterial color={STENCIL_DARK} roughness={0.8} />
      </mesh>
      <mesh position={[-w / 2 + corner * 1.4, h / 2 - 0.03, d / 2 + 0.001]}>
        <planeGeometry args={[corner * 1.6, 0.05]} />
        <meshStandardMaterial color={HAZARD} roughness={0.7} />
      </mesh>
    </group>
  )
}

// A small staged cluster of crates — the shape an actual pallet-load takes
// once broken down for storage, not a grid — cycling all four size families
// so a run of these across a site never reads as one box repeated.
export function CrateCluster({
  count = 4,
  seed = 0,
  spread = 1.4,
}: {
  count?: number
  seed?: number
  spread?: number
}) {
  const crates = useMemo(() => {
    return Array.from({ length: count }, (_, i) => {
      const k = seed * 31 + i * 7
      const variant = CRATE_VARIANTS[Math.floor(seed + i) % CRATE_VARIANTS.length]
      const a = hash1(k + 1) * Math.PI * 2
      const r = spread * (0.15 + hash1(k + 2) * 0.75)
      return { variant, x: Math.cos(a) * r, z: Math.sin(a) * r, seed: k }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    })
  }, [count, seed, spread])
  return (
    <group>
      {crates.map((c, i) => (
        <group key={i} position={[c.x, 0, c.z]}>
          <CargoCrate variant={c.variant} seed={c.seed} />
        </group>
      ))}
    </group>
  )
}

// A spare wheel racked on edge beside a low parts pallet — cut pipe stock, a
// flange, and a coiled hose — the inventory an actually-functioning depot
// keeps beside its bays, rather than one bare wheel dropped on the regolith.
export function SparePartsPallet({ seed = 0 }: { seed?: number }) {
  const wheelR = 0.42
  const wheelW = 0.22
  const yaw = hash1(seed * 17 + 1) * Math.PI * 2
  return (
    <group rotation={[0, yaw, 0]}>
      <mesh position={[0, 0.05, 0]}>
        <boxGeometry args={[1.3, 0.1, 0.9]} />
        <meshStandardMaterial color={METAL} roughness={0.7} metalness={0.4} />
      </mesh>
      {/* Spare wheel, racked upright and leaned a couple degrees against a
          stop rather than lying flat — the way a wheel actually stands when
          racked rather than staged for fitting. */}
      <group position={[-0.35, 0.1 + wheelR * 0.97, 0.15]} rotation={[0, 0, 0.12]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[wheelR, wheelR, wheelW, 20]} />
          <meshStandardMaterial color="#20242c" roughness={0.9} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[wheelR * 0.34, wheelR * 0.34, wheelW * 1.05, 12]} />
          <meshStandardMaterial color={METAL} metalness={0.6} roughness={0.4} />
        </mesh>
        {Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * Math.PI * 2
          return (
            <mesh
              key={i}
              position={[Math.cos(a) * wheelR * 0.67, 0, Math.sin(a) * wheelR * 0.67]}
              rotation={[Math.PI / 2, 0, 0]}
            >
              <cylinderGeometry args={[0.025, 0.025, wheelW * 1.02, 6]} />
              <meshStandardMaterial color={DARK} roughness={0.7} />
            </mesh>
          )
        })}
      </group>
      {/* Cut pipe stock: short lengths staged for a run, not one long unused
          pipe. */}
      {[0, 1, 2].map((i) => (
        <mesh key={i} position={[0.28 + i * 0.09, 0.16, -0.25]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.05, 0.05, 0.55, 10]} />
          <meshStandardMaterial color={METAL} metalness={0.55} roughness={0.4} />
        </mesh>
      ))}
      <mesh position={[0.42, 0.13, 0.28]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.09, 0.025, 8, 16]} />
        <meshStandardMaterial color={METAL} metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[0.05, 0.15, 0.3]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.16, 0.04, 10, 20]} />
        <meshStandardMaterial color={REEL_CABLE} roughness={0.85} />
      </mesh>
    </group>
  )
}

// A pallet stacked with regolith-brick or landing-pad-tile stock — staged
// paver units, not raw excavation spoil (see `TailingsPile` for that).
export function BrickPallet({ seed = 0 }: { seed?: number }) {
  const brickW = 0.42
  const brickH = 0.09
  const brickD = 0.28
  const rows = 5
  const perRow = 3
  const yaw = hash1(seed * 29 + 1) * Math.PI * 2
  return (
    <group rotation={[0, yaw, 0]}>
      <mesh position={[0, 0.05, 0]}>
        <boxGeometry args={[brickW * perRow + 0.1, 0.1, brickD + 0.16]} />
        <meshStandardMaterial color={METAL} roughness={0.7} metalness={0.4} />
      </mesh>
      {Array.from({ length: rows }, (_, r) =>
        Array.from({ length: perRow }, (_, c) => {
          const x = (c - (perRow - 1) / 2) * (brickW + 0.01)
          const y = 0.1 + r * brickH + brickH / 2
          return (
            <mesh key={`${r}:${c}`} position={[x, y, 0]}>
              <boxGeometry args={[brickW * 0.96, brickH * 0.92, brickD]} />
              <meshStandardMaterial color={BRICK_COLOR} roughness={0.95} />
            </mesh>
          )
        })
      )}
      {[-0.14, 0.14].map((dx) => (
        <mesh key={dx} position={[dx, 0.1 + rows * brickH + 0.01, 0]}>
          <boxGeometry args={[0.03, 0.02, brickD + 0.1]} />
          <meshStandardMaterial color={STRAP_DARK} roughness={0.9} />
        </mesh>
      ))}
    </group>
  )
}

// ---------------------------------------------------------------------------
// Base-wide filler — native rock for the open ground between districts
// ---------------------------------------------------------------------------
//
// Everything above this point is manifested cargo or built infrastructure:
// every prop reads as something that arrived on a lander or got assembled on
// site. The open regolith BETWEEN districts is neither — it's unclaimed
// native ground, and on an airless, ungraded body that ground is not
// perfectly bare. It's strewn with impact ejecta at every scale. `Boulder`/
// `boulderClusterLayout` are the one family in this file drawn from that instead
// of from the colony's own manifest, placed by `InterDistrictFiller` in
// MarkerLayer.tsx well clear of every district's ground (see
// `withinDistrictGround` in baseplan.ts) so native rock never reads as
// clutter dropped in somebody's lot.

// A single weathered boulder, `size` meters across. The shape, the burial and the
// material all come from rocks.ts, which is where the argument for each lives:
// a fractured, sandblasted fragment, modelled part-buried so it sits IN the
// regolith rather than on it, and lit by the same law as the ground.
export function Boulder({
  size = 1,
  seed = 0,
}: {
  size?: number
  seed?: number
}) {
  const material = useMemo(makeRockMaterial, [])
  useEffect(() => () => material.dispose(), [material])
  const variant = Math.floor(hash1(seed * 41 + 1) * ROCK_VARIANTS)
  const yaw = hash1(seed * 41 + 4) * Math.PI * 2
  const tilt = (hash1(seed * 41 + 5) - 0.5) * 0.4
  const stretch = 0.8 + hash1(seed * 41 + 2) * 0.45
  // `size` was the old shape's half-height; these are about twice that across.
  const across = size * 1.7
  return (
    <mesh
      geometry={rockGeometry(variant, 3)}
      material={material}
      rotation={[tilt, yaw, tilt * 0.6]}
      scale={[across, across * stretch, across]}
    />
  )
}

// ---------------------------------------------------------------------------
// Excavator — ambient construction hardware, not a competitor's model
// ---------------------------------------------------------------------------
//
// Scattered by `InterDistrictFiller` in MarkerLayer.tsx the same way boulders
// and roadside cargo are: base-wide scenery that reads as the settlement's
// own grading/earthmoving fleet at work along the roads, unaffiliated with
// any org's race entry (compare `RoverBody` for the same "generic, no
// accent" treatment). Built to the same standard as an actual competitor
// model like `CruiserRover` — layered panel lines, glazing with real
// envMapIntensity, hydraulic rams alongside every boom member rather than a
// single bare cylinder — rather than the flat-primitive treatment that
// works for a crate or a boulder but reads as a placeholder on something
// this size and this close to the road.

const EXC_HULL = '#e3e6ea' // main bodywork, a shade brighter than the shared HULL
const EXC_SHADE = '#8f95a0' // wheel-arch / skirt shading, matches CRU_SHADE's role
const EXC_TRIM = '#33383f' // frame rails, pins, roof trim
const EXC_GLASS = '#173042' // canopy glazing base tone, lit through envMapIntensity
const EXC_GLASS_BRACE = '#8be8ff' // interior brace glowing through the glass
const EXC_BEACON = '#ffb454' // rotating hazard beacon, work-light amber
const EXC_TRACK_DARK = '#1b1d22'

const EXC_TRACK_LEN = 2.6
const EXC_TRACK_W = 0.58
const EXC_TRACK_H = 0.52
const EXC_TRACK_GAUGE = 2.05 // center-to-center distance between the two tracks
const EXC_ROLLER_R = EXC_TRACK_H / 2
const EXC_TURRET_R = 1.02
const EXC_TURRET_H = 0.22
const EXC_BODY_D = 1.9
const EXC_BODY_W = 1.7
const EXC_BODY_H = 0.98
const EXC_DECK_Y = EXC_TRACK_H + EXC_TURRET_H
const EXC_BODY_Y = EXC_DECK_Y + EXC_BODY_H / 2

// One track unit: a frame rail over a row of road rollers, a drive sprocket
// and idler at the ends, and a lugged belt — the same "layer several
// primitives instead of one box" treatment `CruiserRover`'s wheel arches use,
// just applied to a tracked undercarriage instead of a wheeled one.
function ExcavatorTrack({ side }: { side: 1 | -1 }) {
  const z = (side * EXC_TRACK_GAUGE) / 2
  const rollerCount = 5
  const rollerSpan = EXC_TRACK_LEN - EXC_TRACK_H - 0.3
  return (
    <group position={[0, EXC_TRACK_H / 2, z]}>
      {/* belt */}
      <mesh>
        <boxGeometry args={[EXC_TRACK_LEN, EXC_TRACK_H, EXC_TRACK_W]} />
        <meshStandardMaterial color={EXC_TRACK_DARK} roughness={0.9} />
      </mesh>
      {/* drive sprocket + idler at each end, with a hub cap so they read as
          driven wheels rather than the belt's own rounded corners */}
      {[-1, 1].map((end) => (
        <group key={end} position={[end * (EXC_TRACK_LEN / 2 - EXC_TRACK_H / 2), 0, 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[EXC_TRACK_H / 2, EXC_TRACK_H / 2, EXC_TRACK_W + 0.04, 16]} />
            <meshStandardMaterial color={EXC_TRIM} metalness={0.55} roughness={0.45} />
          </mesh>
          <mesh position={[0, 0, side * (EXC_TRACK_W / 2 + 0.02)]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[EXC_TRACK_H / 2 - 0.05, EXC_TRACK_H / 2 - 0.05, 0.05, 16]} />
            <meshStandardMaterial color={METAL} metalness={0.65} roughness={0.35} />
          </mesh>
          <mesh position={[0, 0, side * (EXC_TRACK_W / 2 + 0.05)]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.09, 0.09, 0.04, 10]} />
            <meshStandardMaterial color={DARK} metalness={0.5} roughness={0.4} />
          </mesh>
        </group>
      ))}
      {/* road rollers along the top run, under a frame rail */}
      {Array.from({ length: rollerCount }, (_, i) => {
        const x = -rollerSpan / 2 + (i * rollerSpan) / (rollerCount - 1)
        return (
          <mesh key={i} position={[x, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[EXC_ROLLER_R - 0.03, EXC_ROLLER_R - 0.03, EXC_TRACK_W - 0.06, 14]} />
            <meshStandardMaterial color={EXC_TRIM} metalness={0.5} roughness={0.5} />
          </mesh>
        )
      })}
      <mesh position={[0, EXC_TRACK_H / 2 + 0.02, 0]}>
        <boxGeometry args={[EXC_TRACK_LEN - EXC_TRACK_H * 0.6, 0.09, EXC_TRACK_W + 0.06]} />
        <meshStandardMaterial color={EXC_TRIM} metalness={0.4} roughness={0.55} />
      </mesh>
      {/* lugged belt */}
      {Array.from({ length: 16 }, (_, i) => {
        const x = -EXC_TRACK_LEN / 2 + 0.15 + i * ((EXC_TRACK_LEN - 0.3) / 15)
        return (
          <mesh key={i} position={[x, -EXC_TRACK_H / 2 + 0.01, 0]}>
            <boxGeometry args={[0.07, 0.05, EXC_TRACK_W + 0.06]} />
            <meshStandardMaterial color="#0d0e11" roughness={0.95} />
          </mesh>
        )
      })}
    </group>
  )
}

// Turntable ring connecting the tracked undercarriage to the upper works —
// the joint that, on a real excavator, is what actually lets the house swing
// independent of the tracks. Static here, but modeling the ring is what
// keeps the hull from reading as bolted straight to the chassis.
function ExcavatorTurret() {
  return (
    <group position={[0, EXC_TRACK_H + EXC_TURRET_H / 2, 0]}>
      <mesh>
        <cylinderGeometry args={[EXC_TURRET_R, EXC_TURRET_R * 0.94, EXC_TURRET_H, 24]} />
        <meshStandardMaterial color={EXC_TRIM} metalness={0.5} roughness={0.5} />
      </mesh>
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2
        return (
          <mesh
            key={i}
            position={[Math.cos(a) * (EXC_TURRET_R - 0.05), EXC_TURRET_H / 2, Math.sin(a) * (EXC_TURRET_R - 0.05)]}
          >
            <cylinderGeometry args={[0.025, 0.025, 0.05, 8]} />
            <meshStandardMaterial color={METAL} metalness={0.6} roughness={0.35} />
          </mesh>
        )
      })}
    </group>
  )
}

// The house: a shouldered hull built from stacked, progressively inset boxes
// (skirt → lower body → upper body → roof deck) the same way CruiserRover's
// cabin reads as glazing on a shoulder line instead of one slab, plus a
// framed canopy over the compute/sensor bay, a ribbed rear counterweight,
// a roof-mounted solar array for a machine with no engine to run off, and a
// hazard beacon.
function ExcavatorCab() {
  return (
    <group position={[0, EXC_BODY_Y, 0]}>
      {/* skirt */}
      <mesh position={[0, -EXC_BODY_H / 2 - 0.07, 0]}>
        <boxGeometry args={[EXC_BODY_D + 0.1, 0.16, EXC_BODY_W + 0.1]} />
        <meshStandardMaterial color={EXC_SHADE} roughness={0.6} metalness={0.15} />
      </mesh>
      {/* lower body */}
      <mesh position={[0.05, -EXC_BODY_H * 0.18, 0]}>
        <boxGeometry args={[EXC_BODY_D - 0.1, EXC_BODY_H * 0.62, EXC_BODY_W - 0.06]} />
        <meshStandardMaterial color={EXC_SHADE} roughness={0.55} metalness={0.2} />
      </mesh>
      {/* upper body */}
      <mesh position={[0.05, EXC_BODY_H * 0.16, 0]}>
        <boxGeometry args={[EXC_BODY_D - 0.18, EXC_BODY_H * 0.56, EXC_BODY_W - 0.16]} />
        <meshStandardMaterial color={EXC_HULL} roughness={0.5} metalness={0.18} />
      </mesh>
      {/* roof deck */}
      <mesh position={[0.05, EXC_BODY_H / 2 - 0.03, 0]}>
        <boxGeometry args={[EXC_BODY_D - 0.1, 0.1, EXC_BODY_W - 0.06]} />
        <meshStandardMaterial color={EXC_HULL} roughness={0.5} metalness={0.18} />
      </mesh>
      {/* ribbed counterweight, opposite the arm's reach */}
      <mesh position={[-EXC_BODY_D / 2 - 0.09, -0.04, 0]}>
        <boxGeometry args={[0.2, EXC_BODY_H * 0.72, EXC_BODY_W * 0.9]} />
        <meshStandardMaterial color={EXC_TRIM} roughness={0.6} metalness={0.35} />
      </mesh>
      {Array.from({ length: 5 }, (_, i) => {
        const z = -EXC_BODY_W * 0.4 + (i * (EXC_BODY_W * 0.8)) / 4
        return (
          <mesh key={i} position={[-EXC_BODY_D / 2 - 0.19, -0.04, z]}>
            <boxGeometry args={[0.03, EXC_BODY_H * 0.68, 0.06]} />
            <meshStandardMaterial color={DARK} roughness={0.65} metalness={0.3} />
          </mesh>
        )
      })}

      {/* canopy over the compute/sensor bay: a proper glazed box with a
          frame instead of one glass slab, plus the internal brace glowing
          through it. Offset toward the arm side, mirroring how a real
          excavator's cab sits opposite its counterweight. */}
      <group position={[EXC_BODY_D * 0.12, EXC_BODY_H / 2 + 0.18, EXC_BODY_W * 0.06]}>
        <mesh position={[0, -0.16, 0]}>
          <boxGeometry args={[0.86, 0.08, 0.8]} />
          <meshStandardMaterial color={EXC_TRIM} metalness={0.4} roughness={0.5} />
        </mesh>
        <mesh>
          <boxGeometry args={[0.8, 0.34, 0.74]} />
          <meshStandardMaterial
            color={EXC_GLASS}
            roughness={0.12}
            metalness={0.6}
            envMapIntensity={1.6}
          />
        </mesh>
        {/* corner pillars framing the glazing */}
        {[
          [-0.39, -0.35],
          [-0.39, 0.35],
          [0.39, -0.35],
          [0.39, 0.35],
        ].map(([x, z], i) => (
          <mesh key={i} position={[x, 0, z]}>
            <boxGeometry args={[0.06, 0.36, 0.06]} />
            <meshStandardMaterial color={EXC_TRIM} metalness={0.5} roughness={0.45} />
          </mesh>
        ))}
        <mesh position={[0, 0.18, 0]}>
          <boxGeometry args={[0.84, 0.05, 0.78]} />
          <meshStandardMaterial color={EXC_TRIM} metalness={0.45} roughness={0.5} />
        </mesh>
        <Strut from={[-0.32, 0, -0.3]} to={[0.32, 0, 0.3]} r={0.022} color={EXC_GLASS_BRACE} glow={1.1} />
        <Strut from={[0.32, 0, -0.3]} to={[-0.32, 0, 0.3]} r={0.022} color={EXC_GLASS_BRACE} glow={1.1} />
      </group>

      {/* roof solar array, tilted toward the sun-facing side */}
      <group position={[-EXC_BODY_D * 0.14, EXC_BODY_H / 2 + 0.08, 0]} rotation={[0, 0, 0.08]}>
        {[-1, 0, 1].map((i) => (
          <mesh key={i} position={[0, 0.02, i * 0.42]}>
            <boxGeometry args={[0.62, 0.04, 0.36]} />
            <meshStandardMaterial color={PANEL} metalness={0.15} roughness={0.4} />
          </mesh>
        ))}
      </group>

      {/* hazard beacon on a short mast */}
      <group position={[0, EXC_BODY_H / 2 + 0.06, -EXC_BODY_W * 0.34]}>
        <mesh position={[0, 0.13, 0]}>
          <cylinderGeometry args={[0.025, 0.025, 0.26, 8]} />
          <meshStandardMaterial color={METAL} metalness={0.55} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.29, 0]}>
          <sphereGeometry args={[0.07, 12, 12]} />
          <meshStandardMaterial
            color={EXC_BEACON}
            emissive={EXC_BEACON}
            emissiveIntensity={2.2}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* forward work lights, low on the hull facing the arm's reach */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[EXC_BODY_D / 2 - 0.06, -EXC_BODY_H * 0.24, s * EXC_BODY_W * 0.32]}>
          <boxGeometry args={[0.04, 0.1, 0.14]} />
          <meshStandardMaterial
            color="#fff6de"
            emissive="#fff6de"
            emissiveIntensity={1.6}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  )
}

// A parallel pair of beams from A to B, tapering slightly toward B, plus a
// hydraulic ram mounted alongside — the actuator every real boom/stick/
// bucket joint is driven by, and the single detail that reads as "hydraulic
// excavator" rather than "robot arm." `rodExtend` is how far out of its
// barrel the ram's piston sits, which is what lets the same component pose
// as either fully retracted (arm folded) or extended (arm reaching).
function ExcavatorMember({
  from,
  to,
  width,
  rodExtend = 0.5,
  ramSide = 1,
}: {
  from: [number, number, number]
  to: [number, number, number]
  width: number
  rodExtend?: number
  ramSide?: 1 | -1
}) {
  const a = new THREE.Vector3(...from)
  const b = new THREE.Vector3(...to)
  const mid = a.clone().add(b).multiplyScalar(0.5)
  const axis = b.clone().sub(a)
  const len = axis.length() || 1e-6
  const quat = useMemo(
    () => new THREE.Quaternion().setFromUnitVectors(MODEL_UP, axis.clone().normalize()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [from[0], from[1], from[2], to[0], to[1], to[2]]
  )
  // A perpendicular offset for the ram, in the member's local frame (off the
  // X axis once rotated by `quat`), then rotated into world space.
  const perp = new THREE.Vector3(ramSide * (width * 0.62), 0, 0).applyQuaternion(quat)
  const ramBarrelLen = len * 0.55
  const ramA = a.clone().add(perp.clone().multiplyScalar(0.3))
  const ramBarrelB = a
    .clone()
    .lerp(b, ramBarrelLen / len)
    .add(perp)
  const ramRodB = a
    .clone()
    .lerp(b, (ramBarrelLen + rodExtend) / len)
    .add(perp)
  return (
    <group>
      <mesh position={mid} quaternion={quat}>
        <boxGeometry args={[width, len, width * 0.72]} />
        <meshStandardMaterial color={EXC_HULL} roughness={0.5} metalness={0.2} />
      </mesh>
      <mesh position={mid} quaternion={quat}>
        <boxGeometry args={[width * 0.72, len - width * 0.1, width * 0.78]} />
        <meshStandardMaterial color={EXC_SHADE} roughness={0.55} metalness={0.15} />
      </mesh>
      <Strut from={ramA.toArray() as Vec3} to={ramBarrelB.toArray() as Vec3} r={width * 0.24} color={EXC_TRIM} />
      <Strut from={ramBarrelB.toArray() as Vec3} to={ramRodB.toArray() as Vec3} r={width * 0.11} color={METAL} />
    </group>
  )
}

// A wide bucket: an open trapezoidal shell (back plate, two tapered side
// plates, a curled underside) plus a rocker-link tying it to the stick, the
// way a real bucket curls on a 4-bar linkage rather than a rigid extension
// of the arm.
function ExcavatorBucket({
  position,
  rotation,
}: {
  position: [number, number, number]
  rotation: [number, number, number]
}) {
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[-0.14, 0.05, 0]}>
        <boxGeometry args={[0.1, 0.44, 0.62]} />
        <meshStandardMaterial color={EXC_TRIM} metalness={0.4} roughness={0.5} />
      </mesh>
      <mesh position={[0.1, -0.02, 0]} rotation={[0, 0, -0.32]}>
        <boxGeometry args={[0.5, 0.4, 0.58]} />
        <meshStandardMaterial color={METAL} metalness={0.55} roughness={0.4} />
      </mesh>
      <mesh position={[0.32, -0.24, 0]} rotation={[0, 0, -0.62]}>
        <boxGeometry args={[0.3, 0.34, 0.56]} />
        <meshStandardMaterial color={METAL} metalness={0.55} roughness={0.4} />
      </mesh>
      {/* rocker link back to the stick's wrist pin */}
      <Strut from={[-0.14, 0.24, 0]} to={[-0.02, 0.5, 0]} r={0.05} color={EXC_TRIM} />
      {Array.from({ length: 5 }, (_, i) => {
        const z = -0.24 + i * 0.12
        return (
          <mesh key={i} position={[0.5, -0.42, z]} rotation={[0, 0, Math.PI / 2 - 0.62]}>
            <coneGeometry args={[0.055, 0.17, 8]} />
            <meshStandardMaterial color={DARK} metalness={0.4} roughness={0.5} />
          </mesh>
        )
      })}
    </group>
  )
}

// Fixed boom/stick link lengths — now that the arm actually rotates at its
// own joints (see `digging` below) rather than being posed once from static
// absolute points, a rigid link's own length never changes, only the angle
// between links does.
const EXC_BOOM_LEN = 1.7
const EXC_STICK_LEN = 1.75

// Four hand-posed keyframes of one real dig cycle — reach out and bite,
// curl the bucket through the load, hoist the loaded bucket up and swing
// back, tip it to dump — each a [boom, stick, bucket] triple in radians.
// Boom is measured off horizontal at the shoulder; stick and bucket are each
// relative to the link they're mounted on (a stick angle is how far it's
// bent off the BOOM's own line, not off horizontal), so nesting the three
// rotating groups directly reproduces the pose without any extra math.
//
// Boom stays in a narrow, always-slightly-upward band across every keyframe
// on purpose. The shoulder pivot sits at the REAR corner of the hull, right
// at roof height (see `shoulderPos` below) — exactly like a real excavator's
// king-pin, which is why a real one never dips its BOOM down; it keeps the
// boom raised and lets the stick do the reaching. Any keyframe that swings
// the boom down past ~horizontal drags the whole link back down through the
// cab and turret it pivots from, since the pivot itself is still directly
// over the hull — that's the "arm phasing through the body" bug this exact
// range fixes. The stick supplies all the real reach, from nearly straight
// down (K0) to curled back up over the boom (K2), while staying forward of
// the elbow (see the excavator's own shoulder mount) the entire time so it
// never sweeps back across the hull either.
const EXC_DIG_POSES: [number, number, number][] = [
  [0.15, -1.35, -0.3], // reach down and forward, bucket angled to bite
  [0.2, -0.95, 1.0], // curl the bucket up through the load
  [0.15, 0.55, 0.85], // hoist the loaded bucket up and back
  [0.2, 0.15, -0.35], // tip the bucket, dumping the load
]

function smoothstep01(x: number): number {
  const t = Math.max(0, Math.min(1, x))
  return t * t * (3 - 2 * t)
}

// Blends between EXC_DIG_POSES around the cycle with smoothstep easing at
// each keyframe, because a boom has mass and slows into and out of every
// reversal — a linear blend snaps at each keyframe instead of settling into it.
function excDigPose(p: number): [number, number, number] {
  const n = EXC_DIG_POSES.length
  const cyc = ((p % 1) + 1) % 1
  const seg = cyc * n
  const i = Math.floor(seg) % n
  const f = smoothstep01(seg - Math.floor(seg))
  const a = EXC_DIG_POSES[i]
  const b = EXC_DIG_POSES[(i + 1) % n]
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]
}

// The full machine: tracked undercarriage, turret, hull, and a
// boom/stick/bucket arm mounted off one rear corner — the same asymmetric
// mount the reference concept uses, sized here to a real compact
// excavator's proportions rather than a toy scale. `seed` jitters the arm's
// resting pose a little so a handful scattered along the roads read as a
// fleet mid-shift rather than one model copy-pasted (see `Boulder`'s own
// seeded variation for the same reasoning). `digging` swaps that static rest
// pose for a continuously looping dig cycle, driving the boom/stick/bucket
// joints directly off refs each frame (see EXC_DIG_POSES) instead of
// re-deriving absolute points on every render — the same imperative-ref
// pattern AstronautRig's stride already uses.
export function Excavator({
  seed = 0,
  digging = false,
}: {
  seed?: number
  digging?: boolean
}) {
  const shoulderRef = useRef<THREE.Group>(null)
  const elbowRef = useRef<THREE.Group>(null)
  const wristRef = useRef<THREE.Group>(null)
  // A few seconds either way per machine, so a handful of these digging at
  // once don't all swing in lockstep.
  const period = 6 + hash1(seed * 7 + 5) * 2
  const phase = hash1(seed * 7 + 6) * period

  useFrame((state) => {
    if (!digging) return
    const p = (state.clock.elapsedTime + phase) / period
    const [boom, stick, bucket] = excDigPose(p)
    if (shoulderRef.current) shoulderRef.current.rotation.z = boom
    if (elbowRef.current) elbowRef.current.rotation.z = stick
    if (wristRef.current) wristRef.current.rotation.z = bucket
  })

  const armZ = EXC_BODY_W / 2 - 0.22
  const shoulderPos: [number, number, number] = [
    -EXC_BODY_D / 2 + 0.24,
    EXC_BODY_Y + EXC_BODY_H / 2 - 0.05,
    armZ,
  ]
  // A parked machine rests with the boom raised a little (same safe,
  // slightly-upward band EXC_DIG_POSES uses, for the same reason — see the
  // comment there) and the stick curled down toward the ground, jittered a
  // little per-seed; a digging one starts from the cycle's own first pose
  // instead (the ref-driven useFrame above takes over from there).
  const restBoom = digging ? EXC_DIG_POSES[0][0] : 0.15 + hash1(seed * 7 + 1) * 0.25
  const restStick = digging ? EXC_DIG_POSES[0][1] : -0.6 - hash1(seed * 7 + 2) * 0.5
  const restBucket = digging ? EXC_DIG_POSES[0][2] : -0.1 + hash1(seed * 7 + 3) * 0.3

  return (
    <group>
      <ExcavatorTrack side={1} />
      <ExcavatorTrack side={-1} />
      <ExcavatorTurret />
      <ExcavatorCab />
      <group ref={shoulderRef} position={shoulderPos} rotation={[0, 0, restBoom]}>
        <ExcavatorMember
          from={[0, 0, 0]}
          to={[EXC_BOOM_LEN, 0, 0]}
          width={0.26}
          rodExtend={0.55}
          ramSide={1}
        />
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.11, 0.11, 0.44, 12]} />
          <meshStandardMaterial color={EXC_TRIM} metalness={0.6} roughness={0.35} />
        </mesh>
        <group ref={elbowRef} position={[EXC_BOOM_LEN, 0, 0]} rotation={[0, 0, restStick]}>
          <ExcavatorMember
            from={[0, 0, 0]}
            to={[EXC_STICK_LEN, 0, 0]}
            width={0.2}
            rodExtend={0.4}
            ramSide={-1}
          />
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.11, 0.11, 0.44, 12]} />
            <meshStandardMaterial color={EXC_TRIM} metalness={0.6} roughness={0.35} />
          </mesh>
          <group ref={wristRef} position={[EXC_STICK_LEN, 0, 0]} rotation={[0, 0, restBucket]}>
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.11, 0.11, 0.44, 12]} />
              <meshStandardMaterial color={EXC_TRIM} metalness={0.6} roughness={0.35} />
            </mesh>
            <ExcavatorBucket position={[0.3, -0.34, 0]} rotation={[0.18, 0, 0]} />
          </group>
        </group>
      </group>
    </group>
  )
}

const PIT_HOLE_R = 2.3 // radius of the dark "opening" patch
// This map's terrain is one continuous height-mapped shell with no seam for
// a decorative feature to cut a real void into — the same reason every other
// "sunk" object here (Boulder's own bury, TailingsPile's slight settle) only
// ever tucks a SMALL fraction of itself below grade rather than excavating
// one. So the hole itself is sold entirely by what's ABOVE grade: a dark,
// low-albedo patch standing in for the shadowed opening, a crumbling rubble
// edge around it, and the loose material a real dig would have piled up
// going out from there — not by any actual depth.
const PIT_HALO_R = 2.85
const PIT_HOLE_COLOR = '#15130f'
const PIT_HALO_COLOR = '#3a352c'
const PIT_SPOIL_GAP_DEG = 130
const PIT_SPOIL_COUNT = 10
// Real clearance above local y=0 for the two flat, ground-parallel meshes
// below — see the comment on them for why a wide flat disc needs much more
// of this than a compact prop does under a logarithmic depth buffer.
const PIT_LIFT_M = 0.18

// One shallow excavation: a dark patch (see PIT_HOLE_R above) ringed by
// TailingsPile heaps of the material it displaced, plus a scatter of small
// rubble right at the patch's own edge so the flat disc reads as a
// crumbling lip rather than a printed decal. `gapCenterRad` leaves a wedge
// of the spoil ring empty — the bearing the digging Excavator actually
// works from, so its swing never has to cross ground the scene says is
// already piled with what it dug.
function ConstructionPit({
  seed = 0,
  gapCenterRad = 0,
}: {
  seed?: number
  gapCenterRad?: number
}) {
  const spoil = useMemo(() => {
    const out: { x: number; z: number; size: number; seed: number }[] = []
    const gapHalf = (PIT_SPOIL_GAP_DEG * Math.PI) / 360
    for (let i = 0; i < PIT_SPOIL_COUNT; i++) {
      const k = seed * 97 + i * 13 + 3
      const a = hash1(k) * Math.PI * 2
      const d = Math.atan2(Math.sin(a - gapCenterRad), Math.cos(a - gapCenterRad))
      if (Math.abs(d) < gapHalf) continue
      const r = PIT_HALO_R + 0.3 + hash1(k + 1) * 1.5
      out.push({
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
        size: 0.7 + hash1(k + 2) * 0.5,
        seed: k,
      })
    }
    return out
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed, gapCenterRad])

  const dumpPiles = useMemo(
    () =>
      [0, 1].map((i) => {
        const k = seed * 131 + i * 29 + 11
        const a = gapCenterRad + Math.PI + (hash1(k) - 0.5) * 1.3
        const r = PIT_HALO_R + 2.4 + hash1(k + 1) * 1.4
        return { x: Math.cos(a) * r, z: Math.sin(a) * r, seed: k }
      }),
    [seed, gapCenterRad]
  )

  const rubble = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const k = seed * 227 + i * 17 + 41
        const a = hash1(k) * Math.PI * 2
        const r = PIT_HOLE_R * (0.82 + hash1(k + 1) * 0.3)
        return {
          x: Math.cos(a) * r,
          z: Math.sin(a) * r,
          size: 0.14 + hash1(k + 2) * 0.22,
          seed: k,
        }
      }),
    [seed]
  )

  return (
    <group>
      {/* One disc plus a ring sharing its exact outer/inner radius, rather
          than two overlapping discs a few centimeters apart in y, so there's
          no coincident geometry for the two to fight each other over. Both
          also sit a real fraction of a meter clear of local y=0 (not flush
          with it, and nowhere near the centimeter-scale offset an earlier
          version used) — this scene runs a logarithmic depth buffer (needed
          to span orbit-to-meter scale in one camera), which loses precision
          for near-coincident surfaces far sooner than a linear buffer would,
          and a WIDE flat disc lying parallel to the local ground plane is
          the worst case for that: unlike a boulder or a track, which only
          touches the terrain at a point or a curve, every pixel of a flat
          disc is fighting the terrain at once if the two are close enough.
          PIT_LIFT_M is sized well past that risk rather than just clearing
          it, and UGC_EXTRA_LIFT_M in MarkerLayer.tsx does the same for this
          whole composite's anchor, for the same reason. */}
      <mesh position={[0, PIT_LIFT_M, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[PIT_HOLE_R, 32]} />
        <meshStandardMaterial color={PIT_HOLE_COLOR} roughness={1} />
      </mesh>
      <mesh position={[0, PIT_LIFT_M, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[PIT_HOLE_R, PIT_HALO_R, 32]} />
        <meshStandardMaterial color={PIT_HALO_COLOR} roughness={1} />
      </mesh>
      {rubble.map((r, i) => (
        <group key={i} position={[r.x, 0, r.z]}>
          <Boulder size={r.size} seed={r.seed} />
        </group>
      ))}
      {spoil.map((s, i) => (
        <group key={i} position={[s.x, 0, s.z]}>
          <TailingsPile size={s.size} seed={s.seed} />
        </group>
      ))}
      {dumpPiles.map((p, i) => (
        <group key={i} position={[p.x, 0, p.z]}>
          <TailingsPile size={1.9} seed={p.seed} />
        </group>
      ))}
    </group>
  )
}

const UGC_EXCAVATOR_STANDOFF_M = 3.9

// The base's first real excavation: one animated Excavator (`digging`)
// worked up against a ConstructionPit, offset out on the excavator's own
// side (local -X) so its arm's reach lands inside the pit's dark patch —
// see the placement comment on `UndergroundConstructionSiteMarker` in
// MarkerLayer.tsx for why this whole assembly sits where it does.
export function UndergroundConstructionSite({ seed = 0 }: { seed?: number }) {
  return (
    <group>
      <ConstructionPit seed={seed} gapCenterRad={Math.PI} />
      <group position={[-UGC_EXCAVATOR_STANDOFF_M, 0, 0]}>
        <Excavator seed={seed + 1} digging />
      </group>
    </group>
  )
}

// ---------------------------------------------------------------------------
// Rover depot yard — NOT PLACED ANY MORE, kept for the geometry
// ---------------------------------------------------------------------------
//
// NOTHING RENDERS THIS. `RoverDepotYard` and `RoverGasStation` below answered a
// district whose every lot was bare: the rover race's field was out shuttling
// the spine (see PATROL in baseplan.ts) and never parked, so the head of its
// branch had nothing a per-project loop would draw. A paved apron with marked
// bays, charging points and a service canopy filled that ground with something
// built — infrastructure nobody's competitor owned.
//
// The district now parks a copy of every entrant on its own lots and drives a
// second copy down the spine (see BASE_PLAN.rover and the render in
// MarkerLayer), so the ground these two stood on is the roster's, and the
// placement that put them there is gone. They survive here only because this
// section is interleaved with the solar array's own geometry; treat them as
// unreferenced, and take the whole section out with that geometry rather than
// wiring either of them back up to a lot that is now somebody's.
//
// Authored directly in real meters like every model in this file, with no
// PROJECT_SIZE_M/TYPE_SIZE_M entry, because neither is a project.

const DEPOT_STRIPE = '#e9e7df' // painted bay lines — brighter than any hardware on the lot
const DEPOT_CURB = '#5f5c53'
const DEPOT_CANOPY = '#c7cbd2'
const DEPOT_CANOPY_DARK = '#8b909b'
// A muted steel-blue, distinct from every org's own accent — the spares
// buggies' one splash of color, deliberately unaffiliated with any racer.
const DEPOT_NEUTRAL = '#8b93a0'

export const DEPOT_HALF_W = 6.5
export const DEPOT_HALF_D = 5.0

// Three bays — standing in for a support/spares unit rather than any one
// competitor's actual race entry (see the section note above).
const DEPOT_STALL_W = 3.0
const DEPOT_STALL_D = 4.0
const DEPOT_STALL_X = [-3.2, 0, 3.2]
const DEPOT_STALL_BACK_Z = -4.3
const DEPOT_STALL_FRONT_Z = DEPOT_STALL_BACK_Z + DEPOT_STALL_D // -0.3
const DEPOT_STALL_CENTER_Z = (DEPOT_STALL_BACK_Z + DEPOT_STALL_FRONT_Z) / 2
// Which bays are occupied right now — see the section note on why two, not
// three or zero.
const DEPOT_OCCUPIED = [0, 2]

// One painted bay: stripes down both long edges and a stop-line at the back,
// left open toward the aisle exactly like a real marked space. A hair proud
// of the apron (see ScorchMark for the same technique) rather than resolved
// flush with it, which is what keeps a decal from swimming into the pad
// underneath it as the camera moves.
function ParkingStall({ x }: { x: number }) {
  return (
    <group position={[x, 0.015, 0]}>
      {[-DEPOT_STALL_W / 2, DEPOT_STALL_W / 2].map((dx) => (
        <mesh key={dx} position={[dx, 0, DEPOT_STALL_CENTER_Z]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.12, DEPOT_STALL_D]} />
          <meshStandardMaterial color={DEPOT_STRIPE} roughness={0.85} />
        </mesh>
      ))}
      <mesh position={[0, 0, DEPOT_STALL_BACK_Z]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[DEPOT_STALL_W, 0.12]} />
        <meshStandardMaterial color={DEPOT_STRIPE} roughness={0.85} />
      </mesh>
    </group>
  )
}

// A charging point at a bay's mouth — the reason a support buggy would ever
// be parked nose-in rather than left out on the regolith. The glowing cap
// takes the district's own accent (the leading org's color, same as its
// beacon) rather than a fixed color, tying the depot's lights to whichever
// team the map currently favors without claiming the depot itself as theirs.
function ChargeBollard({ accent }: { accent: string }) {
  return (
    <group>
      <mesh position={[0, 0.4, 0]}>
        <cylinderGeometry args={[0.06, 0.07, 0.8, 10]} />
        <meshStandardMaterial color={METAL} metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.83, 0]}>
        <boxGeometry args={[0.16, 0.06, 0.16]} />
        <meshStandardMaterial color={DARK} roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.9, 0]}>
        <sphereGeometry args={[0.045, 10, 10]} />
        <meshStandardMaterial
          color={accent}
          emissive={accent}
          emissiveIntensity={1.6}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}

// What a lamp on an airless world actually produces, drawn instead of simulated.
//
// There are only two visible consequences of a light source with no atmosphere
// around it: the fixture itself is bright, and the ground within its throw is
// lit. No beam, no halo, no fog cone — nothing exists between the two to
// scatter. So the pool is a POOL: a soft-edged patch of extra radiance laid on
// the ground under the boom head, additive because light adds, and falling off
// roughly inverse-square from directly beneath the head.
//
// A decal rather than a THREE.PointLight, deliberately. Three is a forward
// renderer: every point light in the scene widens the light loop in every lit
// material's fragment shader — the terrain's, every road's, every one of the
// hundreds of materials on the hardware — whether or not the lamp is anywhere
// near it. Dozens of lamps would be paid for by every fragment on screen. The
// decal costs one small additive quad each and nothing else, and because the
// pool's radiance is authored in the same linear units the sun's is, it behaves
// correctly under both suns WITHOUT any coupling to the exposure machinery: at
// the design sun the crust it lands on is brighter than the pool's peak, so the
// lamps barely read in daylight (they would not); inside a
// true-sun terrain shadow the ground under a lamp is ~10x darker than the pool,
// and the road lights up in little islands. That contrast inversion is free —
// it is just what fixed radiances do when the light around them moves.
// The pool is scenery in the strictest sense — a patch of light — so it must
// never swallow a click aimed at the road or the Moon beneath it.
const NO_RAYCAST_MODEL = () => {}

let lightPoolTexture: THREE.Texture | null = null
function getLightPoolTexture(): THREE.Texture | null {
  if (lightPoolTexture) return lightPoolTexture
  const SIZE = 128
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  // Stops approximate 1/(1+(r/r0)^2) — a photometric falloff, not a Gaussian
  // blob. The hard zero at the rim matters: an additive texture that does not
  // reach exactly 0 draws its own quad as a faint grey square.
  const g = ctx.createRadialGradient(SIZE / 2, SIZE / 2, 0, SIZE / 2, SIZE / 2, SIZE / 2)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.25, 'rgba(255,255,255,0.62)')
  g.addColorStop(0.5, 'rgba(255,255,255,0.28)')
  g.addColorStop(0.75, 'rgba(255,255,255,0.09)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, SIZE, SIZE)
  lightPoolTexture = new THREE.CanvasTexture(canvas)
  return lightPoolTexture
}

// Peak radiance added at the centre of a pool, linear, in the same unitless
// radiance the sun and the regolith BRDF trade in. Sized against the two
// grounds it has to sit on: design-sun crust renders at ~0.021 and a true-sun
// terrain shadow at ~0.0001, which is a ratio of two hundred. So there is no
// value that is invisible by day AND bright by night, and this one is chosen for
// the case that needs it: comfortably over the shadow (reads about sRGB 40),
// about half of daylight (a visible but unobtrusive pool at the design sun).
const LIGHT_POOL_RADIANCE = 0.013
const LIGHT_POOL_COLOR = new THREE.Color('#cdd8ff').multiplyScalar(LIGHT_POOL_RADIANCE)

// A patch of lit ground. `stretch` is how much longer the pool is along the
// fixture's boom axis than across it — a tilted head throws long, a ring of
// floods around a lot throws round.
function LightPool({
  x = 0,
  radiusM,
  stretch = 1.25,
  intensity = 1,
}: {
  x?: number
  radiusM: number
  stretch?: number
  intensity?: number
}) {
  const tex = useMemo(getLightPoolTexture, [])
  const color = useMemo(
    () => LIGHT_POOL_COLOR.clone().multiplyScalar(intensity),
    [intensity]
  )
  if (!tex) return null
  return (
    // Held well over grade, because the pool is a flat plane and the ground under it
    // is not: at 0.45 m the high side of any slope cut through it, and the pool ended
    // in a ruled line across the road. Drawn after the road (renderOrder), since
    // both are transparent and the road does not write depth for it to test.
    <mesh
      position={[x, 1.3, 0]}
      rotation={[-Math.PI / 2, 0, 0]}
      renderOrder={2}
      raycast={NO_RAYCAST_MODEL}
    >
      <planeGeometry args={[radiusM * 2 * stretch, radiusM * 2]} />
      <meshBasicMaterial
        map={tex}
        color={color}
        blending={THREE.AdditiveBlending}
        transparent
        depthWrite={false}
      />
    </mesh>
  )
}

// The lit ground a whole district's own floodlighting throws — one broad, soft
// pool over the lot rather than a fixture per building.
//
// Worth being explicit that this is scenery standing in for lighting design we
// have not done: the districts have no modelled floodlights, and every real
// surface installation is lit for the simple reason that crews cannot work in a
// two-week night. Without it, the true-sun view puts hardware that IS lit (see
// the site fill in regolithShader) on ground that is pitch black, which reads
// worse than either extreme.
export function DistrictFloodPool({ radiusM = 26 }: { radiusM?: number }) {
  // Dimmer and much wider than a street light's: this is the sum of many
  // fixtures seen from outside, so it has no hot centre.
  return <LightPool radiusM={radiusM} stretch={1} intensity={0.55} />
}

// ---------------------------------------------------------------------------
// The settlement's light standard
// ---------------------------------------------------------------------------
//
// A lamp post designed for where it stands, rather than a street lamp moved to
// the Moon. Each part is the answer to something the site imposes:
//   - It stands on a BALLAST BLOCK, not a foundation. There is no concrete
//     here and nothing to bolt to, so the footing is a block of sintered
//     regolith bedded into the ground, with the mast's canister seated in it.
//   - The mast TELESCOPES. It arrives as a canister a rover can carry and is
//     run up on site, which is why it steps down in three stages with a collar
//     at each joint instead of tapering like a rolled pole.
//   - The head is CABLE-STAYED off a king post. At a sixth of a g a long thin
//     arm needs almost nothing to hold it out, and a stay does that for less
//     mass than a stiffer arm would. The post's tip carries the marker light.
//   - The head is a flat BLADE with a radiator on its back. A lamp in vacuum
//     has no air to hand its heat to, so the top face is a white plate looking
//     at the cold zenith (the house rule for every radiator on this base). The
//     light leaves through a slab on the underside that stands a little proud
//     of the housing all round, so from above — where this is mostly seen
//     from — the fixture shows as a lit outline rather than as a dark lid.
//   - No shade, no hood, no cone. Those keep rain off and glare out of a sky
//     that scatters; here the only light anywhere is the light on the ground.
//
// Built as three merged geometries per size and shared by every post of that
// size, because a road is lined with dozens of these and none of the parts
// ever moves against another: the foot, the frame, and everything that glows.
const LAMP_PLINTH = PAD_WALL // sintered regolith, same as a blast wall
const LAMP_COAT = HULL // white thermal coat on everything that stands in the sun
const LAMP_RADIATOR = '#f2f5f8'
// How far the head is raised off level, toward what it lights. Positive about
// +Z lifts the +X end, and +X is the side the road is on.
const LAMP_TILT = 0.12
// How far the lit slab stands out past its housing, per side.
const LAMP_RIM = 0.03

function paintedPart(geo: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const c = new THREE.Color(color)
  const n = geo.attributes.position.count
  const col = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3)
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return geo
}

function mergedParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false)
  parts.forEach((g) => g.dispose())
  return merged ?? new THREE.BufferGeometry()
}

// A round member from `a` to `b`, `rA` at the first end and `rB` at the second.
function tubeBetween(
  a: [number, number, number],
  b: [number, number, number],
  rA: number,
  rB = rA,
  seg = 10
): THREE.BufferGeometry {
  const from = new THREE.Vector3(...a)
  const axis = new THREE.Vector3(...b).sub(from)
  const length = axis.length()
  const g = new THREE.CylinderGeometry(rB, rA, length, seg)
  g.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(MODEL_UP, axis.clone().divideScalar(length))
  )
  g.translate(from.x + axis.x / 2, from.y + axis.y / 2, from.z + axis.z / 2)
  return g
}

type LampGeometry = {
  foot: THREE.BufferGeometry
  frame: THREE.BufferGeometry
  glow: THREE.BufferGeometry
  // How far out from the mast the middle of the head sits.
  headX: number
}

const lampGeometryCache = new Map<string, LampGeometry>()

function getLampGeometry(height: number, boomLen: number): LampGeometry {
  const key = `${height}:${boomLen}`
  const cached = lampGeometryCache.get(key)
  if (cached) return cached

  // --- Foot ---------------------------------------------------------------
  // The block runs 20 cm below grade, per the house rule: one resolved exactly
  // at y = 0 stands clear of any hollow it lands over, and on a slope the
  // downhill edge of an 84 cm block drops by most of a hand.
  const plinthTop = 0.22
  const canTop = 0.66
  //
  // Every list below runs OUTSIDE-IN and TOP-DOWN, and the order is doing work.
  // The street furniture is drawn at the settlement's presence, which is short
  // of opaque, and a merged mesh draws its parts in the order they were merged:
  // a part drawn after the one in front of it is blended on top of it, and
  // shows through. Drawn first, the nearer part has already written depth and
  // the one behind it is simply discarded.
  const foot = mergedParts([
    // The shoulder the first stage slides out of.
    paintedPart(new THREE.CylinderGeometry(0.1, 0.165, 0.08, 14).translate(0, canTop + 0.03, 0), METAL),
    // Feed box on the side away from the road, where the buried cable comes up.
    paintedPart(new THREE.BoxGeometry(0.1, 0.2, 0.16).translate(-0.18, 0.4, 0), METAL),
    paintedPart(
      new THREE.CylinderGeometry(0.15, 0.15, canTop - plinthTop + 0.02, 14).translate(
        0,
        (canTop + plinthTop - 0.02) / 2,
        0
      ),
      DARK
    ),
    paintedPart(new THREE.CylinderGeometry(0.34, 0.474, 0.42, 6).translate(0, 0.01, 0), LAMP_PLINTH),
  ])

  // --- Mast ---------------------------------------------------------------
  // `height` is where the head mounts; the king post carries on above it far
  // enough to give the stays an angle worth having.
  const top = height + 0.3 + boomLen * 0.4
  const y0 = canTop
  const y1 = y0 + (top - y0) * 0.44
  const y2 = y0 + (top - y0) * 0.76
  const R1 = 0.068
  const R2 = 0.05
  const R3 = 0.034
  const mast = [
    // The cap the marker light sits in, and the hub the arm leaves from.
    paintedPart(tubeBetween([0, top - 0.02, 0], [0, top + 0.05, 0], 0.05, 0.034), DARK),
    paintedPart(tubeBetween([0, height - 0.09, 0], [0, height + 0.09, 0], 0.062, 0.062, 12), DARK),
    paintedPart(tubeBetween([0, y2, 0], [0, y2 + 0.1, 0], R2 + 0.02, R2 + 0.02, 12), DARK),
    paintedPart(tubeBetween([0, y1, 0], [0, y1 + 0.1, 0], R1 + 0.02, R1 + 0.02, 12), DARK),
    paintedPart(tubeBetween([0, y2, 0], [0, top, 0], R3), LAMP_COAT),
    paintedPart(tubeBetween([0, y1, 0], [0, y2 + 0.05, 0], R2), LAMP_COAT),
    paintedPart(tubeBetween([0, y0, 0], [0, y1 + 0.05, 0], R1), LAMP_COAT),
  ]

  // --- Arm and head -------------------------------------------------------
  // Authored level along +X from the hub, then raised by LAMP_TILT as one
  // piece — so "under the housing" stays under it whatever the tilt is.
  const headL = boomLen * 0.42
  const headW = 0.3
  const armLen = boomLen - headL
  const headMid = boomLen - headL / 2
  const raise = new THREE.Matrix4().makeRotationZ(LAMP_TILT).setPosition(0, height, 0)
  const raised = (g: THREE.BufferGeometry) => g.applyMatrix4(raise)
  // Where a point on the level arm ends up, for the stays to be run to.
  const onArm = (x: number, y: number): [number, number, number] => {
    const v = new THREE.Vector3(x, y, 0).applyMatrix4(raise)
    return [v.x, v.y, v.z]
  }
  const head = [
    paintedPart(tubeBetween([0, top - 0.05, 0], onArm(boomLen - 0.1, 0.03), 0.012, 0.012, 6), METAL),
    paintedPart(tubeBetween([0, top - 0.05, 0], onArm(armLen, 0.04), 0.012, 0.012, 6), METAL),
    // Radiator, standing proud of the housing with a dark margin left round it.
    paintedPart(
      raised(new THREE.BoxGeometry(headL - 0.18, 0.014, headW - 0.14).translate(headMid, 0.029, 0)),
      LAMP_RADIATOR
    ),
    // Housing. Its underside sinks 4 mm into the lit slab rather than meeting
    // it, so the two never share a face.
    paintedPart(
      raised(
        new THREE.BoxGeometry(headL - LAMP_RIM * 2, 0.04, headW - LAMP_RIM * 2).translate(
          headMid,
          0.004,
          0
        )
      ),
      DARK
    ),
    // Yoke joining the arm to the head.
    paintedPart(raised(new THREE.BoxGeometry(0.14, 0.075, 0.11).translate(armLen, 0, 0)), DARK),
    paintedPart(raised(tubeBetween([0.03, 0, 0], [armLen + 0.04, 0, 0], 0.03, 0.024)), LAMP_COAT),
  ]

  const glow = mergedParts([
    raised(new THREE.BoxGeometry(headL, 0.036, headW).translate(headMid, -0.03, 0)),
    new THREE.SphereGeometry(0.045, 12, 8).translate(0, top + 0.07, 0),
  ])

  const lamp: LampGeometry = {
    foot,
    frame: mergedParts([...head, ...mast]),
    glow,
    headX: headMid * Math.cos(LAMP_TILT),
  }
  lampGeometryCache.set(key, lamp)
  return lamp
}

// The standard as a fixture. Parameterized (rather than a second component)
// so one design serves both the depot's own accent-colored yard lights and the
// neutral roadside `StreetLight` below — a taller mast with a longer arm
// reaches out over a wider road than a yard aisle needs.
function DepotLightMast({
  accent,
  height = 4.2,
  boomLen = 1.1,
  poolRadiusM = 0,
  groundY = 0,
}: {
  accent: string
  // Of the head, above the ground the fixture stands on.
  height?: number
  boomLen?: number
  // Radius of the lit pool this fixture throws on the ground; 0 for none.
  poolRadiusM?: number
  // Where that ground is in the fixture's own frame. 0 on a deck; below it for
  // a post whose anchor is held off the terrain.
  groundY?: number
}) {
  const lamp = useMemo(() => getLampGeometry(height, boomLen), [height, boomLen])
  return (
    <group>
      {/* White base colour on both: the tones ride on the vertex colours, so
          SurfaceAnchor's dust and wear passes still have material.color to
          themselves. The foot is its own mesh because that dust is graded by a
          mesh's height — as part of a six-meter mast it would stay clean. */}
      <group position={[0, groundY, 0]}>
        <mesh geometry={lamp.foot}>
          <meshStandardMaterial color="#ffffff" vertexColors roughness={0.82} metalness={0.12} />
        </mesh>
        <mesh geometry={lamp.frame}>
          <meshStandardMaterial color="#ffffff" vertexColors roughness={0.45} metalness={0.4} />
        </mesh>
        <mesh geometry={lamp.glow}>
          <meshStandardMaterial
            color={accent}
            emissive={accent}
            emissiveIntensity={2.2}
            toneMapped={false}
          />
        </mesh>
      </group>
      {/* Under where the head actually is, and then out past it by what its
          tilt throws — not under the mast. A pool centred on the mast is the
          tell that the light was placed by a renderer. */}
      {poolRadiusM > 0 && (
        <LightPool
          x={lamp.headX + height * Math.tan(LAMP_TILT)}
          radiusM={poolRadiusM}
          stretch={1.35}
        />
      )}
    </group>
  )
}

// A neutral roadside street light — the same stayed-arm standard as the
// depot's own yard lights, taller and longer-armed to reach a full haul
// road rather than a parking aisle, and lit a fixed cool white rather than
// any org's accent: public lighting along the spine belongs to the
// settlement, not to whichever race happens to be nearest. Placed by
// `InterDistrictFiller` in MarkerLayer.tsx along every haul route,
// clear of every district's own ground (see `withinDistrictGround` in
// baseplan.ts) — the one piece of infrastructure in this file with no
// district or competitor tied to it at all.
export function StreetLight() {
  // Pool radius roughly twice the mount height, which with the ~26 m spacing in
  // MarkerLayer puts consecutive pools just into each other and leaves the road
  // as a continuous lit ribbon rather than a dotted line. Sized up from 5.2 m,
  // where the lamps lit tidy circles 40 m apart and the road between them was
  // still black — which is not what a lit street looks like.
  //
  // The arm is 2.2 m because the post stands 1.4 m back from the pavement (see
  // `lights` in MarkerLayer): anything shorter holds the head over the verge
  // and lights the road from beside it.
  //
  // MarkerLayer seats every anchor SEAT_LIFT (0.5 m) clear of the terrain, which
  // suits a pool of light and does not suit a post: planted at the anchor's own
  // origin it stood half a meter up in the air. So the post goes down to the
  // ground it was sampled on and the pool stays where it is, over the road's
  // own lift.
  return (
    <DepotLightMast
      accent="#eef2ff"
      height={5.4}
      boomLen={2.2}
      poolRadiusM={11}
      groundY={-0.5}
    />
  )
}

// The one piece of built shelter on the lot: an open-sided canopy over a
// wheel-service bay, set back in the aisle clear of every stall. The hoist
// is what tells a carport from a maintenance bay.
// ---------------------------------------------------------------------------
// One array of the base's solar farm
// ---------------------------------------------------------------------------

// The cell grid, as a texture rather than as geometry.
//
// A real array's face is the thing that makes it read as a solar array at all:
// modules in a frame, cells in a module, an interconnect dot at every cell
// corner. Built as geometry that is hundreds of meshes for ONE array and tens
// of thousands for a field of forty, which is not a trade worth making for
// detail that is a few pixels across from any angle the camera actually takes.
//
// Two maps, because the frame and the glass are different SURFACES and not
// merely different colours. That is the whole reason the first version of this
// looked like painted cardboard: one flat colour at one roughness cannot be
// both a matte anodized rail and a sheet of glass, and it is the difference
// between them that the eye reads as glass.
function makeSolarFaceMaps(): { albedo: THREE.Texture; rough: THREE.Texture } | null {
  const SIZE = 1024
  const a = document.createElement('canvas')
  const r = document.createElement('canvas')
  a.width = a.height = r.width = r.height = SIZE
  const ac = a.getContext('2d')
  const rc = r.getContext('2d')
  if (!ac || !rc) return null

  // Modules across and down the assembly, matching the references: a tall
  // portrait module, three columns of them, three rows deep.
  const COLS = 3
  const ROWS = 3
  // Frame widths in texture pixels: the outer rail is heavier than the bars
  // between modules, which is true of every framed array and is most of what
  // gives the face its scale.
  const RAIL = 15
  const BAR = 9

  // Frame first, as the ground the modules are cut out of.
  ac.fillStyle = '#dfe4ec'
  ac.fillRect(0, 0, SIZE, SIZE)
  // Deliberately a NARROW range against the laminate below (0.42 vs 0.24 of
  // full roughness, not 0.60 vs 0.12). The contrast is what reads as glass, but
  // past a point extra contrast buys no more of that and costs stability: the
  // wider the swing between neighbouring texels, the more a half-resolved edge
  // shimmers when the camera moves.
  rc.fillStyle = '#6b6b6b' // matte: anodized rail
  rc.fillRect(0, 0, SIZE, SIZE)

  const cellW = (SIZE - 2 * RAIL - (COLS - 1) * BAR) / COLS
  const cellH = (SIZE - 2 * RAIL - (ROWS - 1) * BAR) / ROWS

  for (let cx = 0; cx < COLS; cx++) {
    for (let cy = 0; cy < ROWS; cy++) {
      const x0 = RAIL + cx * (cellW + BAR)
      const y0 = RAIL + cy * (cellH + BAR)

      // The laminate. A shallow vertical gradient rather than a flat fill: a
      // module's glass picks up the sky unevenly down its own height, and a
      // dead-flat blue is the other half of why the first version read as
      // cardboard.
      const g = ac.createLinearGradient(x0, y0, x0, y0 + cellH)
      g.addColorStop(0, '#22406e')
      g.addColorStop(0.55, '#16294f')
      g.addColorStop(1, '#1b3560')
      ac.fillStyle = g
      ac.fillRect(x0, y0, cellW, cellH)
      rc.fillStyle = '#3d3d3d' // glossy: glass over cells
      rc.fillRect(x0, y0, cellW, cellH)

      // Cells within the module, and the interconnect dot at each corner. The
      // dots are the detail the reference images actually read by, so they are
      // drawn even though each is barely a pixel on screen — in aggregate they
      // are what stops the module looking like a painted rectangle.
      // Chosen so the cells come out very nearly SQUARE on the finished
      // panel, which they are in reality and which the eye notices. The
      // texture is square and the assembly is not (6.4 x 5.6 m), so equal
      // counts here would stretch every cell by the panel's aspect ratio.
      const CELLS_X = 6
      const CELLS_Y = 5
      const gw = cellW / CELLS_X
      const gh = cellH / CELLS_Y
      ac.strokeStyle = 'rgba(150,175,220,0.26)'
      ac.lineWidth = 2.4
      for (let i = 1; i < CELLS_X; i++) {
        ac.beginPath()
        ac.moveTo(x0 + i * gw, y0)
        ac.lineTo(x0 + i * gw, y0 + cellH)
        ac.stroke()
      }
      for (let j = 1; j < CELLS_Y; j++) {
        ac.beginPath()
        ac.moveTo(x0, y0 + j * gh)
        ac.lineTo(x0 + cellW, y0 + j * gh)
        ac.stroke()
      }
      ac.fillStyle = 'rgba(198,214,238,0.3)'
      for (let i = 0; i <= CELLS_X; i++) {
        for (let j = 0; j <= CELLS_Y; j++) {
          ac.beginPath()
          ac.arc(x0 + i * gw, y0 + j * gh, 2.8, 0, Math.PI * 2)
          ac.fill()
        }
      }
      // A busbar down the middle of each module, brighter than the cell lines.
      ac.strokeStyle = 'rgba(206,220,244,0.32)'
      ac.lineWidth = 3.5
      ac.beginPath()
      ac.moveTo(x0 + cellW / 2, y0)
      ac.lineTo(x0 + cellW / 2, y0 + cellH)
      ac.stroke()
    }
  }

  // Mipmapped and trilinear, explicitly. The cell lines and interconnect dots
  // are near the finest detail this texture can carry, and a whole field of
  // them is usually seen small — sampled without mip selection they alias into
  // a crawling sparkle the moment the camera moves. Anisotropy is what keeps
  // them from smearing to mush at the grazing angles most of the field is
  // seen at, which is the other half of the same problem.
  const albedo = new THREE.CanvasTexture(a)
  albedo.colorSpace = THREE.SRGBColorSpace
  albedo.generateMipmaps = true
  albedo.minFilter = THREE.LinearMipmapLinearFilter
  albedo.magFilter = THREE.LinearFilter
  albedo.anisotropy = 16
  // The roughness map matters MORE than the albedo here, not less. Aliasing a
  // colour makes a speckled colour; aliasing roughness makes whole pixels flip
  // between matte rail and mirror glass frame to frame, which is far louder.
  const rough = new THREE.CanvasTexture(r)
  rough.generateMipmaps = true
  rough.minFilter = THREE.LinearMipmapLinearFilter
  rough.magFilter = THREE.LinearFilter
  rough.anisotropy = 16
  return { albedo, rough }
}

let SOLAR_FACE_MAPS: {
  albedo: THREE.Texture
  rough: THREE.Texture
} | null | undefined

// Built once for the whole farm and shared by every array on it, rather than
// per instance: it is the same hardware forty times over, and one 1024 canvas
// is cheaper than forty of anything.
//
// Deliberately NOT disposed on unmount, which is where this differs from the
// road surface maps in BaseRoads. Those belong to one mesh, so that mesh can
// own them; this one is shared by every array in both fields, so disposing it
// when any single array unmounts would pull the texture out from under all the
// others. It is one texture for the life of the page.
function solarFaceMaps() {
  if (SOLAR_FACE_MAPS === undefined) SOLAR_FACE_MAPS = makeSolarFaceMaps()
  return SOLAR_FACE_MAPS
}

// A single sun-tracking solar array: one framed assembly of modules on a
// torque tube, carried on two raked A-frames.
//
// This is the base's own generation, not any competitor's — see SOLAR_ARRAYS in
// baseplan.ts for where the fields stand and why. Authored in real meters.
//
// AIMED AT THE SUN, and aimed off the one place the sun is written down. The
// assembly's normal is the model's own +X, so the caller turns the whole array
// onto the sun's azimuth by handing SurfaceAnchor the sun vector as `noseAlong`
// (see headingYaw) — which is also what a tracker physically does, and means
// the azimuth is never written down twice. The elevation is applied here, about
// +Z, which carries +X up toward +Y: a positive angle lifts the face off the
// horizon by that much, so passing the sun's own elevation points it at the sun.
// Signs on this were confirmed against the resulting world vector rather than
// reasoned about, per the house rule — negated, the face looks into the ground.
//
// EVERY MEMBER STANDS BEHIND THE FACE, and that is a constraint rather than an
// observation — see solarArrayFrame in groundArray.ts, which is where the layout
// actually lives and which the spec asserts that property against. This only
// draws what that returns.
const SOLAR_RAIL = '#cfd5de' // anodized frame, matching the face map's rail
const SOLAR_STEEL = '#5d636e' // the structure under it
const SOLAR_FOOT = '#a6a298' // a bedded footing pad, same worked regolith as a deck

export function VerticalSolarArray({
  elevRad,
  seed,
}: {
  // Radians the face is lifted off the horizon — the sun's own elevation,
  // passed in rather than imported so the model stays a model.
  elevRad: number
  seed: number
}) {
  const maps = solarFaceMaps()
  const f = solarArrayFrame(elevRad)

  // A degree or so of tracking error, which every array in a real field carries
  // and no two carry identically. Small enough to read as slack in a drive
  // rather than as a fault, and deterministic in the array's own seed so a
  // reload never reshuffles the field.
  const slop = (hash1(seed * 17 + 3) - 0.5) * 0.05

  return (
    <group rotation={[0, slop, 0]}>
      {/* Torque tube, spanning the assembly's width behind its middle. */}
      <mesh position={f.tube} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.11, 0.11, f.tubeSpan, 10]} />
        <meshStandardMaterial
          color={SOLAR_STEEL}
          metalness={0.5}
          roughness={0.5}
        />
      </mesh>

      {/* Two A-frames: a raked back leg and a forward brace to each side of the
          tube, tied at the feet, each foot on a bedded pad. This is the support
          the reference arrays stand on, and unlike a mast it cannot foul the
          face. */}
      {f.legs.map((leg) => (
        <group key={leg.z}>
          <Strut
            from={leg.back}
            to={[f.tube[0], f.tube[1], leg.z]}
            r={0.075}
            color={SOLAR_STEEL}
          />
          <Strut
            from={leg.fore}
            to={[f.tube[0], f.tube[1], leg.z]}
            r={0.065}
            color={SOLAR_STEEL}
          />
          <Strut from={leg.back} to={leg.fore} r={0.045} color={SOLAR_STEEL} />
          {[leg.back, leg.fore].map((foot) => (
            <mesh key={foot[0]} position={[foot[0], -0.08, foot[2]]}>
              <cylinderGeometry args={[0.34, 0.42, 0.3, 10]} />
              <meshStandardMaterial color={SOLAR_FOOT} roughness={0.97} />
            </mesh>
          ))}
        </group>
      ))}

      {/* The assembly. Its parts live in the tilted frame so they stay
          coplanar: a backing tray, then the textured face just clear of it. */}
      <group position={f.centre} rotation={[0, 0, elevRad]}>
        {/* The backing tray sits a clear 5 cm behind the face rather than the
            1 cm it first had. At 1 cm the two surfaces Z-FOUGHT: this scene is
            a globe, so the depth range is enormous relative to a panel and the
            buffer cannot separate two near-coplanar faces a centimeter apart.
            The result was patches of every panel flickering between tray and
            glass as the camera turned, which reads as the material shimmering
            rather than as the depth artifact it actually is. */}
        <mesh position={[-0.1, 0, 0]}>
          <boxGeometry
            args={[0.09, f.halfH * 2 + 0.05, f.halfW * 2 + 0.05]}
          />
          <meshStandardMaterial
            color={SOLAR_RAIL}
            metalness={0.35}
            roughness={0.62}
          />
        </mesh>
        {/* Glass over cells, which is literally what a module is — so the gloss
            is a CLEARCOAT over a dark diffuse base rather than a low roughness
            on the base itself. A metallic near-mirror was tried first and is
            wrong twice over: a solar cell is not a metal, and a near-specular
            surface reflects the environment at a frequency finer than a pixel,
            which the renderer cannot filter and which crawls as the camera
            moves. A clearcoat gives the single crisp highlight that actually
            reads as glass, and leaves the cells' own colour alone underneath.
            The roughness MAP is what carries it: the rails come out matte and
            the laminate glossy, and it is the CONTRAST between the two that the
            eye reads as glass rather than either value on its own. */}
        <mesh position={[0.005, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[f.halfW * 2, f.halfH * 2]} />
          <meshPhysicalMaterial
            map={maps?.albedo ?? null}
            roughnessMap={maps?.rough ?? null}
            color={maps ? '#ffffff' : '#16294f'}
            metalness={0.04}
            roughness={maps ? 1 : 0.22}
            clearcoat={1}
            // NOT the near-mirror 0.045 this started at. That value is exactly
            // the case the comment above warns about and it behaved exactly as
            // warned: a clearcoat that sharp samples the environment at a
            // frequency finer than a pixel, and since the renderer has no way
            // to filter a specular lobe per pixel, the highlight crawled across
            // the field as the camera turned. 0.18 is still plainly glass —
            // the highlight is what sells it, not how tight the highlight is —
            // and it lands on a PMREM mip that is prefiltered enough to hold
            // still.
            clearcoatRoughness={0.18}
            envMapIntensity={1.15}
          />
        </mesh>
      </group>
    </group>
  )
}

function ServiceCanopy() {
  const w = 2.8
  const d = 3.6
  const postH = 2.4
  // Clear of the stalls on both axes: past their front line in Z (see
  // DEPOT_STALL_FRONT_Z) regardless of X, so there is no corner where the
  // canopy's own footprint and a stall's paint overlap.
  const cx = 4.3
  const cz = 2.0
  const corners: [number, number][] = [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [-w / 2, d / 2],
    [w / 2, d / 2],
  ]
  return (
    <group position={[cx, 0, cz]}>
      {corners.map(([dx, dz]) => (
        <mesh key={`${dx}:${dz}`} position={[dx, postH / 2, dz]}>
          <cylinderGeometry args={[0.09, 0.09, postH, 10]} />
          <meshStandardMaterial color={METAL} metalness={0.45} roughness={0.5} />
        </mesh>
      ))}
      {/* Roof, canted a couple degrees the way every open-sided shed on an
          airless site is — there's nothing to shed, but a dead-flat panel
          reads as a rendering primitive rather than a built roof. */}
      <mesh position={[0, postH + 0.12, 0]} rotation={[0.035, 0, 0]}>
        <boxGeometry args={[w + 0.6, 0.12, d + 0.6]} />
        <meshStandardMaterial color={DEPOT_CANOPY} metalness={0.3} roughness={0.55} />
      </mesh>
      <mesh position={[0, postH + 0.04, 0]} rotation={[0.035, 0, 0]}>
        <boxGeometry args={[w + 0.5, 0.02, d + 0.5]} />
        <meshStandardMaterial color={DEPOT_CANOPY_DARK} metalness={0.35} roughness={0.5} />
      </mesh>
      {/* Wheel-service hoist: a beam between the front posts, a drop line,
          and a hook. */}
      <Strut
        from={[-w / 2, postH - 0.05, -d / 2 + 0.5]}
        to={[w / 2, postH - 0.05, -d / 2 + 0.5]}
        r={0.05}
      />
      <Strut
        from={[0, postH - 0.05, -d / 2 + 0.5]}
        to={[0, 1.1, -d / 2 + 0.5]}
        r={0.025}
        color={DARK}
      />
      <mesh position={[0, 1.0, -d / 2 + 0.5]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.09, 0.02, 8, 16]} />
        <meshStandardMaterial color={METAL} metalness={0.6} roughness={0.4} />
      </mesh>
    </group>
  )
}

// A spares/support buggy standing in a bay, nose out toward the aisle —
// `RoverBody` reused exactly as its own comment always intended ("parked in
// the base compound"), just finally given somewhere to stand. Every rover in
// this file drives down its own local +X, so facing that out of the bay
// toward the aisle (+Z from the stall's own center) is a yaw of -90°.
function DepotSupportRover({ x }: { x: number }) {
  return (
    <group
      position={[x, 0, DEPOT_STALL_CENTER_Z]}
      rotation={[0, -Math.PI / 2, 0]}
      scale={2.8}
    >
      <RoverBody accent={DEPOT_NEUTRAL} />
    </group>
  )
}

// The un-paved counterpart to an occupied bay: a pair of faint wheel ruts
// running from the empty stall out through the aisle, the visible trace of
// the unit that left it to go drive its lap. Two strips at roughly an LTV's
// track gauge, not one wide smear — a single mark reads as a stain, a pair
// reads as tires.
function TreadTracks({ x }: { x: number }) {
  const gauge = 1.3
  const zFrom = DEPOT_STALL_BACK_Z + 1.2
  const zTo = DEPOT_HALF_D - 0.3
  const len = zTo - zFrom
  const cz = (zFrom + zTo) / 2
  return (
    <group position={[x, 0.012, 0]}>
      {[-gauge / 2, gauge / 2].map((dx) => (
        <mesh key={dx} position={[dx, 0, cz]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.22, len]} />
          <meshStandardMaterial
            color={DEPOT_CURB}
            roughness={1}
            transparent
            opacity={0.55}
          />
        </mesh>
      ))}
    </group>
  )
}

// A recharge/propellant station — the depot's answer to a terrestrial gas
// station, sized for LTV-class hardware rather than cars. Two islands under
// one canopy, larger than `ServiceCanopy` (that one shelters a single
// wheel-hoist; this is the yard's primary built structure) so the two never
// compete for which one reads as the depot's main feature. Each island's
// pump head is deliberately ambiguous between a high-current connector and
// a cryogenic nozzle — a future competitor's hardware could plausibly be
// either — fed from a pair of upright tanks at one end via visible piping,
// so the station reads as actually supplied rather than a prop with nothing
// behind it.
const GAS_CANOPY = '#d6d9de'
const GAS_CANOPY_DARK = '#888e9a'
const GAS_ISLAND = '#5f5c53' // matches DEPOT_CURB — a raised island is poured the same as a curb
const GAS_TANK_BODY = '#b9bdc3'
const GAS_TANK_BAND = '#c0402e' // hazard band — pressurized/cryogenic contents

// One pump: a post with a display readout, a nozzle racked in its holster on
// a coiled hose, standing on a raised island rather than flush with the
// apron — the one thing that unmistakably reads as "pump" rather than
// "bollard" is the hose actually running somewhere.
function GasPumpIsland({ x, accent }: { x: number; accent: string }) {
  const islandW = 0.7
  const islandD = 1.3
  const postH = 1.05
  return (
    <group position={[x, 0, 0]}>
      <mesh position={[0, 0.06, 0]}>
        <boxGeometry args={[islandW, 0.12, islandD]} />
        <meshStandardMaterial color={GAS_ISLAND} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.12 + postH / 2, 0]}>
        <boxGeometry args={[0.28, postH, 0.22]} />
        <meshStandardMaterial color={METAL} metalness={0.4} roughness={0.5} />
      </mesh>
      {/* Readout — a glowing panel rather than literal digits, same
          shorthand as a beacon's own reticle: legible as instrumentation at
          the distance this scene is ever viewed from. */}
      <mesh position={[0, 0.12 + postH * 0.72, 0.112]}>
        <planeGeometry args={[0.16, 0.1]} />
        <meshStandardMaterial
          color={accent}
          emissive={accent}
          emissiveIntensity={1.6}
          toneMapped={false}
        />
      </mesh>
      {/* Nozzle holster + coiled hose, racked rather than lying loose — the
          detail that tells a pump from a charging bollard. */}
      <mesh position={[0.16, 0.12 + postH * 0.4, 0.1]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.09, 0.028, 8, 16]} />
        <meshStandardMaterial color={REEL_CABLE} roughness={0.85} />
      </mesh>
      <mesh
        position={[0.16, 0.12 + postH * 0.22, 0.1]}
        rotation={[0, 0, Math.PI / 2]}
      >
        <cylinderGeometry args={[0.03, 0.035, 0.16, 8]} />
        <meshStandardMaterial color={DARK} roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.12 + postH + 0.02, 0]}>
        <sphereGeometry args={[0.045, 10, 10]} />
        <meshStandardMaterial
          color={accent}
          emissive={accent}
          emissiveIntensity={1.4}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}

// The canopy overhead — wider and taller than `ServiceCanopy`'s wheel-hoist
// shed, with recessed under-canopy lighting rather than one bare roof, since
// this is meant to read as the depot's principal built structure.
function GasStationCanopy() {
  const w = 3.4
  const d = 2.8
  const postH = 2.6
  const corners: [number, number][] = [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [-w / 2, d / 2],
    [w / 2, d / 2],
  ]
  return (
    <group>
      {corners.map(([dx, dz]) => (
        <mesh key={`${dx}:${dz}`} position={[dx, postH / 2, dz]}>
          <cylinderGeometry args={[0.1, 0.1, postH, 10]} />
          <meshStandardMaterial color={METAL} metalness={0.45} roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, postH + 0.12, 0]}>
        <boxGeometry args={[w + 0.6, 0.14, d + 0.6]} />
        <meshStandardMaterial color={GAS_CANOPY} metalness={0.3} roughness={0.5} />
      </mesh>
      <mesh position={[0, postH + 0.03, 0]}>
        <boxGeometry args={[w + 0.5, 0.02, d + 0.5]} />
        <meshStandardMaterial color={GAS_CANOPY_DARK} metalness={0.35} roughness={0.5} />
      </mesh>
      {/* Recessed lighting: a row of small emissive rectangles set into the
          underside rather than one bare panel — what actually illuminates a
          canopy's own islands after dark. */}
      {[-1, 1].map((s) =>
        [-0.9, 0.9].map((dz) => (
          <mesh
            key={`${s}:${dz}`}
            position={[s * 1.1, postH - 0.02, dz]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <planeGeometry args={[0.4, 0.14]} />
            <meshStandardMaterial
              color="#eef2ff"
              emissive="#dfe6ff"
              emissiveIntensity={1.2}
              toneMapped={false}
            />
          </mesh>
        ))
      )}
    </group>
  )
}

// An upright resupply tank, banded for pressurized/cryogenic contents and
// standing on short legs rather than resting flush — a fitting real
// pump-station tankage would keep off bare regolith to inspect its own
// underside.
function PropellantTank({ x, z }: { x: number; z: number }) {
  const r = 0.26
  const h = 1.5
  return (
    <group position={[x, 0, z]}>
      {[-1, 1].map((s) =>
        [-1, 1].map((t) => (
          <mesh
            key={`${s}:${t}`}
            position={[s * r * 0.7, 0.09, t * r * 0.7]}
          >
            <cylinderGeometry args={[0.02, 0.02, 0.18, 6]} />
            <meshStandardMaterial color={METAL} metalness={0.5} roughness={0.4} />
          </mesh>
        ))
      )}
      <mesh position={[0, 0.18 + h / 2, 0]}>
        <cylinderGeometry args={[r, r, h, 18]} />
        <meshStandardMaterial color={GAS_TANK_BODY} metalness={0.3} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.18 + h * 0.62, 0]}>
        <cylinderGeometry args={[r * 1.01, r * 1.01, h * 0.16, 18]} />
        <meshStandardMaterial color={GAS_TANK_BAND} roughness={0.6} />
      </mesh>
      {/* Domed cap, its equator flush with the cylinder's own top rim rather
          than floating above it. */}
      <mesh position={[0, 0.18 + h, 0]}>
        <sphereGeometry args={[r, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={GAS_TANK_BODY} metalness={0.3} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.18 + h + r + 0.05, 0]}>
        <cylinderGeometry args={[0.04, 0.045, 0.1, 10]} />
        <meshStandardMaterial color={METAL} metalness={0.55} roughness={0.4} />
      </mesh>
      {/* Pressure gauge, face-out toward the aisle. */}
      <mesh position={[0, 0.18 + h * 0.75, r + 0.005]} rotation={[0, 0, 0]}>
        <circleGeometry args={[0.045, 14]} />
        <meshStandardMaterial color={DARK} roughness={0.5} />
      </mesh>
    </group>
  )
}

// A pylon sign at the station's approach corner — the one piece of signage
// on the whole lot, an emissive panel rather than legible text (see
// `GasPumpIsland`'s own readout for the same shorthand), lit the district's
// accent so it reads as the same infrastructure the charge bollards and
// yard lights already tie to whichever team the map currently favors. Faces
// stay on local ±Z with no extra rotation, since the station itself is
// authored front-on-+Z (see `RoverGasStation`) and a pylon at the front
// corner is meant to read from the branch the whole lot fronts.
function StationSign({ accent }: { accent: string }) {
  const h = 2.8
  return (
    <group>
      <mesh position={[0, h / 2, 0]}>
        <cylinderGeometry args={[0.06, 0.07, h, 10]} />
        <meshStandardMaterial color={METAL} metalness={0.5} roughness={0.45} />
      </mesh>
      <mesh position={[0, h + 0.26, 0]}>
        <boxGeometry args={[0.06, 0.52, 0.72]} />
        <meshStandardMaterial color={DARK} roughness={0.6} />
      </mesh>
      <mesh position={[0.032, h + 0.26, 0]}>
        <planeGeometry args={[0.46, 0.44]} />
        <meshStandardMaterial
          color={accent}
          emissive={accent}
          emissiveIntensity={1.8}
          toneMapped={false}
        />
      </mesh>
      <mesh position={[-0.032, h + 0.26, 0]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.46, 0.44]} />
        <meshStandardMaterial
          color={accent}
          emissive={accent}
          emissiveIntensity={1.8}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}

// A short reflective corner bollard — the plain safety marking a forecourt's
// own approach corners get, distinct from `ChargeBollard`'s glowing accent
// cap (that one marks a bay's charge point; this just marks apron geometry
// at night).
function CornerBollard() {
  return (
    <group>
      <mesh position={[0, 0.28, 0]}>
        <cylinderGeometry args={[0.055, 0.065, 0.56, 10]} />
        <meshStandardMaterial color="#c0402e" roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.4, 0]}>
        <cylinderGeometry args={[0.058, 0.058, 0.06, 10]} />
        <meshStandardMaterial color="#eef2ff" roughness={0.5} />
      </mesh>
    </group>
  )
}

// The attendant's booth — a small pressurized enclosure rather than an open
// kiosk (nothing on an airless site is unsealed), with a window, a door
// outline, and a stub antenna, standing at the back corner clear of both
// islands. What tells this forecourt apart from a bare pair of pumps: a
// real gas station's whole reason to have staff on site.
function AttendantBooth() {
  const w = 1.6
  const d = 1.6
  const wallH = 2.0
  return (
    <group>
      <mesh position={[0, wallH / 2, 0]}>
        <boxGeometry args={[w, wallH, d]} />
        <meshStandardMaterial color="#d8dadd" roughness={0.6} />
      </mesh>
      {/* Roof, canted like every open-air shed on this base. */}
      <mesh position={[0, wallH + 0.08, 0]} rotation={[0.04, 0, 0.03]}>
        <boxGeometry args={[w + 0.3, 0.14, d + 0.3]} />
        <meshStandardMaterial color={GAS_CANOPY_DARK} metalness={0.3} roughness={0.5} />
      </mesh>
      {/* Window, facing the forecourt (+Z). */}
      <mesh position={[0, wallH * 0.62, d / 2 + 0.01]}>
        <planeGeometry args={[0.9, 0.55]} />
        <meshStandardMaterial
          color="#dfe6ff"
          emissive="#aebdf2"
          emissiveIntensity={0.5}
          roughness={0.25}
          metalness={0.1}
        />
      </mesh>
      <mesh position={[0, wallH * 0.62, d / 2 + 0.015]}>
        <boxGeometry args={[0.94, 0.6, 0.02]} />
        <meshStandardMaterial color={DARK} roughness={0.6} wireframe />
      </mesh>
      {/* Door, on the side facing the booth's own approach path. */}
      <mesh position={[w / 2 + 0.005, 0.85, 0]}>
        <boxGeometry args={[0.03, 1.7, 0.7]} />
        <meshStandardMaterial color={GAS_CANOPY_DARK} metalness={0.3} roughness={0.55} />
      </mesh>
      {/* Stub antenna. */}
      <mesh position={[-w / 2 + 0.2, wallH + 0.2, -d / 2 + 0.2]}>
        <cylinderGeometry args={[0.015, 0.02, 0.7, 8]} />
        <meshStandardMaterial color={METAL} metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[-w / 2 + 0.2, wallH + 0.56, -d / 2 + 0.2]}>
        <sphereGeometry args={[0.03, 8, 8]} />
        <meshStandardMaterial
          color="#eef2ff"
          emissive="#eef2ff"
          emissiveIntensity={1}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}

// A short dashed lane running along Z, guiding the eye (there is no traffic
// AI to guide) from the forecourt's own entrance in toward a pump island —
// the one detail that makes an apron read as a place vehicles actually
// approach in a line rather than park wherever.
function LaneDashes({ x, zFrom, zTo }: { x: number; zFrom: number; zTo: number }) {
  const dashLen = 0.5
  const gap = 0.4
  const dashes: number[] = []
  for (let z = zFrom; z < zTo; z += dashLen + gap) dashes.push(z + dashLen / 2)
  return (
    <group position={[x, 0.014, 0]}>
      {dashes.map((z, i) => (
        <mesh key={i} position={[0, 0, z]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.14, dashLen]} />
          <meshStandardMaterial color={DEPOT_STRIPE} roughness={0.85} />
        </mesh>
      ))}
    </group>
  )
}

// A stepped, outward-flaring skirt of graded fill under a rigid apron — the
// same fix `LandingPad`'s own cone-frustum skirt exists for (see its
// comment there), adapted for a rectangular footprint. A single
// vertical-walled box reads as a slab standing PROUD of the ground the
// instant the seat point (the highest ground under the footprint) sits above the surrounding regolith on any side,
// which on this ridge's terrain was often enough to make the whole apron
// look like it was floating on a plinth rather than resting on it.
// Terracing it instead — each course a little lower and a little wider than
// the one above, the same "coursed" language `LandingPad`'s own build-up
// uses — means there is no single hard vertical edge for a slope mismatch
// to expose: whichever course the true ground surface actually intersects,
// everything below it is already buried and everything above it reads as a
// deliberate stepped foundation rather than a hovering box. Four courses
// reach 3.6 m down and flare 2.8 m out from the apron's own edge, roughly
// double the straight box this replaced on both counts.
function TerracedSkirt({
  halfW,
  halfD,
  steps = 4,
  stepDepth = 0.9,
  stepOut = 0.7,
}: {
  halfW: number
  halfD: number
  steps?: number
  stepDepth?: number
  stepOut?: number
}) {
  return (
    <group>
      {Array.from({ length: steps }, (_, i) => {
        const w = (halfW + stepOut * (i + 1)) * 2
        const d = (halfD + stepOut * (i + 1)) * 2
        // A hair taller than the nominal spacing, so consecutive courses
        // overlap slightly rather than leaving a seam between them.
        const h = stepDepth + 0.06
        const y = 0.03 - stepDepth * (i + 0.5)
        return (
          <mesh key={i} position={[0, y, 0]}>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial color={PAD_SURFACE} roughness={0.99} />
          </mesh>
        )
      })}
    </group>
  )
}

// Half-extents of the station's own forecourt apron, in meters. Was exported so
// MarkerLayer could derive this lot's footprint radius and setback from it;
// nothing places the station any more (see the section note above).
export const GAS_STATION_HALF_W = 5.0
export const GAS_STATION_HALF_D = 4.4

// ---------------------------------------------------------------------------
// Rover gas/recharge station — a second, freestanding piece of shared rover
// infrastructure, not a room tacked onto `RoverDepotYard`
// ---------------------------------------------------------------------------
//
// The depot yard is a parking apron; this is what refuels or recharges a
// unit before or after that, and a real forecourt is its own lot with its
// own frontage, not a corner of somebody else's — which is why this stood on
// the OPPOSITE side of the depot branch from `RoverDepotYard`, the two facing
// each other across the one straight road they both fronted rather than
// sharing a single footprint. Same authoring convention as the depot yard: real meters, open
// (forecourt) side on local +Z, no `PROJECT_SIZE_M` entry since this isn't a
// competitor's model.
export function RoverGasStation({ accent }: { accent: string }) {
  // Tank positions, back-left, clear of the canopy's own roof (X down to
  // -2.4) by 1.2 m and of the apron's own edge (X = -4.8) by ~1 m.
  const tankA: [number, number] = [-3.6, -1.9]
  const tankB: [number, number] = [-3.6, -0.6]
  return (
    <group>
      {/* Terraced skirt — see `TerracedSkirt`'s own comment on why a rigid
          apron needs one graded down rather than resting on a hard edge. */}
      <TerracedSkirt halfW={GAS_STATION_HALF_W} halfD={GAS_STATION_HALF_D} />

      {/* Apron */}
      <mesh position={[0, 0.02, 0]}>
        <boxGeometry args={[GAS_STATION_HALF_W * 2, 0.04, GAS_STATION_HALF_D * 2]} />
        <meshStandardMaterial color={PAD_SURFACE} roughness={0.96} />
      </mesh>

      {/* Curb */}
      {(
        [
          [GAS_STATION_HALF_W * 2 + 0.3, 0.18, 0, -GAS_STATION_HALF_D - 0.06],
          [GAS_STATION_HALF_W * 2 + 0.3, 0.18, 0, GAS_STATION_HALF_D + 0.06],
          [0.18, GAS_STATION_HALF_D * 2, -GAS_STATION_HALF_W - 0.06, 0],
          [0.18, GAS_STATION_HALF_D * 2, GAS_STATION_HALF_W + 0.06, 0],
        ] as [number, number, number, number][]
      ).map(([w, d, x, z], i) => (
        <mesh key={i} position={[x, 0.05, z]}>
          <boxGeometry args={[w, 0.1, d]} />
          <meshStandardMaterial color={DEPOT_CURB} roughness={0.9} />
        </mesh>
      ))}

      {/* Canopy over its two islands, set back slightly from the forecourt's
          own entrance so the approach lanes have somewhere to run. */}
      <group position={[0, 0, -0.4]}>
        <GasStationCanopy />
        <GasPumpIsland x={-1.05} accent={accent} />
        <GasPumpIsland x={1.05} accent={accent} />
      </group>

      {/* Approach lanes, from the apron's own front edge in to each island. */}
      <LaneDashes x={-1.05} zFrom={0.4} zTo={GAS_STATION_HALF_D - 0.3} />
      <LaneDashes x={1.05} zFrom={0.4} zTo={GAS_STATION_HALF_D - 0.3} />

      {/* Tanks feeding the islands by visible piping. */}
      <PropellantTank x={tankA[0]} z={tankA[1]} />
      <PropellantTank x={tankB[0]} z={tankB[1]} />
      <Strut from={[tankA[0], 0.3, tankA[1]]} to={[-1.05, 0.15, -0.9]} r={0.03} />
      <Strut from={[tankB[0], 0.3, tankB[1]]} to={[1.05, 0.15, -0.9]} r={0.03} />

      {/* Attendant's booth, back-right, and a little supply clutter beside
          it — the reel and crate reused straight from the shared prop
          library rather than one-off geometry. Set well clear of the
          canopy's own roof corner (X to 2.4, Z to -2.4). */}
      <group position={[3.8, 0, -3.2]} rotation={[0, Math.PI, 0]}>
        <AttendantBooth />
      </group>
      <group position={[3.5, 0, -1.3]} rotation={[0, 0.4, 0]}>
        <CableReel />
      </group>
      <group position={[1.9, 0, -3.7]} rotation={[0, -0.5, 0]}>
        <CargoCrate variant="small" seed={71} />
      </group>

      {/* Pylon sign at the front-left corner, facing the forecourt's own
          entrance. */}
      <group position={[-3.6, 0, 3.3]}>
        <StationSign accent={accent} />
      </group>

      {/* Corner bollards marking the entrance. */}
      <group position={[-4.3, 0, 3.7]}>
        <CornerBollard />
      </group>
      <group position={[4.3, 0, 3.7]}>
        <CornerBollard />
      </group>

      {/* The attendant on shift, patrolling a loop bounded to the booth end
          of the forecourt — the same PatrollingAstronaut convention as
          every other staffed site, with its own seed so it never
          synchronizes with RoverDepotYard's own mechanic. */}
      <PatrollingAstronaut center={[2.6, -2.0]} radius={1.0} seed={77} accent={accent} />
    </group>
  )
}

export function RoverDepotYard({ accent }: { accent: string }) {
  return (
    <group>
      {/* Terraced skirt: MarkerLayer seats this yard on the HIGHEST ground
          under its own footprint (a rigid apron cannot sink into a slope),
          which is what stops the uphill edge
          burying itself but leaves the downhill edge standing clear of the
          regolith. See `TerracedSkirt`'s own comment for why this is
          stepped and flared rather than a single vertical-walled block. */}
      <TerracedSkirt halfW={DEPOT_HALF_W} halfD={DEPOT_HALF_D} />

      {/* Apron */}
      <mesh position={[0, 0.02, 0]}>
        <boxGeometry args={[DEPOT_HALF_W * 2, 0.04, DEPOT_HALF_D * 2]} />
        <meshStandardMaterial color={PAD_SURFACE} roughness={0.96} />
      </mesh>

      {/* Curb — a thin darker border reads the apron as a built, edged
          surface rather than a patch of unusually flat regolith. */}
      {(
        [
          [DEPOT_HALF_W * 2 + 0.3, 0.18, 0, -DEPOT_HALF_D - 0.06],
          [DEPOT_HALF_W * 2 + 0.3, 0.18, 0, DEPOT_HALF_D + 0.06],
          [0.18, DEPOT_HALF_D * 2, -DEPOT_HALF_W - 0.06, 0],
          [0.18, DEPOT_HALF_D * 2, DEPOT_HALF_W + 0.06, 0],
        ] as [number, number, number, number][]
      ).map(([w, d, x, z], i) => (
        <mesh key={i} position={[x, 0.05, z]}>
          <boxGeometry args={[w, 0.1, d]} />
          <meshStandardMaterial color={DEPOT_CURB} roughness={0.9} />
        </mesh>
      ))}

      {DEPOT_STALL_X.map((x, i) => {
        const occupied = DEPOT_OCCUPIED.includes(i)
        return (
          <group key={x}>
            <ParkingStall x={x} />
            <group position={[x, 0, DEPOT_STALL_FRONT_Z + 0.45]}>
              <ChargeBollard accent={accent} />
            </group>
            {occupied ? <DepotSupportRover x={x} /> : <TreadTracks x={x} />}
          </group>
        )
      })}

      <ServiceCanopy />
      <group position={[2.9, 0, 3.1]} rotation={[0, 0.5, 0]}>
        <CableReel />
      </group>
      <group position={[5.6, 0, 3.3]} rotation={[0, -0.6, 0]}>
        <CargoPallet hard seed={41} />
      </group>

      <group position={[-DEPOT_HALF_W + 0.9, 0, DEPOT_HALF_D - 0.9]}>
        <DepotLightMast accent={accent} poolRadiusM={3.6} />
      </group>
      <group
        position={[DEPOT_HALF_W - 0.9, 0, DEPOT_HALF_D - 0.9]}
        rotation={[0, Math.PI, 0]}
      >
        <DepotLightMast accent={accent} poolRadiusM={3.6} />
      </group>

      {/* A mechanic making rounds of the bay rather than standing frozen at
          one panel — the same PatrollingAstronaut every other staffed site
          uses, bounded to the canopy end of the lot so its loop never
          crosses the stalls. */}
      <PatrollingAstronaut center={[4.3, 2.0]} radius={1.1} seed={42} accent={accent} />
    </group>
  )
}

// ---------------------------------------------------------------------------
// Lunar relay satellite — the only hardware on this map that is not on ground
// ---------------------------------------------------------------------------

// Tip to tip across the deployed wings, which is the satellite's largest
// dimension by a factor of six and therefore the one TYPE_SIZE_M measures.
export const RELAY_SPAN_M = TYPE_SIZE_M.orbital ?? 20
// Local units per METER, as in every surface installation: the satellite is
// authored in real meters and scaled by this, which exactly cancels the
// model-size normalization.
const SAT_M = UNIT_MAX_DIM / RELAY_SPAN_M
// World scale for a satellite, for the sky layer that stations them.
export const RELAY_SCALE = (RELAY_SPAN_M * M_TO_UNITS) / UNIT_MAX_DIM

const SAT_MLI = '#eef0f4' // blanketed bus — the brightest thing in the sky
const SAT_SHADE = '#a8aeb8' // undersides, and panels turned off the sun
const SAT_TRIM = '#565c66' // frames, gimbals, booms
const SAT_FOIL = '#c9a94f' // gold MLI over the feeds and the engine bay
const SAT_REFLECT = '#f4f6f9' // dish face, brighter again than the bus

// The bus, in meters. A relay bus is small — this is a 3 m box — and the wings
// are enormous next to it, which is most of why a satellite reads as a
// satellite rather than as a module that happens to be off the ground.
const SAT_BUS_W = 2.4 // across the wing axis (X)
const SAT_BUS_D = 2.2
const SAT_BUS_H = 3.0

// Wings. Four panels a side off a yoke, which with the bus makes the 20 m span.
const SAT_YOKE = 1.2
const SAT_PANEL_L = 1.9 // along the wing axis
const SAT_PANEL_H = 1.7
const SAT_PANELS = 4
const SAT_WING_ROOT = SAT_BUS_W / 2 + SAT_YOKE

// The high-gain dish points at EARTH, and from 89°S the Earth sits within a few
// degrees of the horizon — so the dish axis is very nearly HORIZONTAL, tilted
// up by a hair. This is the single most important fact about the model: a relay
// with its big dish aimed straight down at the base would be aiming it at the
// one customer that does not need it. The base is served by the nadir horn
// underneath, which is small because a few hundred km is a short link.
const SAT_DISH_D = 2.6 // aperture
const SAT_DISH_THETA = 0.96 // rim half-angle of the reflector cap, radians
const SAT_DISH_R = SAT_DISH_D / 2 / Math.sin(SAT_DISH_THETA) // sphere radius
const SAT_DISH_DEPTH = SAT_DISH_R * (1 - Math.cos(SAT_DISH_THETA))
const SAT_DISH_FOCUS = SAT_DISH_R / 2 // where the feed goes, ~R/2 for a cap
// Radians UP off horizontal, toward an Earth that librates a few degrees either
// side of the horizon from 89°S. Applied negated: a positive rotation about the
// local X carries +Z toward -Y, so using it as written aims the dish 8° into the
// regolith — at the one customer the high-gain link is not for.
//
// Exported: EarthGlobe.tsx reuses this exact figure for the fixed backdrop
// Earth's own elevation (see capLocalDirection there), rather than picking an
// independent number — the dish and the planet it points at should agree on
// where "up" is.
export const SAT_DISH_EL = 0.14
// Yawed off the panels' axis so the reflector is never seen exactly face-on: a
// dish square to the eye is a disc, and a disc is not a dish.
const SAT_DISH_YAW = -0.7

// The omni whip, which is what carries telemetry when the dish is off target.
// Tall and thin, and the reason the silhouette reads as a spacecraft from a
// distance at which the wings have gone to a line.
const SAT_MAST_H = 4.5

// One rigid panel of a wing: cells, frame, and the hinge line to its neighbour.
function RelayPanel({ x }: { x: number }) {
  return (
    <group position={[x, 0, 0]}>
      <mesh>
        <boxGeometry args={[SAT_PANEL_L, SAT_PANEL_H, 0.05]} />
        <meshStandardMaterial color={PANEL} roughness={0.4} metalness={0.18} />
      </mesh>
      {/* Cell strings, standing proud of the face. Coplanar detail strobes as
          the camera moves, which is why every panel on this base is built the
          same way. */}
      {Array.from({ length: 3 }, (_, i) => (
        <mesh
          key={i}
          position={[SAT_PANEL_L * ((i + 1) / 4 - 0.5), 0, 0.04]}
        >
          <boxGeometry args={[0.04, SAT_PANEL_H - 0.1, 0.02]} />
          <meshStandardMaterial color={PANEL_EDGE} roughness={0.5} metalness={0.3} />
        </mesh>
      ))}
      {/* Frame: top and bottom rails, and the hinge stub outboard */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, (s * SAT_PANEL_H) / 2, 0]}>
          <boxGeometry args={[SAT_PANEL_L, 0.07, 0.09]} />
          <meshStandardMaterial color={SAT_SHADE} roughness={0.5} metalness={0.4} />
        </mesh>
      ))}
      <mesh position={[SAT_PANEL_L / 2, 0, 0]}>
        <cylinderGeometry args={[0.05, 0.05, SAT_PANEL_H * 0.8, 8]} />
        <meshStandardMaterial color={SAT_TRIM} roughness={0.5} metalness={0.45} />
      </mesh>
    </group>
  )
}

// One wing: the drive that turns it, the yoke out to the hinge, and the panels.
function RelayWing({ side }: { side: 1 | -1 }) {
  return (
    <group scale={[side, 1, 1]}>
      {/* Solar array drive. The wings turn about the wing AXIS to keep the
          cells on a sun that circles the horizon — which is also why the panel
          faces stand vertical rather than lying flat. */}
      <mesh position={[SAT_BUS_W / 2 + 0.15, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.32, 0.32, 0.3, 16]} />
        <meshStandardMaterial color={SAT_TRIM} roughness={0.5} metalness={0.5} />
      </mesh>
      <mesh
        position={[SAT_BUS_W / 2 + SAT_YOKE / 2, 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
      >
        <cylinderGeometry args={[0.11, 0.11, SAT_YOKE, 10]} />
        <meshStandardMaterial color={SAT_SHADE} roughness={0.55} metalness={0.4} />
      </mesh>
      {Array.from({ length: SAT_PANELS }, (_, i) => (
        <RelayPanel key={i} x={SAT_WING_ROOT + SAT_PANEL_L * (i + 0.5)} />
      ))}
    </group>
  )
}

// The Earth link: a two-axis gimbal, the reflector, and a feed on a tripod at
// the focus. The tripod is worth the four extra meshes — it is the detail that
// says "antenna" rather than "bowl", and it is unmistakable in every photograph
// of one of these.
function RelayDish({ accent }: { accent: string }) {
  const rimR = SAT_DISH_D / 2
  return (
    <group>
      {/* Gimbal: azimuth ring on the bus, elevation trunnion above it */}
      <mesh position={[0, 0, 0.18]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.3, 0.34, 0.36, 14]} />
        <meshStandardMaterial color={SAT_TRIM} roughness={0.5} metalness={0.5} />
      </mesh>
      <mesh position={[0, 0, 0.42]}>
        <sphereGeometry args={[0.22, 12, 10]} />
        <meshStandardMaterial color={SAT_SHADE} roughness={0.5} metalness={0.45} />
      </mesh>

      <group position={[0, 0, 0.42]} rotation={[-SAT_DISH_EL, 0, 0]}>
        {/* Reflector. Sunk so its VERTEX sits at the boom head — a cap placed
            by its sphere centre floats a whole radius off the mount. */}
        <mesh position={[0, 0, SAT_DISH_R]} rotation={[-Math.PI / 2, 0, 0]}>
          <sphereGeometry
            args={[SAT_DISH_R, 28, 16, 0, Math.PI * 2, 0, SAT_DISH_THETA]}
          />
          <meshStandardMaterial
            color={SAT_REFLECT}
            side={THREE.DoubleSide}
            roughness={0.32}
            metalness={0.3}
          />
        </mesh>
        {/* Rim hoop, at the aperture plane */}
        <mesh position={[0, 0, SAT_DISH_DEPTH]}>
          <torusGeometry args={[rimR, 0.045, 8, 40]} />
          <meshStandardMaterial color={SAT_SHADE} roughness={0.45} metalness={0.5} />
        </mesh>
        {/* Feed at the focus, on its tripod */}
        {[0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map((a) => (
          <Strut
            key={a}
            from={[
              Math.cos(a) * rimR * 0.86,
              Math.sin(a) * rimR * 0.86,
              SAT_DISH_DEPTH * 0.72,
            ]}
            to={[0, 0, SAT_DISH_FOCUS]}
            r={0.03}
            color={SAT_TRIM}
          />
        ))}
        <mesh position={[0, 0, SAT_DISH_FOCUS + 0.06]}>
          <cylinderGeometry args={[0.13, 0.17, 0.3, 12]} />
          <meshStandardMaterial color={SAT_FOIL} roughness={0.4} metalness={0.6} />
        </mesh>
        {/* Boresight marker in the operator's colour, so the aim point reads */}
        <mesh position={[0, 0, SAT_DISH_FOCUS + 0.24]}>
          <sphereGeometry args={[0.075, 10, 10]} />
          <meshStandardMaterial
            color={accent}
            emissive={accent}
            emissiveIntensity={1.4}
            toneMapped={false}
          />
        </mesh>
      </group>
    </group>
  )
}

// A commercial relay in lunar orbit: Intuitive Machines' answer to the Near
// Space Network contract, and the one competitor on this map whose hardware
// never touches regolith.
//
// Authored about the BUS CENTRE rather than seated on a ground plane like every
// other model here — there is no ground to seat it on, and the sky layer wants
// to station the satellite's middle at an altitude, not its underside.
export function RelaySat({ accent }: { accent: string }) {
  const halfH = SAT_BUS_H / 2
  return (
    <group scale={SAT_M}>
      {/* Bus */}
      <mesh>
        <boxGeometry args={[SAT_BUS_W, SAT_BUS_H, SAT_BUS_D]} />
        <meshStandardMaterial color={SAT_MLI} roughness={0.62} metalness={0.24} />
      </mesh>
      {/* Blanket seams. A bus this bright is a white box without them. */}
      {[-0.85, 0, 0.85].map((y) => (
        <mesh key={y} position={[0, y, 0]}>
          <boxGeometry args={[SAT_BUS_W + 0.04, 0.07, SAT_BUS_D + 0.04]} />
          <meshStandardMaterial color={SAT_SHADE} roughness={0.7} metalness={0.2} />
        </mesh>
      ))}
      {/* Corner posts */}
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <mesh
            key={`${sx}:${sz}`}
            position={[(sx * SAT_BUS_W) / 2, 0, (sz * SAT_BUS_D) / 2]}
          >
            <boxGeometry args={[0.1, SAT_BUS_H, 0.1]} />
            <meshStandardMaterial color={SAT_TRIM} roughness={0.55} metalness={0.45} />
          </mesh>
        ))
      )}
      {/* Avionics and transponder boxes down the shaded flank */}
      {[-0.8, 0.25, 1.1].map((y, i) => (
        <mesh key={y} position={[0, y, -SAT_BUS_D / 2 - 0.13]}>
          <boxGeometry args={[1.5 - i * 0.25, 0.5, 0.26]} />
          <meshStandardMaterial color={SAT_TRIM} roughness={0.6} metalness={0.4} />
        </mesh>
      ))}
      {/* Gold MLI over the propulsion bay at the base */}
      <mesh position={[0, -halfH + 0.28, 0]}>
        <boxGeometry args={[SAT_BUS_W + 0.06, 0.56, SAT_BUS_D + 0.06]} />
        <meshStandardMaterial
          color={SAT_FOIL}
          roughness={0.42}
          metalness={0.62}
          emissive={SAT_FOIL}
          emissiveIntensity={0.12}
        />
      </mesh>

      <RelayWing side={1} />
      <RelayWing side={-1} />

      {/* Earth link, off the sunward face at mid-height (see SAT_DISH_EL) */}
      <group
        position={[0.1, 0.35, SAT_BUS_D / 2]}
        rotation={[0, SAT_DISH_YAW, 0]}
      >
        <RelayDish accent={accent} />
      </group>

      {/* Crosslink dish — small, and aimed along the constellation at the next
          satellite rather than at anything on the ground. */}
      <group position={[-0.7, halfH + 0.1, -0.4]} rotation={[-0.5, 1.2, 0]}>
        <mesh position={[0, 0.18, 0]}>
          <cylinderGeometry args={[0.07, 0.09, 0.36, 10]} />
          <meshStandardMaterial color={SAT_TRIM} roughness={0.5} metalness={0.5} />
        </mesh>
        <mesh position={[0, 0.4, 0]} rotation={[-Math.PI / 2.6, 0, 0]}>
          <sphereGeometry args={[0.42, 18, 10, 0, Math.PI * 2, 0, 0.95]} />
          <meshStandardMaterial
            color={SAT_REFLECT}
            side={THREE.DoubleSide}
            roughness={0.35}
            metalness={0.3}
          />
        </mesh>
      </group>

      {/* Omni whip (see SAT_MAST_H) */}
      <mesh position={[0.75, halfH + 0.1, 0.45]}>
        <cylinderGeometry args={[0.1, 0.13, 0.2, 10]} />
        <meshStandardMaterial color={SAT_TRIM} roughness={0.55} metalness={0.45} />
      </mesh>
      <mesh position={[0.75, halfH + 0.2 + SAT_MAST_H / 2, 0.45]}>
        <cylinderGeometry args={[0.022, 0.04, SAT_MAST_H, 8]} />
        <meshStandardMaterial color={SAT_SHADE} roughness={0.45} metalness={0.55} />
      </mesh>

      {/* Star trackers and sun sensors on the top deck */}
      {[
        [-0.75, 0.55],
        [0.15, -0.55],
      ].map(([x, z]) => (
        <mesh key={`${x}:${z}`} position={[x, halfH + 0.16, z]} rotation={[0.3, 0.5, 0]}>
          <cylinderGeometry args={[0.14, 0.16, 0.32, 10]} />
          <meshStandardMaterial color={DARK} roughness={0.5} metalness={0.5} />
        </mesh>
      ))}

      {/* Nadir horn: the surface link, and the reason the base has a network at
          all. Small — the dish above it is fighting 380,000 km, this one a few
          hundred. */}
      <mesh position={[-0.35, -halfH - 0.34, 0.1]}>
        <cylinderGeometry args={[0.34, 0.16, 0.68, 14]} />
        <meshStandardMaterial color={SAT_FOIL} roughness={0.4} metalness={0.62} />
      </mesh>

      {/* Apogee engine, and the attitude thrusters at the corners */}
      <mesh position={[0.45, -halfH - 0.42, -0.15]}>
        <cylinderGeometry args={[0.26, 0.1, 0.72, 14]} />
        <meshStandardMaterial color={METAL} roughness={0.42} metalness={0.7} />
      </mesh>
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <mesh
            key={`t${sx}:${sz}`}
            position={[
              (sx * SAT_BUS_W) / 2,
              -halfH + 0.1,
              (sz * SAT_BUS_D) / 2,
            ]}
            rotation={[sz * 0.5, 0, -sx * 0.5]}
          >
            <cylinderGeometry args={[0.09, 0.04, 0.22, 8]} />
            <meshStandardMaterial color={METAL} roughness={0.45} metalness={0.65} />
          </mesh>
        ))
      )}
    </group>
  )
}

// ---------------------------------------------------------------------------
// ESA Lunar Pathfinder — the second orbiter on this map, and a very different
// answer to the same job. IM builds a TDRS-class relay for an operational
// network; SSTL build Pathfinder to a 300 kg smallsat budget as a single
// precursor mission, and that budget shows in almost every dimension: one
// bus-mounted fixed array plus two smaller deployables instead of four-panel
// wings, horn feeds instead of a steerable Earth dish, and a reflector that
// points at the MOON rather than at Earth. Proportions below are matched to
// SSTL's own renders (ESA — Moonlight); the 2.5 x 1.5 x 1.5 m bus SSTL quote
// in their papers describes the stowed launch envelope, and reads far more
// cubic than that once the fixed array is standing in front of it, which is
// what every published render actually shows and what is modelled here.
// ---------------------------------------------------------------------------

// Wingtip to wingtip — the largest dimension, same convention as
// RELAY_SPAN_M. SSTL do not publish a deployed span, so this is measured off
// the geometry below rather than chosen first (verified with a scratch
// script; see the recipe in docs/MOONBASE_MODEL_HANDOFF.md).
export const PATHFINDER_SPAN_M = 5.59
const PATH_M = UNIT_MAX_DIM / PATHFINDER_SPAN_M
export const PATHFINDER_SCALE = (PATHFINDER_SPAN_M * M_TO_UNITS) / UNIT_MAX_DIM

// The S-band reflector and UHF boom read near-black/carbon in every published
// render — a deliberate contrast with the relay's bright white MLI bus above.
const PATH_DARK = '#17181c'
// The small horn feeds are the one bright thing on this bus.
const PATH_FEED = '#e7e9ee'

const PSAT_BUS_W = 1.5 // across the wing axis (X)
const PSAT_BUS_D = 1.5
const PSAT_BUS_H = 1.7

// SSTL's "one fixed, two deployable" arrays: a fixed panel standing proud of
// the bus's forward face (see "nothing is coplanar"), plus two smaller
// deployables hinged off ITS edges rather than off the bus — every render
// shows the wings rooted to the fixed array's corners, not the bus body.
const PSAT_FIXED_W = 2.0
const PSAT_FIXED_H = 2.0

// The two deployable wings are staggered, not mirrored: one hinges high and
// swings up-and-out, the other hinges low and swings down-and-out, a pinwheel
// rather than the relay's straight left-right pair above. PSAT_STAGGER is
// that vertical hinge offset — the whole reason this satellite reads as a
// different design from across the sky and not just a smaller copy.
const PSAT_WING_W = 1.5
const PSAT_WING_H = 1.5
const PSAT_YOKE = 0.25
const PSAT_STAGGER = 0.5

// The Moon link is the one that matters here: S-band service to landers and
// orbiters a few hundred km away, not Earth at 380,000 km. So unlike the
// relay above — whose big reflector serves Earth and whose small horn covers
// the Moon — Pathfinder's reflector points at the MOON and is small, because
// the link it closes is short. SSTL publish the antenna hardware, not an
// aperture, so this is an honest estimate sized for that short link.
const PSAT_DISH_D = 0.6
const PSAT_DISH_THETA = 0.9
const PSAT_DISH_R = PSAT_DISH_D / 2 / Math.sin(PSAT_DISH_THETA)
const PSAT_DISH_DEPTH = PSAT_DISH_R * (1 - Math.cos(PSAT_DISH_THETA))
const PSAT_DISH_FOCUS = PSAT_DISH_R / 2

// A member for a member: mounts a tapered cylinder between two points, radius
// r0 at `from` and r1 at `to`. Strut assumes both ends are the same radius,
// which is wrong for a horn (throat to flared mouth) or the UHF boom (thick
// root to thin tip), so this is Strut's geometry with an independent radius
// at each end.
function TaperedMast({
  from,
  to,
  r0,
  r1,
  color,
}: {
  from: [number, number, number]
  to: [number, number, number]
  r0: number
  r1: number
  color: string
}) {
  const { position, quaternion, length } = useMemo(() => {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(...to)
    const axis = b.clone().sub(a)
    const length = axis.length() || 1e-6
    return {
      position: a.clone().add(b).multiplyScalar(0.5),
      quaternion: new THREE.Quaternion().setFromUnitVectors(
        MODEL_UP,
        axis.divideScalar(length)
      ),
      length,
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from[0], from[1], from[2], to[0], to[1], to[2]])
  return (
    <mesh position={position} quaternion={quaternion}>
      <cylinderGeometry args={[r1, r0, length, 10]} />
      <meshStandardMaterial color={color} roughness={0.4} metalness={0.45} />
    </mesh>
  )
}

// The bus. Mostly hidden behind its own fixed array in every published
// render, so it gets far less surface detail than the relay's bus above —
// a couple of avionics boxes on the one flank the array doesn't cover is all
// that actually reads.
function PathfinderBus() {
  return (
    <group>
      <mesh>
        <boxGeometry args={[PSAT_BUS_W, PSAT_BUS_H, PSAT_BUS_D]} />
        <meshStandardMaterial color={SAT_MLI} roughness={0.6} metalness={0.24} />
      </mesh>
      {[-1, 1].map((sx) =>
        [-1, 1].map((sy) => (
          <mesh
            key={`${sx}:${sy}`}
            position={[(sx * PSAT_BUS_W) / 2, (sy * PSAT_BUS_H) / 2, 0]}
          >
            <boxGeometry args={[0.08, 0.08, PSAT_BUS_D + 0.02]} />
            <meshStandardMaterial color={SAT_TRIM} roughness={0.55} metalness={0.45} />
          </mesh>
        ))
      )}
      {/* Avionics on the flank the fixed array leaves bare */}
      <mesh position={[0, -0.15, -PSAT_BUS_D / 2 - 0.09]}>
        <boxGeometry args={[0.7, 0.9, 0.16]} />
        <meshStandardMaterial color={SAT_TRIM} roughness={0.6} metalness={0.4} />
      </mesh>
    </group>
  )
}

// The fixed array. Standing proud of the bus face by a few centimetres, not
// flush — coplanar detail strobes as the camera moves, the same rule as every
// panel on this map.
function PathfinderFixedArray() {
  return (
    <group position={[0, 0, PSAT_BUS_D / 2 + 0.05]}>
      <mesh>
        <boxGeometry args={[PSAT_FIXED_W, PSAT_FIXED_H, 0.06]} />
        <meshStandardMaterial color={PANEL} roughness={0.4} metalness={0.18} />
      </mesh>
      {/* Gold cell-string trim, standing proud again of the panel face */}
      {[-0.6, -0.2, 0.2, 0.6].map((f) => (
        <mesh key={f} position={[f * (PSAT_FIXED_W / 2), 0, 0.04]}>
          <boxGeometry args={[0.035, PSAT_FIXED_H - 0.1, 0.015]} />
          <meshStandardMaterial color={SAT_FOIL} roughness={0.5} metalness={0.4} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * PSAT_FIXED_W) / 2, 0, 0.035]}>
          <boxGeometry args={[0.06, PSAT_FIXED_H, 0.09]} />
          <meshStandardMaterial color={SAT_TRIM} roughness={0.5} metalness={0.45} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[0, (s * PSAT_FIXED_H) / 2, 0.035]}>
          <boxGeometry args={[PSAT_FIXED_W, 0.06, 0.09]} />
          <meshStandardMaterial color={SAT_TRIM} roughness={0.5} metalness={0.45} />
        </mesh>
      ))}
    </group>
  )
}

// One deployable wing, hinged off the fixed array's edge and staggered
// vertically off the bus centreline (see PSAT_STAGGER). Mirrored about X the
// same way RelayWing is, so every position below is authored for side = 1.
function PathfinderWing({ side }: { side: 1 | -1 }) {
  return (
    <group position={[0, side * PSAT_STAGGER, 0]} scale={[side, 1, 1]}>
      <mesh
        position={[PSAT_FIXED_W / 2 + PSAT_YOKE / 2, 0, 0]}
        rotation={[0, 0, Math.PI / 2]}
      >
        <cylinderGeometry args={[0.05, 0.05, PSAT_WING_H * 0.6, 8]} />
        <meshStandardMaterial color={SAT_TRIM} roughness={0.5} metalness={0.5} />
      </mesh>
      <mesh position={[PSAT_FIXED_W / 2 + PSAT_YOKE + PSAT_WING_W / 2, 0, 0.03]}>
        <boxGeometry args={[PSAT_WING_W, PSAT_WING_H, 0.05]} />
        <meshStandardMaterial color={PANEL} roughness={0.4} metalness={0.18} />
      </mesh>
      {[0.25, 0.5, 0.75].map((f) => (
        <mesh
          key={f}
          position={[
            PSAT_FIXED_W / 2 + PSAT_YOKE + PSAT_WING_W * f,
            0,
            0.065,
          ]}
        >
          <boxGeometry args={[0.035, PSAT_WING_H - 0.12, 0.015]} />
          <meshStandardMaterial color={SAT_FOIL} roughness={0.5} metalness={0.4} />
        </mesh>
      ))}
      {[-1, 1].map((s) => (
        <mesh
          key={s}
          position={[
            PSAT_FIXED_W / 2 + PSAT_YOKE + PSAT_WING_W / 2,
            (s * PSAT_WING_H) / 2,
            0.03,
          ]}
        >
          <boxGeometry args={[PSAT_WING_W, 0.06, 0.08]} />
          <meshStandardMaterial color={SAT_TRIM} roughness={0.5} metalness={0.4} />
        </mesh>
      ))}
    </group>
  )
}

// The Moon-link antenna assembly: a gimballed reflector fed by a back-fire
// helix, aimed at NADIR rather than at the relay's Earth-ish elevation.
// Authored pointing local +Z, like RelayDish, then rolled onto -Y (nadir) by
// the +X rotation on the mounting group below — the exact fact the house
// rules warn about ("about +X, a positive rotation carries +Z toward −Y"),
// used deliberately here instead of caught as a bug.
function PathfinderMoonDish({ accent }: { accent: string }) {
  return (
    <group
      position={[0.15, -PSAT_BUS_H / 2 - 0.14, -0.15]}
      rotation={[Math.PI / 2, 0, 0]}
    >
      <mesh position={[0, 0, -0.12]}>
        <cylinderGeometry args={[0.16, 0.19, 0.22, 12]} />
        <meshStandardMaterial color={SAT_TRIM} roughness={0.5} metalness={0.5} />
      </mesh>
      {/* Reflector, sunk so its vertex sits at the gimbal — a cap placed by
          its sphere centre floats a whole radius off the mount. */}
      <mesh position={[0, 0, PSAT_DISH_R]} rotation={[-Math.PI / 2, 0, 0]}>
        <sphereGeometry
          args={[PSAT_DISH_R, 24, 14, 0, Math.PI * 2, 0, PSAT_DISH_THETA]}
        />
        <meshStandardMaterial
          color={PATH_DARK}
          side={THREE.DoubleSide}
          roughness={0.3}
          metalness={0.35}
        />
      </mesh>
      <mesh position={[0, 0, PSAT_DISH_DEPTH]}>
        <torusGeometry args={[PSAT_DISH_D / 2, 0.03, 8, 32]} />
        <meshStandardMaterial color={SAT_TRIM} roughness={0.45} metalness={0.5} />
      </mesh>
      {/* Back-fire helix feed at the focus */}
      <mesh position={[0, 0, PSAT_DISH_FOCUS + 0.05]}>
        <cylinderGeometry args={[0.05, 0.07, 0.14, 10]} />
        <meshStandardMaterial color={PATH_DARK} roughness={0.4} metalness={0.5} />
      </mesh>
      {/* Boresight marker in the operator's colour */}
      <mesh position={[0, 0, PSAT_DISH_FOCUS + 0.14]}>
        <sphereGeometry args={[0.045, 8, 8]} />
        <meshStandardMaterial
          color={accent}
          emissive={accent}
          emissiveIntensity={1.4}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}

// ESA's Lunar Pathfinder — precursor to the Moonlight constellation, and
// authored about the bus centre like the relay above, for the same reason:
// there is no ground to seat it on.
export function Pathfinder({ accent }: { accent: string }) {
  return (
    <group scale={PATH_M}>
      <PathfinderBus />
      <PathfinderFixedArray />
      <PathfinderWing side={1} />
      <PathfinderWing side={-1} />
      <PathfinderMoonDish accent={accent} />

      {/* UHF boom (UANT): fixed, not steerable — a wide beam needs mounting
          with a clear view of the Moon, not pointing. Tapered rather than
          wound: at this scale a helix's turns are a texture, not a geometry,
          and the taper is the detail every render actually shows. */}
      <TaperedMast
        from={[-0.3, -PSAT_BUS_H / 2, 0.15]}
        to={[-0.5, -PSAT_BUS_H / 2 - 0.6, -0.2]}
        r0={0.09}
        r1={0.025}
        color={PATH_DARK}
      />

      {/* Two X-band horns (HGAs) on opposite bus corners — SSTL fly a pair so
          Earth access survives whatever attitude the spacecraft is in for its
          Moon-link work, which is also why neither needs to be solved for a
          precise bearing the way the relay's single Earth dish does. */}
      <TaperedMast
        from={[PSAT_BUS_W / 2 - 0.1, PSAT_BUS_H / 2 - 0.1, PSAT_BUS_D / 2 - 0.05]}
        to={[PSAT_BUS_W / 2 + 0.14, PSAT_BUS_H / 2 + 0.2, PSAT_BUS_D / 2 + 0.2]}
        r0={0.03}
        r1={0.15}
        color={PATH_FEED}
      />
      <TaperedMast
        from={[-PSAT_BUS_W / 2 + 0.1, -PSAT_BUS_H / 2 + 0.1, -PSAT_BUS_D / 2 + 0.05]}
        to={[-PSAT_BUS_W / 2 - 0.12, -PSAT_BUS_H / 2 - 0.16, -PSAT_BUS_D / 2 - 0.2]}
        r0={0.03}
        r1={0.15}
        color={PATH_FEED}
      />

      {/* NASA's laser retroreflector — passive, so no cabling, just a small
          mirrored panel on the Moon-facing side alongside the S-band link it
          rides with. */}
      <mesh position={[0.45, -PSAT_BUS_H / 2 - 0.03, -PSAT_BUS_D / 2 - 0.02]}>
        <cylinderGeometry args={[0.09, 0.09, 0.02, 12]} />
        <meshStandardMaterial color={HULL_DARK} roughness={0.2} metalness={0.7} />
      </mesh>

      {/* GNSS weak-signal receiver and radiation monitor, the two hosted
          payloads that ride to orbit on the relay's own housekeeping. */}
      <mesh position={[-0.4, PSAT_BUS_H / 2 + 0.08, -0.25]}>
        <boxGeometry args={[0.22, 0.14, 0.2]} />
        <meshStandardMaterial color={SAT_TRIM} roughness={0.55} metalness={0.4} />
      </mesh>

      {/* A monoprop thruster, not the relay's apogee engine — Blue Ghost
          delivers Pathfinder to its target orbit, so onboard propulsion only
          has to cover stationkeeping over an 8-year service life. */}
      <mesh
        position={[0.35, -PSAT_BUS_H / 2 - 0.1, 0.35]}
        rotation={[0.35, 0, -0.25]}
      >
        <cylinderGeometry args={[0.045, 0.02, 0.14, 8]} />
        <meshStandardMaterial color={METAL} roughness={0.45} metalness={0.65} />
      </mesh>
    </group>
  )
}

// ---------------------------------------------------------------------------
// Crescent Space's Parsec — the third orbiter on this map, and the smallest.
// Lockheed builds Parsec on Curio, the deep-space smallsat bus that already
// flew NASA's Lunar Trailblazer and Janus: stock hardware, not a purpose-built
// relay, which is the entire pitch — Crescent sells lunar comms and PNT "the
// way you buy launch," off a commodity platform, and starts the network with
// TWO satellites (Lockheed's own figure) rather than one precursor or an
// operational three-bird fleet. Proportions below track Lockheed's published
// Curio "Medium" reference (a 24 x 28 x 24 in ESPA keep-in envelope) and its
// own renders of the comms/nav configuration.
// ---------------------------------------------------------------------------

// Wingtip to wingtip — measured off the geometry below, same convention as
// every other satellite here.
export const PARSEC_SPAN_M = 2.99
const PSEC_M = UNIT_MAX_DIM / PARSEC_SPAN_M
export const PARSEC_SCALE = (PARSEC_SPAN_M * M_TO_UNITS) / UNIT_MAX_DIM

// Curio's gold MLI bus, brighter and warmer than either satellite above — the
// one color cue that says "commodity smallsat" before a single antenna reads.
const PSEC_GOLD = '#c9a13e'
const PSEC_GOLD_SEAM = '#8a6a26'

// Curio Medium's ESPA keep-in envelope (Lockheed's own figure): 24 x 28 x 24
// inch, i.e. roughly 0.61 x 0.71 x 0.61 m. Far smaller than either satellite
// above — the whole Parsec strategy is many cheap nodes, not one big bus.
const PSEC_BUS_W = 0.61
const PSEC_BUS_D = 0.61
const PSEC_BUS_H = 0.71

// Curio's solar array is modular — "2, 4, or 6 panels per wing" per Lockheed's
// own user guide — and every published render shows an uneven pair, three
// panels one side and two the other, rather than a matched set. Modelled off
// that render rather than the round modular numbers, since it's what the
// dataset's own source material actually shows.
const PSEC_PANEL_L = 0.42
const PSEC_PANEL_H = 0.5
const PSEC_YOKE = 0.14

// Two dishes of nearly equal size, not one big and one small — because
// Parsec sells communications and navigation as EQUAL products, unlike the
// relay above (all Earth) or Pathfinder (all Moon). One closes the Earth
// link home; the other ranges to Crescent's other nodes, which is how a
// multi-satellite network derives position and timing without a ground dish
// pinning every fix.
const PSEC_DISH_D = 0.46
const PSEC_DISH_THETA = 0.88
const PSEC_DISH_R = PSEC_DISH_D / 2 / Math.sin(PSEC_DISH_THETA)
const PSEC_DISH_DEPTH = PSEC_DISH_R * (1 - Math.cos(PSEC_DISH_THETA))
const PSEC_DISH_FOCUS = PSEC_DISH_R / 2

// One dish, authored pointing local +Z at its own gimbal. Reused twice below
// with different mounts rather than parameterized by role — the geometry is
// identical, only the aim differs.
function ParsecDish({ accent }: { accent: string }) {
  return (
    <group>
      <mesh position={[0, 0, 0.11]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.045, 0.055, 0.14, 12]} />
        <meshStandardMaterial color={SAT_TRIM} roughness={0.5} metalness={0.5} />
      </mesh>
      {/* Reflector, sunk so its vertex sits at the gimbal */}
      <mesh position={[0, 0, PSEC_DISH_R]} rotation={[-Math.PI / 2, 0, 0]}>
        <sphereGeometry
          args={[PSEC_DISH_R, 22, 12, 0, Math.PI * 2, 0, PSEC_DISH_THETA]}
        />
        <meshStandardMaterial
          color={SAT_REFLECT}
          side={THREE.DoubleSide}
          roughness={0.3}
          metalness={0.3}
        />
      </mesh>
      <mesh position={[0, 0, PSEC_DISH_DEPTH]}>
        <torusGeometry args={[PSEC_DISH_D / 2, 0.022, 8, 28]} />
        <meshStandardMaterial color={SAT_TRIM} roughness={0.45} metalness={0.5} />
      </mesh>
      {/* Feed on its tripod, at the focus */}
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2
        return (
          <Strut
            key={i}
            from={[
              Math.cos(a) * PSEC_DISH_D * 0.42,
              Math.sin(a) * PSEC_DISH_D * 0.42,
              PSEC_DISH_DEPTH * 0.7,
            ]}
            to={[0, 0, PSEC_DISH_FOCUS]}
            r={0.016}
            color={SAT_TRIM}
          />
        )
      })}
      <mesh position={[0, 0, PSEC_DISH_FOCUS + 0.045]}>
        <cylinderGeometry args={[0.04, 0.055, 0.09, 10]} />
        <meshStandardMaterial color={SAT_FOIL} roughness={0.4} metalness={0.6} />
      </mesh>
      {/* Boresight marker in the operator's colour */}
      <mesh position={[0, 0, PSEC_DISH_FOCUS + 0.11]}>
        <sphereGeometry args={[0.028, 8, 8]} />
        <meshStandardMaterial
          color={accent}
          emissive={accent}
          emissiveIntensity={1.4}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}

// One wing: a yoke off the bus and `count` panels along it. Curio's modular
// array in miniature — see PSEC_PANEL_L above for why the two wings differ.
function ParsecWing({ side, count }: { side: 1 | -1; count: number }) {
  const root = PSEC_BUS_W / 2 + PSEC_YOKE
  return (
    <group scale={[side, 1, 1]}>
      <mesh position={[PSEC_BUS_W / 2 + PSEC_YOKE / 2, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.035, 0.035, PSEC_PANEL_H * 0.6, 8]} />
        <meshStandardMaterial color={SAT_TRIM} roughness={0.5} metalness={0.5} />
      </mesh>
      {Array.from({ length: count }, (_, i) => (
        <group key={i} position={[root + PSEC_PANEL_L * (i + 0.5), 0, 0]}>
          <mesh position={[0, 0, 0.025]}>
            <boxGeometry args={[PSEC_PANEL_L, PSEC_PANEL_H, 0.035]} />
            <meshStandardMaterial color={PANEL} roughness={0.4} metalness={0.18} />
          </mesh>
          <mesh position={[0, 0, 0.05]}>
            <boxGeometry args={[0.03, PSEC_PANEL_H - 0.08, 0.012]} />
            <meshStandardMaterial color={SAT_FOIL} roughness={0.5} metalness={0.4} />
          </mesh>
          {i > 0 && (
            <mesh position={[-PSEC_PANEL_L / 2, 0, 0.02]}>
              <cylinderGeometry args={[0.018, 0.018, PSEC_PANEL_H * 0.7, 8]} />
              <meshStandardMaterial color={SAT_TRIM} roughness={0.5} metalness={0.5} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  )
}

// The bus, and the PNT broadcast panel that is Parsec's one truly distinct
// piece of hardware: a flat phased array rather than a dish, because a
// navigation signal has to illuminate a wide patch of sky and ground at once
// — the opposite requirement from a pointed comms link.
function ParsecBus({ accent }: { accent: string }) {
  return (
    <group>
      <mesh>
        <boxGeometry args={[PSEC_BUS_W, PSEC_BUS_H, PSEC_BUS_D]} />
        <meshStandardMaterial color={PSEC_GOLD} roughness={0.55} metalness={0.3} />
      </mesh>
      {/* Foil creases — a gold blanket this saturated is a block of colour
          without them */}
      {[-0.18, 0.18].map((y) => (
        <mesh key={y} position={[0, y, PSEC_BUS_D / 2 + 0.002]}>
          <boxGeometry args={[PSEC_BUS_W - 0.05, 0.02, 0.004]} />
          <meshStandardMaterial color={PSEC_GOLD_SEAM} roughness={0.6} metalness={0.25} />
        </mesh>
      ))}
      {/* PNT phased array: a grid of small radiating elements standing proud
          of a flat backing panel, on the face the two dishes leave clear. */}
      <group position={[0, 0.05, -PSEC_BUS_D / 2 - 0.02]}>
        <mesh>
          <boxGeometry args={[PSEC_BUS_W - 0.08, PSEC_BUS_H - 0.14, 0.02]} />
          <meshStandardMaterial color={HULL_DARK} roughness={0.5} metalness={0.35} />
        </mesh>
        {[-1, 0, 1].map((cx) =>
          [-1, 0, 1].map((cy) => (
            <mesh
              key={`${cx}:${cy}`}
              position={[cx * 0.15, 0.05 + cy * 0.14, -0.025]}
            >
              <boxGeometry args={[0.09, 0.09, 0.025]} />
              <meshStandardMaterial color={PATH_FEED} roughness={0.4} metalness={0.3} />
            </mesh>
          ))
        )}
      </group>
      {/* Star-tracker cluster on the top deck */}
      <mesh position={[0.15, PSEC_BUS_H / 2 + 0.06, -0.1]} rotation={[0.25, 0.4, 0]}>
        <boxGeometry args={[0.16, 0.12, 0.16]} />
        <meshStandardMaterial color={SAT_TRIM} roughness={0.55} metalness={0.45} />
      </mesh>
      {/* Omni patch, the fallback link while the dishes are still slewing */}
      <mesh position={[-0.2, PSEC_BUS_H / 2 + 0.02, 0.15]}>
        <cylinderGeometry args={[0.045, 0.045, 0.03, 10]} />
        <meshStandardMaterial
          color={accent}
          emissive={accent}
          emissiveIntensity={1.1}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}

// Crescent's Parsec node — authored about the bus centre like every other
// satellite here, for the same reason: there is no ground under it to seat on.
export function Parsec({ accent }: { accent: string }) {
  return (
    <group scale={PSEC_M}>
      <ParsecBus accent={accent} />
      <ParsecWing side={1} count={3} />
      <ParsecWing side={-1} count={2} />

      {/* Earth link — the same physics every south-pole-facing dish on this
          map shares (see SAT_DISH_EL above): Earth sits within a few degrees
          of the horizon, so the boresight is tipped up off horizontal, not
          aimed at zenith. Mounted off the +Z corner and yawed clear of the
          panels' axis so the reflector is never seen face-on. */}
      <group
        position={[PSEC_BUS_W / 2 + 0.02, 0.12, PSEC_BUS_D / 2 + 0.02]}
        rotation={[-SAT_DISH_EL, 0.55, 0]}
      >
        <ParsecDish accent={accent} />
      </group>

      {/* Cross-link / ranging — aimed generally along the constellation
          rather than at one solved bearing, the same reasoning as the
          relay's crosslink dish above: with more than one node in view,
          which specific node is behind the eye at any moment isn't fixed,
          only that one usually is. */}
      <group
        position={[-PSEC_BUS_W / 2 - 0.02, -0.1, PSEC_BUS_D / 2 + 0.02]}
        rotation={[0.3, -2.1, 0]}
      >
        <ParsecDish accent={accent} />
      </group>
    </group>
  )
}

// Which model, scale and span a flying project uses — keyed by project id,
// exactly like PROJECT_MODEL for ground installations. SkyLayer looks these up
// per station instead of assuming every satellite is the relay above.
export const SKY_SAT_MODEL: Record<string, ComponentType<{ accent: string }>> = {
  'im-near-space-network': RelaySat,
  'esa-lunar-pathfinder': Pathfinder,
  'crescent-parsec': Parsec,
}
export const SKY_SAT_SCALE: Record<string, number> = {
  'im-near-space-network': RELAY_SCALE,
  'esa-lunar-pathfinder': PATHFINDER_SCALE,
  'crescent-parsec': PARSEC_SCALE,
}
export const SKY_SAT_SPAN_M: Record<string, number> = {
  'im-near-space-network': RELAY_SPAN_M,
  'esa-lunar-pathfinder': PATHFINDER_SPAN_M,
  'crescent-parsec': PARSEC_SPAN_M,
}

// ---------------------------------------------------------------------------
// Lunar mass driver (concept study, no developer assigned)
// ---------------------------------------------------------------------------

// Local units per METER, and now genuinely 1:1 — the model is authored in
// meters and TYPE_SIZE_M.mass_driver is its true length, so nothing here is
// multiplied by a fudge factor on the way out. (It used to be: a 70 m
// schematic blown up 1.5x, because 70 m of track read as under-scale for the
// base's capstone. The answer to that was never a scale factor; it was more
// track.)
//
// Still a NEAR SEGMENT, and unavoidably so. A reluctance launcher able to
// reach lunar escape velocity runs for kilometers — the source study's own
// half-metre-bore design comes out "over 7 km long" — so what caps this model
// is not the patch (16 km would hold 7 km of track) but the GROUND: the base
// sits on the ridge crest and every run off it descends, and a level guideway
// pays for descent in leg height. 600 m is as far as the flattest available
// heading stays level under legs a builder would recognise; see trackplan.
const MASS_DRIVER_M = UNIT_MAX_DIM / (TYPE_SIZE_M.mass_driver ?? TRACK_LENGTH_M)

// --- The guideway, in cross-section (meters) --------------------------------
// A spine beam carrying a continuous row of stator modules, each a square cell
// with a recessed window, under a capping rail. This is the reference
// animation's own build-up, and it is also why the beam reads as machinery
// rather than a girder: the repeat is at MD_MODULE_M, so the eye gets a scale
// ruler laid along the whole run.
const MD_SPINE_W = 2.2 // across the track
const MD_SPINE_H = 1.15 // spine depth, deck underside to module seat
const MD_MODULE_M = 3.0 // module pitch along the track
const MD_MODULE_GAP = 0.34 // dark joint between neighbouring modules
const MD_MODULE_W = 3.06 // module outer width, wider than the spine
const MD_MODULE_H = 1.52
const MD_WINDOW_INSET = 0.42 // how far the recessed cell sits inside its frame
const MD_RAIL_H = 0.2 // capping rail on top of the module row
const MD_RAIL_W = 3.24
const MD_BORE_R = 0.55 // bore radius — the source study's own figure

// --- The trestle bents -----------------------------------------------------
// An A-frame per bay: two splayed legs meeting under a pier cap, tied across at
// MD_TIE_FRAC of their height. The splay itself (and so which way up the bent
// is) comes from trackplan's bentLegs, as the two points each leg spans.
const MD_LEG_T = 0.52 // leg thickness along the track
const MD_LEG_W = 0.9 // leg width across it
const MD_TIE_FRAC = 0.42 // height up the bent that the cross tie sits at
const MD_TIE_T = 0.3
const MD_CAP_W = 3.4 // pier cap: the saddle the spine bears on
const MD_CAP_H = 0.76
const MD_CAP_D = 1.34
const MD_CHAMFER_H = 0.34 // the cap's tapered underside

// Merges a pile of boxes into one geometry.
//
// 600 m of trestle is 41 bents and 200 stator modules — about 600 boxes. As
// separate meshes that is 600 draw calls for one asset, on a page that already
// carries a 2 M-triangle terrain patch; merged it is five. They can be merged
// because they never move relative to each other and share one material, which
// is exactly the case merging is for.
function mergedBoxes(
  boxes: {
    size: [number, number, number]
    pos: [number, number, number]
    rot?: [number, number, number]
  }[]
): THREE.BufferGeometry {
  const parts = boxes.map((b) => {
    const g = new THREE.BoxGeometry(...b.size)
    const m = new THREE.Matrix4()
    if (b.rot) m.makeRotationFromEuler(new THREE.Euler(...b.rot))
    // setPosition writes the translation column only, so the rotation above
    // survives: this is rotate-then-translate, which is what a member placed
    // at a midpoint and leaned over needs.
    m.setPosition(b.pos[0], b.pos[1], b.pos[2])
    g.applyMatrix4(m)
    return g
  })
  const merged = mergeGeometries(parts, false)
  parts.forEach((g) => g.dispose())
  return merged ?? new THREE.BufferGeometry()
}

// Solar field feeding the capacitor bank beside the breach house. The source
// study's governing constraint is PEAK power, not total energy — the whole
// argument for a flywheel/capacitor bank is that it can accumulate slowly off
// a field this size and discharge in the fraction of a second a shot takes.
//
// Each panel's rack tilt (MD_PANEL_TILT) swings its LOW edge forward and its
// HIGH edge up and back from the group's own pivot point — the pivot itself
// is just a hinge line in space, not a physical support, so without a frame
// under those two edges the panel reads as floating with nothing holding it
// up (which is exactly what it did before this frame existed). A real
// fixed ground-mount array solves that with two rows of legs sized to the
// edge they sit under — short ones at the low front edge, tall ones at the
// high back edge — plus a rail tying each row's two legs together, which is
// what MD_PANEL_FRONT_Y/Z and MD_PANEL_BACK_Y/Z below are: those two edges'
// own positions, worked out once from the tilt so the legs can be planted
// exactly under them rather than guessed.
//
// The field stands on the LOT, at the model's own origin height, and its legs
// reach y = 0 — the ground under the breach works. It used to be nested inside
// a platform lift and reaching down through it, which is what made the panels
// float twice over; there is no platform now. Everything at the breach end
// stands on real ground, and only the guideway is up in the air.
const MD_PANEL_TILT = -0.55
const MD_PANEL_HALF_W = 1.13
const MD_PANEL_HALF_H = 1.33
const MD_PANEL_FRONT_Y = -MD_PANEL_HALF_H * Math.cos(MD_PANEL_TILT)
const MD_PANEL_FRONT_Z = -MD_PANEL_HALF_H * Math.sin(MD_PANEL_TILT)
const MD_PANEL_BACK_Y = MD_PANEL_HALF_H * Math.cos(MD_PANEL_TILT)
const MD_PANEL_BACK_Z = MD_PANEL_HALF_H * Math.sin(MD_PANEL_TILT)

function MassDriverSolarField({ originX }: { originX: number }) {
  const groundY = 0
  return (
    <>
      {Array.from({ length: 5 }, (_, i) => {
        const x = originX + (i - 2) * 2.3
        const pivotY = 1.5
        const pivotZ = -6.5
        const frontEdgeY = pivotY + MD_PANEL_FRONT_Y
        const frontZ = pivotZ + MD_PANEL_FRONT_Z
        const backEdgeY = pivotY + MD_PANEL_BACK_Y
        const backZ = pivotZ + MD_PANEL_BACK_Z
        const frontLegH = frontEdgeY - groundY
        const frontLegY = (frontEdgeY + groundY) / 2
        const backLegH = backEdgeY - groundY
        const backLegY = (backEdgeY + groundY) / 2
        return (
          <group key={x}>
            <group position={[x, pivotY, pivotZ]} rotation={[MD_PANEL_TILT, 0, 0]}>
              <mesh position={[0, 0, -0.05]}>
                <boxGeometry args={[2.26, 2.66, 0.05]} />
                <meshStandardMaterial color={PANEL_EDGE} metalness={0.4} roughness={0.5} />
              </mesh>
              <mesh>
                <boxGeometry args={[2.1, 2.5, 0.08]} />
                <meshStandardMaterial color={PANEL} metalness={0.12} roughness={0.46} />
              </mesh>
            </group>
            {[-1, 1].map((s) => (
              <group key={s}>
                <mesh position={[x + s * MD_PANEL_HALF_W, frontLegY, frontZ]}>
                  <cylinderGeometry args={[0.05, 0.06, frontLegH, 8]} />
                  <meshStandardMaterial color={METAL} metalness={0.5} roughness={0.5} />
                </mesh>
                <mesh position={[x + s * MD_PANEL_HALF_W, backLegY, backZ]}>
                  <cylinderGeometry args={[0.05, 0.06, backLegH, 8]} />
                  <meshStandardMaterial color={METAL} metalness={0.5} roughness={0.5} />
                </mesh>
              </group>
            ))}
            <Strut
              from={[x - MD_PANEL_HALF_W, frontEdgeY, frontZ]}
              to={[x + MD_PANEL_HALF_W, frontEdgeY, frontZ]}
              r={0.045}
              color={METAL}
            />
            <Strut
              from={[x - MD_PANEL_HALF_W, backEdgeY, backZ]}
              to={[x + MD_PANEL_HALF_W, backEdgeY, backZ]}
              r={0.045}
              color={METAL}
            />
          </group>
        )
      })}
    </>
  )
}

// The whole row of A-frame bents, as three merged geometries: the legs and
// their cross ties, the pier caps, and the caps' tapered undersides.
//
// `groundM[i]` is the ground under bent `i` relative to the model's origin (the
// ground under the LOT), so it is mostly negative — the run descends. Each bent
// is therefore a different height, and that is the entire reason this is
// computed from sampled terrain rather than authored: a level deck over falling
// ground is what a trestle IS. Authoring one leg length and repeating it would
// bury the near bents or hang the far ones in the air, which is the failure
// this model had at 100 m and could not survive at 600 m.
function useTrestle(groundM: number[], deckY: number) {
  return useMemo(() => {
    const stations = trackBentStations()
    const legs: Parameters<typeof mergedBoxes>[0] = []
    const caps: Parameters<typeof mergedBoxes>[0] = []
    const chamfers: Parameters<typeof mergedBoxes>[0] = []

    stations.forEach((x, i) => {
      const footY = groundM[i] ?? 0
      const topY = deckY - MD_CAP_H
      const h = topY - footY
      if (h <= 0.5) return // ground at or above the deck: no bent to build
      const pair = bentLegs(x, footY, topY)
      for (const leg of pair) {
        const dy = leg.head[1] - leg.foot[1]
        const dz = leg.head[2] - leg.foot[2]
        legs.push({
          size: [MD_LEG_T, Math.hypot(dy, dz), MD_LEG_W],
          pos: [
            x,
            (leg.foot[1] + leg.head[1]) / 2,
            (leg.foot[2] + leg.head[2]) / 2,
          ],
          // A box's local +Y is its length, and a rotation of φ about the track
          // axis sends that to (0, cosφ, sinφ) — so the lean is whatever angle
          // carries +Y onto foot→head. Read off the endpoints rather than
          // constructed, so there is no sign here to get backwards.
          rot: [Math.atan2(dz, dy), 0, 0],
        })
      }
      // Cross tie, spanning the legs wherever they happen to be at its height.
      // Interpolated between the same two endpoints, so it tracks the splay
      // instead of assuming it.
      const [, right] = pair
      const tieHalf =
        right.foot[2] + MD_TIE_FRAC * (right.head[2] - right.foot[2])
      legs.push({
        size: [MD_TIE_T, MD_TIE_T, tieHalf * 2],
        pos: [x, footY + MD_TIE_FRAC * h, 0],
      })
      caps.push({
        size: [MD_CAP_D, MD_CAP_H, MD_CAP_W],
        pos: [x, deckY - MD_CAP_H / 2, 0],
      })
      chamfers.push({
        size: [MD_CAP_D * 0.78, MD_CHAMFER_H, MD_CAP_W * 0.6],
        pos: [x, topY - MD_CHAMFER_H / 2, 0],
      })
    })

    return {
      legs: mergedBoxes(legs),
      caps: mergedBoxes(caps),
      chamfers: mergedBoxes(chamfers),
    }
  }, [groundM, deckY])
}

// The stator modules: a square cell every MD_MODULE_M along the run, each a
// frame with a recessed window. Two merged geometries, frames and windows.
function useStatorModules(deckY: number) {
  return useMemo(() => {
    const n = Math.floor(TRACK_LENGTH_M / MD_MODULE_M)
    const frames: Parameters<typeof mergedBoxes>[0] = []
    const windows: Parameters<typeof mergedBoxes>[0] = []
    const y = deckY + MD_SPINE_H + MD_MODULE_H / 2
    for (let i = 0; i < n; i++) {
      const x = i * MD_MODULE_M + MD_MODULE_M / 2
      frames.push({
        size: [MD_MODULE_M - MD_MODULE_GAP, MD_MODULE_H, MD_MODULE_W],
        pos: [x, y, 0],
      })
      // The recess reads as the cell's window from any angle that matters,
      // because it is inset on all four sides of the frame's own face.
      windows.push({
        size: [
          MD_MODULE_M - MD_MODULE_GAP - MD_WINDOW_INSET,
          MD_MODULE_H - MD_WINDOW_INSET,
          MD_MODULE_W + 0.06,
        ],
        pos: [x, y, 0],
      })
    }
    return { frames: mergedBoxes(frames), windows: mergedBoxes(windows) }
  }, [deckY])
}

function MassDriver({
  accent,
  trackGround,
}: {
  accent: string
  // Ground under each trestle bent, in meters relative to this model's origin.
  // Handed down from MarkerLayer, which owns the terrain sampler. Undefined
  // until the height map decodes, in which case the run is treated as flat.
  trackGround?: number[]
}) {
  const groundM = useMemo(
    () => trackGround ?? trackBentStations().map(() => 0),
    [trackGround]
  )
  const deckY = trackDeckY(groundM)
  const trestle = useTrestle(groundM, deckY)
  const modules = useStatorModules(deckY)

  // The breach works sit BEHIND the launch line, on the lot, on real ground.
  const breachX = -6.2

  return (
    <group scale={MASS_DRIVER_M}>
      {/* --- The trestle ------------------------------------------------- */}
      <mesh geometry={trestle.legs} castShadow receiveShadow>
        <meshStandardMaterial color={HULL} roughness={0.62} metalness={0.16} />
      </mesh>
      <mesh geometry={trestle.caps} castShadow receiveShadow>
        <meshStandardMaterial color={PAD_SLAB_ALT} roughness={0.9} />
      </mesh>
      <mesh geometry={trestle.chamfers} castShadow receiveShadow>
        <meshStandardMaterial color={HULL_DARK} roughness={0.85} />
      </mesh>

      {/* --- The guideway ------------------------------------------------
          One continuous spine, then the module row on top of it, then the
          capping rail. Continuous members are single long boxes rather than
          per-bay pieces: there is nothing to be gained by chopping up a beam
          that is straight and unbroken for 600 m. */}
      <mesh
        position={[TRACK_LENGTH_M / 2, deckY + MD_SPINE_H / 2, 0]}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[TRACK_LENGTH_M, MD_SPINE_H, MD_SPINE_W]} />
        <meshStandardMaterial color={PAD_WALL} roughness={0.86} />
      </mesh>
      <mesh geometry={modules.frames} castShadow receiveShadow>
        <meshStandardMaterial color={HULL} roughness={0.55} metalness={0.2} />
      </mesh>
      <mesh geometry={modules.windows}>
        <meshStandardMaterial color={DARK} roughness={0.7} metalness={0.35} />
      </mesh>
      <mesh
        position={[
          TRACK_LENGTH_M / 2,
          deckY + MD_SPINE_H + MD_MODULE_H + MD_RAIL_H / 2,
          0,
        ]}
        castShadow
      >
        <boxGeometry args={[TRACK_LENGTH_M, MD_RAIL_H, MD_RAIL_W]} />
        <meshStandardMaterial color={HULL_DARK} roughness={0.5} metalness={0.4} />
      </mesh>
      {/* The bore itself, run as a continuous dark slot down the module row's
          centreline so the cells read as openings on a barrel rather than
          decoration stuck to a beam. */}
      <mesh
        position={[
          TRACK_LENGTH_M / 2,
          deckY + MD_SPINE_H + MD_MODULE_H / 2,
          0,
        ]}
      >
        <boxGeometry
          args={[TRACK_LENGTH_M + 0.4, MD_BORE_R * 2, MD_BORE_R * 2]}
        />
        <meshStandardMaterial color={DARK} roughness={0.45} metalness={0.5} />
      </mesh>

      {/* --- Muzzle ------------------------------------------------------
          The release end, flared and ringed. Also the one place the accent
          colour goes: it is what the eye is meant to follow the run out to. */}
      <group
        position={[TRACK_LENGTH_M, deckY + MD_SPINE_H + MD_MODULE_H / 2, 0]}
      >
        <mesh castShadow>
          <boxGeometry args={[2.6, MD_MODULE_H + 0.5, MD_MODULE_W + 0.5]} />
          <meshStandardMaterial
            color={HULL_DARK}
            roughness={0.5}
            metalness={0.35}
          />
        </mesh>
        <mesh position={[1.5, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <torusGeometry args={[MD_BORE_R + 0.3, 0.16, 8, 24]} />
          <meshStandardMaterial
            color={accent}
            emissive={accent}
            emissiveIntensity={0.9}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* --- Breach works, on the lot ------------------------------------- */}
      <group position={[breachX, 0, 0]}>
        <mesh position={[0, 2.0, 0]} castShadow receiveShadow>
          <boxGeometry args={[4.4, 4.0, 5.2]} />
          <meshStandardMaterial color={HULL} roughness={0.7} />
        </mesh>
        <mesh position={[0, 4.0, 0]} castShadow>
          <boxGeometry args={[4.6, 0.16, 5.4]} />
          <meshStandardMaterial color={HULL_DARK} roughness={0.75} />
        </mesh>
        {/* Capacitor/flywheel racks — the "accumulate slowly, discharge
            quickly" hardware that has to survive the launcher's peak power,
            not its average. */}
        {[-1.6, 0, 1.6].map((z) => (
          <mesh key={z} position={[2.9, 0.9, z]} castShadow>
            <cylinderGeometry args={[0.55, 0.55, 1.8, 12]} />
            <meshStandardMaterial color={METAL} metalness={0.55} roughness={0.4} />
          </mesh>
        ))}
        <mesh position={[0, 4.5, 0]}>
          <cylinderGeometry args={[0.06, 0.06, 1.0, 6]} />
          <meshStandardMaterial color={DARK} />
        </mesh>
        <mesh position={[0, 5.05, 0]}>
          <sphereGeometry args={[0.16, 10, 10]} />
          <meshStandardMaterial
            color={accent}
            emissive={accent}
            emissiveIntensity={1.5}
            toneMapped={false}
          />
        </mesh>
      </group>
      <MassDriverSolarField originX={breachX} />
    </group>
  )
}

function GenericStructure({ accent }: { accent: string }) {
  return (
    <group>
      <mesh position={[0, 0.35, 0]}>
        <boxGeometry args={[0.7, 0.7, 0.7]} />
        <meshStandardMaterial color={HULL} roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.85, 0]}>
        <sphereGeometry args={[0.05, 10, 10]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={1.4} toneMapped={false} />
      </mesh>
    </group>
  )
}

// Whether anything was ever authored for this project specifically — a
// component of its own above, or a GLB on its dataset entry — as opposed to it
// falling through to the generic shape for its type in the switch below.
//
// The generic shapes are a reasonable stand-in for a project that stands in a
// district alongside others of its kind: an unmodelled construction bid still
// reads as construction hardware on a construction lot. They are not a
// stand-in for a project with no lot at all, which is why the timeline asks
// this before deciding whether it can honestly name something (see
// `timelineProjects` in pages/moonbase).
export function hasOwnModel(project: Project): boolean {
  return (
    project.id in MACHINES || Boolean(project.modelURI)
  )
}

export function ProceduralModel({
  project,
  accent,
  trackGround,
  alone,
}: {
  project: Project
  accent: string
  // Without what stands beside it. See MachineModel.
  alone?: boolean
  // Only the mass driver uses this: the ground under each of its trestle bents.
  // See MassDriver.
  trackGround?: number[]
}) {
  const machine = MACHINES[project.id]
  if (machine)
    return (
      <group scale={UNIT_MAX_DIM / machine.sizeM}>
        <MachineModel id={project.id} alone={alone} />
        {CREW[project.id]?.map((c, i) => (
          <PatrollingAstronaut
            key={i}
            center={c.at}
            radius={c.radiusM}
            seed={project.id.length + i * 3}
            accent={accent}
          />
        ))}
      </group>
    )
  switch (project.type) {
    case 'orbital':
      return <RelaySat accent={accent} />
    case 'mass_driver':
      return <MassDriver accent={accent} trackGround={trackGround} />
    // A plain crate, on purpose: a rival's machine under this one's name would be a
    // false picture of both.
    default:
      return <GenericStructure accent={accent} />
  }
}

// Normalizes a loaded GLB: applies any authoring rotation, then centers it
// horizontally and seats it on the ground (min.y = 0), then fits it to a target
// height in local model space. Rendered only when a modelURI exists.
function GLBModel({
  url,
  transform,
  fitHeight = 1.7,
}: {
  url: string
  transform?: ModelTransform
  fitHeight?: number
}) {
  const { scene } = useGLTF(url, DRACO_PATH)
  const object = useMemo(() => {
    const inner = scene.clone(true)
    inner.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) {
        m.castShadow = true
        m.receiveShadow = true
        // scene.clone() shares materials with every other clone of the same
        // GLB, so a per-instance change — the district dim below, for one —
        // would be fought over by every project that happens to use this file.
        // Give each instance its own.
        m.material = Array.isArray(m.material)
          ? m.material.map((mat) => mat.clone())
          : m.material.clone()
        // Some source GLBs (e.g. the single-mesh MMSEV) ship a bounding
        // sphere that, once seated + scaled tiny on the globe, makes three's
        // frustum test flicker the mesh in and out as the camera moves.
        // Recompute the bounds and opt this mesh out of culling — there are
        // only ever a couple of models on screen, so the cost is negligible.
        m.frustumCulled = false
        m.geometry?.computeBoundingSphere?.()
        m.geometry?.computeBoundingBox?.()
      }
    })
    if (transform?.rotationEuler) {
      inner.rotation.set(
        transform.rotationEuler[0],
        transform.rotationEuler[1],
        transform.rotationEuler[2]
      )
    }
    inner.updateMatrixWorld(true)

    const box = new THREE.Box3().setFromObject(inner)
    const size = new THREE.Vector3()
    const center = new THREE.Vector3()
    box.getSize(size)
    box.getCenter(center)
    // Center on X/Z and seat the lowest point on the ground plane.
    inner.position.x -= center.x
    inner.position.z -= center.z
    inner.position.y -= box.min.y

    const maxDim = Math.max(size.x, size.y, size.z) || 1
    const fit = transform?.scaleToMeters ?? fitHeight / maxDim

    const wrapper = new THREE.Group()
    wrapper.add(inner)
    wrapper.scale.setScalar(fit)
    if (transform?.originOffset) {
      wrapper.position.add(new THREE.Vector3(...transform.originOffset))
    }
    return wrapper
  }, [scene, transform, fitHeight])

  return <primitive object={object} />
}

// Pointer travel beyond this between down and up is a globe drag, not a click.
const CLICK_DRAG_TOLERANCE_PX = 8

// ---------------------------------------------------------------------------
// Dust on the hardware
// ---------------------------------------------------------------------------
//
// Lunar dust gets on everything, and it gets on the bottom of everything
// first. It is electrostatically charged, jagged, and thrown by every wheel,
// boot and thruster on the surface, with no atmosphere to slow it and no
// weather to wash it off — so it arrives, sticks, and stays. Apollo hardware is
// the whole argument: the LRV came home with its fenders and lower body the
// colour of the ground it drove over while its upper surfaces stayed the colour
// they were painted, and every LM's descent stage wore the same gradient. Clean
// hardware, uniformly the colour of its own paint from the ground up, is one of
// the loudest tells that a surface render was assembled rather than used.
//
// So every lit surface on the base is blended toward the regolith by how low it
// sits. Measured in REAL METERS off local grade and not as a fraction of the
// model, because that's how the physics works: dust is thrown to about the same
// height whether the thing standing in it is a 2 m rover or a 105 m guideway,
// so a rover ends up dusty nearly all over and the guideway ends up dusty only
// around the feet of its legs. A fraction-of-model rule would have got the
// rover right and painted the guideway's roof.
// As dark as the ground it came from. Hardware is shaded Lambertian and the soil
// by the regolith BRDF, which at this scene's phase angles returns a quarter to an
// eighth of what a Lambertian surface of the same albedo would — so a dust colour
// picked to LOOK like regolith in a swatch renders several times brighter than the
// regolith beside it, and a dusty footpad came out paler than the hull above it.
// This is the Lambertian albedo that lands on the lit ground's own value across
// the views the base is usually seen from.
const DUST = new THREE.Color('#403c37')
// How far up the dust reaches. Generous for footfall alone; this is a working
// site with vehicles running laps of it and landers coming in.
const DUST_HEIGHT_M = 2.2
// ...and how much of that is the splash zone, coated as heavily as it gets. A
// falloff that starts thinning from the ground up leaves the one band that
// should be unambiguously filthy — tracks, feet, skirts, the bottom of a leg —
// at two thirds strength, which is the height at which the whole effect stops
// being legible at any distance.
const DUST_FULL_M = 0.6
// Blend at grade. Deliberately short of a full coat — this is hardware in
// service, not hardware abandoned, and past about a third the underlying
// material stops reading as itself at all.
const DUST_MAX = 0.3
// Vertical extent, in meters, below which a mesh is taken to be a marking ON
// the ground rather than a surface standing on it — a pit floor, a painted
// lane, a decal. Dust settling on top of the ground is just the ground, and
// tinting these washes out albedos that were chosen to read as dark holes.
const DUST_FLAT_M = 0.03
// Height, in meters, below which a mesh is taken to be INSIDE something rather
// than standing on the regolith, and so exempt from the gradient entirely — the
// buried habitats' vaults and the modules in them. A metre of margin, because
// surface models routinely bed a skirt or a footpad slightly into the ground
// and those are still standing on it.
const DUST_BURIED_M = -1

const DUST_BOX = new THREE.Box3()
const DUST_MAT = new THREE.Matrix4()
const DUST_WANT = new THREE.Color()

// ---------------------------------------------------------------------------
// Paint that looks like paint
// ---------------------------------------------------------------------------
//
// The models here were authored as swatches: pure white hulls, fully saturated
// accent colours, regolith berms in whatever beige looked right in a colour
// picker. Each is reasonable alone, and together they are most of why the base
// read as a toy set. Real hardware under an unfiltered sun does not look like its
// swatch, for three reasons this pass applies to every authored colour, once:
//
//   NOTHING IS WHITE. The best white thermal paints reflect about 85%; anything
//   authored brighter is brighter than any real coating, and it is the first thing
//   to clip.
//
//   NOTHING STAYS SATURATED. Pigments chalk under hard UV and everything carries a
//   film of grey dust, so flown hardware is markedly less saturated than its
//   drawing. Accent colours keep their hue and lose a third of their chroma.
//
//   REGOLITH IS LIT AS REGOLITH. A berm, a printed pad, a spoil heap or a
//   sandbag is made of the ground, and surfaceDetail.ts shades those with the
//   ground's own BRDF. Their authored colour then stops being an albedo and
//   becomes a TINT on the soil's — so it is normalised here to sit near 1, keeping
//   its hue and how much lighter or darker than plain soil its author meant it.
const PAINT_MAX = 0.84
const PAINT_CHROMA = 0.66
// The lightness (linear HSL) the models' regolith swatches centre on; a soil
// material authored at this value is drawn at exactly the ground's own tone.
const SOIL_SWATCH_L = 0.34
const PAINT_HSL = { h: 0, s: 0, l: 0 }

// An authored regolith swatch as a tint on the ground's own albedo: same hue, and
// as much lighter or darker than plain soil as the swatch was than the swatches'
// centre. Clamped, because sintered or churned regolith differs from the soil it
// was made of by tens of percent, never by multiples.
function soilTint(src: THREE.Color): THREE.Color {
  const out = src.clone()
  out.getHSL(PAINT_HSL)
  const tone = THREE.MathUtils.clamp(PAINT_HSL.l / SOIL_SWATCH_L, 0.68, 1.4)
  return out.multiplyScalar(tone / Math.max(PAINT_HSL.l, 1e-3))
}

function realisticPaint(src: THREE.Color, mat: THREE.MeshStandardMaterial): THREE.Color {
  const out = src.clone()
  out.getHSL(PAINT_HSL)
  if (mat.userData.soilFinish) {
    // A soil whose tone rides on vertex colours was normalised where those were
    // built (see soilTint's callers); its material colour is already a tint.
    return mat.vertexColors ? out : soilTint(out)
  }
  if ((mat.metalness ?? 0) <= 0.5) {
    out.setHSL(PAINT_HSL.h, PAINT_HSL.s * PAINT_CHROMA, PAINT_HSL.l)
  }
  const peak = Math.max(out.r, out.g, out.b)
  if (peak > PAINT_MAX) out.multiplyScalar(PAINT_MAX / peak)
  return out
}

// ---------------------------------------------------------------------------
// Per-instance weathering
// ---------------------------------------------------------------------------
//
// The base fields real duplicates: three fission plants of one design, a row of
// identical printed pads, a scatter of the same boulder and the same street
// light over and over. Duplicated hardware is correct — you would build a
// second reactor to the first one's drawings — but duplicated WEAR is not.
// Two units off the same line have been on the surface different lengths of
// time, taken different amounts of dust, and been scuffed by different work,
// and it is that variation the eye uses to read a row of things as several
// objects rather than one object copied. Without it, identical models tile:
// the repeat becomes the most visible thing in the frame.
//
// So every anchored instance shifts its own materials a little, off a seed
// taken from the one thing guaranteed unique and stable per instance — where
// it stands. No plumbing, no props to thread through a dozen call sites, and a
// given unit looks the same on every reload because its site never moves.
const WEATHER_ROUGH = 0.07 // ± roughness, on a 0-1 scale
const WEATHER_VALUE = 0.05 // ± brightness, as a fraction

// Stable, well-mixed and cheap, from a point on the unit sphere. Multipliers
// are the usual irrationals — the point is only that the three axes don't
// alias against each other for directions this close together (every site on
// this base is within a few hundred meters, so the inputs agree to five
// decimals and a weak hash would hand neighbours the same number).
function siteSeed(dir: Vec3): number {
  const s =
    Math.sin(dir[0] * 12.9898 + dir[1] * 78.233 + dir[2] * 37.719) * 43758.5453
  return s - Math.floor(s)
}

// Anchors any model on the globe: seats it at the sampled terrain radius
// along `dir`, orients its +Y to the local surface normal, and makes the
// whole thing a drag-tolerant click/hover target. Shared by per-project
// models and the generic tech-tree site models.
export function SurfaceAnchor({
  dir,
  surfaceRadius,
  scale = (10 * M_TO_UNITS) / UNIT_MAX_DIM,
  frontAz = 0,
  turn = 0,
  noseAlong,
  dim = 1,
  castShadows = true,
  interactive = true,
  onClick,
  onHoverChange,
  children,
}: {
  dir: Vec3 // unit surface direction (declustered)
  // Displaced terrain radius at this direction — seats the model on the
  // rendered ground. Falls back to the analytic-sphere constant.
  surfaceRadius?: number
  // World scale for the whole installation (model + pad). Defaults to a
  // 10 m installation; use projectScale() for a project's true size.
  scale?: number
  // Local azimuth of the model's presentation side; see MODEL_FRONT_AZ.
  frontAz?: number
  // Radians this site is turned off the base's common heading; see BASE_PLAN.
  turn?: number
  // World-space direction of travel, for hardware that is driving rather than
  // parked. Supersedes `frontAz`/`turn`: see headingYaw.
  noseAlong?: Vec3
  // Fraction of full opacity, for taking a whole district down while another
  // race is the subject. 1 leaves every material exactly as authored.
  dim?: number
  // Whether this model may cast a shadow. The sun's shadow camera is a ±400 m
  // orthographic box on the colony (see SHADOW_EXTENT), which is sized for
  // hardware standing on the ground; a caster hundreds of meters UP lands near
  // that edge, and the relay constellation straddles it — two of its three
  // stations inside, one 402 m out. Half a constellation casting shadows and
  // half not is worse than none of it doing so.
  castShadows?: boolean
  // False for base-wide scenery with nothing to select — a boulder, a
  // street light — so it never raycasts a pointer cursor or swallows a
  // click meant for the ground/Moon mesh behind it. Every competitor's own
  // model leaves this at the default so it stays a click/hover target.
  interactive?: boolean
  onClick?: () => void
  onHoverChange?: (hovered: boolean) => void
  children: ReactNode
}) {
  const { position, quaternion } = useMemo(() => {
    const d = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize()
    // Align the model's up with the local surface normal. The leftover yaw
    // from setFromUnitVectors is arbitrary (it depends on where the site sits
    // on the sphere), which left every asset on a random heading — hence the
    // explicit facing correction below.
    const q = new THREE.Quaternion().setFromUnitVectors(MODEL_UP, d)
    const pos = d.clone().multiplyScalar(surfaceRadius ?? SURFACE)
    q.multiply(
      new THREE.Quaternion().setFromAxisAngle(
        MODEL_UP,
        noseAlong ? headingYaw(q, noseAlong) : facingYaw(q, frontAz, turn)
      )
    )
    return { position: pos, quaternion: q }
  }, [dir, surfaceRadius, frontAz, turn, noseAlong])

  // Cast shadows are what actually anchor hardware to the regolith, but three
  // stores the flag per object, so it has to be pushed down the subtree. No
  // dependency list: GLB children mount later (through Suspense), and this is
  // a handful of meshes. The district dim rides along on the same traversal for
  // that same reason — a model that streams in while another race is open has
  // to arrive already dimmed.
  const groupRef = useRef<THREE.Group>(null)
  useEffect(() => {
    const root = groupRef.current
    if (!root) return
    // Forced, rather than trusting whatever the render loop last left behind:
    // this effect runs at commit, and a mesh mounting for the first time (or
    // streaming in out of a GLB's Suspense) has its position set but its world
    // matrix still stale. The dust pass below reads a mesh's height through
    // those matrices, so a stale one bakes the wrong amount of dust onto a
    // material — and since nothing re-renders afterwards, it would stay wrong.
    root.updateWorldMatrix(true, true)
    // Meters, in this model's own local units — the anchor's `scale` is world
    // units per local unit and M_TO_UNITS is world units per meter.
    const localPerM = M_TO_UNITS / scale
    // This unit's own wear, held for its whole subtree so the instance reads as
    // one object that has had one life — not as parts weathered independently.
    const wear = siteSeed(dir)
    const wearRough = (wear - 0.5) * 2 * WEATHER_ROUGH
    const wearValue = 1 + (siteSeed([dir[1], dir[2], dir[0]]) - 0.5) * 2 * WEATHER_VALUE

    root.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const mat = m.material as THREE.Material | undefined
      // Remember what the material asked for before any dim was applied, so
      // full strength means *its* opacity and not a flat 1 — glazing and
      // decals are authored translucent. This has to be recorded before the
      // shadow flags below, which ask whether the material is glazing: once a
      // dim is in effect every material looks translucent, and reading the live
      // opacity would have a dimmed hull stop casting a shadow.
      if (mat && mat.userData.dimBaseOpacity === undefined) {
        mat.userData.dimBaseOpacity = mat.opacity
        mat.userData.dimBaseTransparent = mat.transparent
      }

      // Unlit meshes can neither receive shadows nor be shaded, so having
      // them cast would drop hard silhouettes with no lighting to justify
      // them (thin marker rings, decals).
      const unlit = mat?.type === 'MeshBasicMaterial'
      // Glazing must not cast either. A shadow map is binary — it has no
      // notion of opacity — so a greenhouse dome you can see straight through
      // would black out the ground beneath it exactly like a solid one.
      const glazing =
        !!mat?.userData.dimBaseTransparent && mat.userData.dimBaseOpacity < 0.9
      m.castShadow = castShadows && !unlit && !glazing
      m.receiveShadow = !unlit

      if (!mat) return
      // Shadow lookups that can resolve a footpad, and a surface that is not one
      // flat value from edge to edge. See surfaceDetail.ts.
      finishHardwareMaterial(mat)

      // Dust, thickest at grade and thinning with height (see DUST_HEIGHT_M).
      // Recomputed from a remembered base colour every pass rather than applied
      // once, for the same reason the dim above is: it has to be idempotent, so
      // that a pass which ran before this mesh's transform settled is corrected
      // by the next one instead of leaving a permanent mistake.
      const tint = mat as THREE.MeshStandardMaterial
      const emissive = tint.emissive
        ? tint.emissive.r + tint.emissive.g + tint.emissive.b
        : 0
      if (!unlit && tint.color && emissive < 0.3 && m.geometry) {
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
        const bb = m.geometry.boundingBox
        // The mesh's own box in the MODEL's frame, which is the frame local
        // height is measured in — a geometry-space box would put a flat
        // ground decal's degenerate axis wherever that geometry happens to
        // be authored rather than vertically.
        DUST_MAT.copy(root.matrixWorld).invert().multiply(m.matrixWorld)
        if (bb) DUST_BOX.copy(bb).applyMatrix4(DUST_MAT)
        // Meters above the model's own grade.
        const centreY = bb
          ? (DUST_BOX.min.y + DUST_BOX.max.y) / 2 / localPerM
          : 0
        // Below grade the gradient has nothing to measure. Dust here is a
        // statement about height above the REGOLITH SURFACE — thrown up by
        // boots and wheels and settling back — and a vault liner seven meters
        // down is not low on that surface, it is inside something. Left at its
        // authored colour instead, because otherwise a buried habitat's whole
        // interior clamps to full dust and renders as one uniform brown, which
        // is the opposite of the point. The threshold is a metre rather than
        // zero because plenty of surface models bed a skirt or a foot slightly
        // into the ground, and those are still standing on it.
        if (bb && centreY >= DUST_BURIED_M) {
          if (!mat.userData.dustBaseColor)
            // The kit's parts carry their paint and their dust in the vertices, so
            // the material's own colour is already the neutral it should be.
            mat.userData.dustBaseColor = mat.userData.kit
              ? tint.color.clone()
              : realisticPaint(tint.color, tint)
          const flat = DUST_BOX.max.y - DUST_BOX.min.y < DUST_FLAT_M * localPerM
          const t = Math.min(
            1,
            Math.max(0, (centreY - DUST_FULL_M) / (DUST_HEIGHT_M - DUST_FULL_M))
          )
          // Soil-finished surfaces are already the ground's tone and are lit by
          // its BRDF; blending them toward a Lambertian dust colour would only
          // pull them off it.
          const w =
            flat || mat.userData.kit || mat.userData.soilFinish
              ? 0
              : DUST_MAX * (1 - t) * (1 - t)
          // Dust first, then this unit's own wear over the top of it — the
          // order matters: wear is a property of THIS unit's surface, so it has
          // to modulate what that surface actually looks like now, coating and
          // all, rather than being blended away under a coat of dust.
          DUST_WANT.copy(mat.userData.dustBaseColor)
            .lerp(DUST, w)
            .multiplyScalar(wearValue)
          if (!tint.color.equals(DUST_WANT)) tint.color.copy(DUST_WANT)

          if (tint.roughness !== undefined) {
            if (mat.userData.wearBaseRough === undefined)
              mat.userData.wearBaseRough = tint.roughness
            // Rougher low down as well as browner: the same abrasive that
            // discolours a surface also frosts it. Clamped short of a perfect
            // mirror at one end and of total diffusion at the other, both of
            // which read as a material error rather than as wear.
            const rough = Math.min(
              1,
              Math.max(
                0.04,
                mat.userData.wearBaseRough + wearRough + w * 0.25
              )
            )
            if (tint.roughness !== rough) tint.roughness = rough
          }
        }
      }

      const want = mat.userData.dimBaseOpacity * dim
      // Guarded: writing `transparent` unconditionally would bump the material
      // version every render and force a shader recompile.
      if (mat.opacity !== want) mat.opacity = want
      const wantTransparent = mat.userData.dimBaseTransparent || dim < 1
      if (mat.transparent !== wantTransparent) mat.transparent = wantTransparent
      // depthWrite is left ON while dimmed. A dimmed model with depth writing
      // reads as faded; one without it reads as an x-ray of its own internals,
      // because every part behind the hull shows through.
    })
  })

  return (
    <group
      ref={groupRef}
      position={position}
      quaternion={quaternion}
      scale={scale}
      onClick={
        interactive
          ? (e) => {
              // Stop here so the Moon mesh behind the model doesn't also
              // receive the click and immediately deselect.
              e.stopPropagation()
              if (e.delta <= CLICK_DRAG_TOLERANCE_PX) onClick?.()
            }
          : undefined
      }
      onPointerOver={
        interactive
          ? (e) => {
              e.stopPropagation()
              onHoverChange?.(true)
              document.body.style.cursor = 'pointer'
            }
          : undefined
      }
      onPointerOut={
        interactive
          ? (e) => {
              e.stopPropagation()
              onHoverChange?.(false)
              document.body.style.cursor = 'auto'
            }
          : undefined
      }
    >
      {children}
    </group>
  )
}

type ProjectModelProps = {
  project: Project
  dir: Vec3 // unit surface direction (declustered)
  accent: string
  surfaceRadius?: number
  // Radians this SITE is turned off the base's common heading. It comes from
  // the site's plan entry rather than the project's type, because a site can
  // host a cross-category race — the hardware standing there still has to face
  // the way the plan says that plot faces.
  turn?: number
  // World-space direction this site's hardware is driving, if it is under way
  // rather than parked on its plot. Supersedes `turn`.
  noseAlong?: Vec3
  // Fraction of full opacity — 1 unless another race is the subject and this
  // project's district is being held back.
  dim?: number
  // The model itself is a click/hover target, same as its marker pin — when
  // zoomed in, the installation is the obvious thing to click.
  onSelect?: (id: string) => void
  onHover?: (id: string | null) => void
  // Ground under each of the mass driver's trestle bents, in meters relative to
  // its seat. Sampled by MarkerLayer, which is the layer that holds the terrain
  // sampler; unused by every other project. See MassDriver.
  trackGround?: number[]
  // Without what stands beside it. See MachineModel.
  alone?: boolean
}

export default function ProjectModel({
  project,
  dir,
  accent,
  surfaceRadius,
  turn,
  noseAlong,
  dim,
  onSelect,
  onHover,
  trackGround,
  alone,
}: ProjectModelProps) {
  const machine = project.id in MACHINES
  const frontAz = machine
    ? MACHINE_FRONT_AZ
    : (project.modelURI ? MODEL_FRONT_AZ[project.modelURI] : undefined) ?? 0

  return (
    <SurfaceAnchor
      dir={dir}
      surfaceRadius={surfaceRadius}
      scale={projectScale(project)}
      turn={turn}
      noseAlong={noseAlong}
      dim={dim}
      frontAz={frontAz}
      onClick={() => onSelect?.(project.id)}
      onHoverChange={(h) => onHover?.(h ? project.id : null)}
    >
      {project.modelURI && !machine ? (
        <Suspense
          fallback={
            <ProceduralModel
              project={project}
              accent={accent}
              trackGround={trackGround}
            />
          }
        >
          <GLBModel url={project.modelURI} transform={project.modelTransform} />
        </Suspense>
      ) : (
        <ProceduralModel
          project={project}
          accent={accent}
          trackGround={trackGround}
          alone={alone}
        />
      )}
    </SurfaceAnchor>
  )
}
