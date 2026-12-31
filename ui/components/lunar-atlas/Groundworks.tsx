// The built ground at the two outposts: berms, the crewed pads, and the reactors' cable.
//
// All of it is laid on the rendered terrain vertex by vertex, the way the roads are, and
// lit by the regolith's own law, because all of it but the cable IS regolith. What each
// piece is, and where its measurements come from, is in lib/lunar-atlas/groundworks.ts
// and beside CREWED_PADS in baseplan.ts.
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import {
  CREWED_PADS,
  CREWED_PAD_CORE_R_M,
  CREWED_PAD_CORE_RISE_M,
  CREWED_PAD_R_M,
  crewedPadOf,
  type CrewedPad,
} from '@/lib/lunar-atlas/baseplan'
import { vector3ToLatLon } from '@/lib/lunar-atlas/geo'
import {
  BERM_BASE_M,
  BERM_H_M,
  bermLine,
  reactorCable,
  type PlanPoint,
} from '@/lib/lunar-atlas/groundworks'
import type { TechTree } from '@/lib/lunar-atlas/selectors'
import { M_TO_UNITS } from '@/lib/lunar-atlas/southpole'
import {
  BED,
  GRADED_CACHE_KEY,
  RUBBLE,
  SPOIL,
  buildRubble,
  gradedRegolithShader,
  hash,
  type Rock,
} from './BaseRoads'
import type { ColonyLayout } from './MarkerLayer'
import { EARTHWORK_LIFT_M, padApronRadius, planDir, seat } from './planSeat'
import { rockGeometry } from './rocks'
import { finishHardwareMaterial } from './surfaceDetail'
import type { RadiusAt } from './useTerrainSampler'

const NO_RAYCAST = () => {}

type Mesh = {
  geometry: THREE.BufferGeometry
  origin: THREE.Vector3
  rubble?: THREE.InstancedMesh
}

const heightM = (dir: THREE.Vector3, radiusAt: RadiusAt) => {
  const ll = vector3ToLatLon([dir.x, dir.y, dir.z])
  return radiusAt(ll.lat, ll.lon) / M_TO_UNITS
}

function toGeometry(positions: number[], colors: number[], uvs: number[], index: number[]) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

// ---------------------------------------------------------------------------
// Berms
// ---------------------------------------------------------------------------

// Across a berm, toe to toe, as fractions of its half-width; and how high the pile stands
// there. Pushed-up soil settles into straight flanks and a rounded top.
const BERM_SECTION: [number, number, number][] = [
  [-1.12, 0, 0],
  [-0.94, 0.05, 0.9],
  [-0.72, 0.28, 1],
  [-0.48, 0.55, 1],
  [-0.24, 0.84, 1],
  [-0.08, 0.98, 1],
  [0.08, 0.98, 1],
  [0.24, 0.84, 1],
  [0.48, 0.55, 1],
  [0.72, 0.28, 1],
  [0.94, 0.05, 0.9],
  [1.12, 0, 0],
]
// Meters over which each end runs down to grade.
const BERM_END_M = 3.2

function buildBerm(line: PlanPoint[], seed: number, radiusAt: RadiusAt): Mesh {
  const dirs = line.map((p) => planDir(p.east, p.north))
  const origin = seat(dirs[Math.floor(dirs.length / 2)], radiusAt, 0)
  const positions: number[] = []
  const colors: number[] = []
  const uvs: number[] = []
  const index: number[] = []
  const rocks: Rock[] = []
  const tone = new THREE.Color()
  const step = Math.hypot(line[1].east - line[0].east, line[1].north - line[0].north)
  const length = step * (line.length - 1)

  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)]
    const b = line[Math.min(line.length - 1, i + 1)]
    const len = Math.hypot(b.east - a.east, b.north - a.north)
    const ne = -(b.north - a.north) / len
    const nn = (b.east - a.east) / len
    const along = i * step
    const end = Math.min(1, along / BERM_END_M, (length - along) / BERM_END_M)
    const level = Math.sqrt(Math.max(0, end)) * (0.92 + 0.14 * hash(seed + i * 0.37))
    const half = (BERM_BASE_M / 2) * (0.55 + 0.45 * Math.max(0, end))

    BERM_SECTION.forEach(([t, h, alpha], k) => {
      // Blade-loads of soil, so the flanks are lumpy at about a stride.
      const lump = (hash(seed * 3.1 + i * 7.7 + k * 13.3) - 0.5) * 0.16 * h
      const off = half * (t + (hash(seed + i * 3.3 + k * 5.9) - 0.5) * 0.06)
      const dir = planDir(p.east + ne * off, p.north + nn * off)
      const v = seat(dir, radiusAt, EARTHWORK_LIFT_M + (h * BERM_H_M + lump) * level).sub(origin)
      positions.push(v.x, v.y, v.z)
      tone.copy(SPOIL).lerp(RUBBLE, 0.4 + 0.6 * hash(seed + i * 1.9 + k * 2.3))
      const s = 0.94 + 0.1 * hash(seed + i * 11.3 + k * 3.7)
      colors.push(tone.r * s, tone.g * s, tone.b * s, alpha)
      uvs.push(off / 5, along / 5)
      if (i > 0 && k > 0) {
        const n = BERM_SECTION.length
        const r0 = (i - 1) * n + k - 1
        const r1 = i * n + k - 1
        index.push(r0, r1, r1 + 1, r0, r1 + 1, r0 + 1)
      }
    })

    for (let k = 0; k < 3; k++) {
      const n = seed * 17 + i * 29 + k * 7
      const t = (hash(n) - 0.5) * 2.1
      const h = Math.max(0, 1 - Math.abs(t) * 1.04)
      const dir = planDir(p.east + ne * half * t, p.north + nn * half * t)
      rocks.push({
        pos: seat(dir, radiusAt, EARTHWORK_LIFT_M + h * BERM_H_M * level * 0.94),
        sizeM: 0.12 + 0.5 * hash(n + 1) ** 3,
        tone: hash(n + 2),
      })
    }
  })
  return {
    geometry: toGeometry(positions, colors, uvs, index),
    origin,
    rubble: buildRubble(rocks, origin, rockGeometry(1, 2)),
  }
}

// ---------------------------------------------------------------------------
// The crewed pads
// ---------------------------------------------------------------------------

// Fill under the downhill side runs out at a slope loose soil holds.
const SKIRT_RUN = 2.2
const PAD_SPOKES = 128

function buildPad(pad: CrewedPad, radiusAt: RadiusAt): Mesh {
  const at = (r: number, a: number) =>
    planDir(pad.east + Math.cos(a) * r, pad.north + Math.sin(a) * r)
  // Level, at the height of the highest ground under it.
  const top = padApronRadius(pad, radiusAt) / M_TO_UNITS
  const origin = planDir(pad.east, pad.north).multiplyScalar(top * M_TO_UNITS)
  const rings: { r: number; rise: number }[] = [
    { r: 0.01, rise: CREWED_PAD_CORE_RISE_M },
    { r: CREWED_PAD_CORE_R_M * 0.5, rise: CREWED_PAD_CORE_RISE_M },
    { r: CREWED_PAD_CORE_R_M - 0.04, rise: CREWED_PAD_CORE_RISE_M },
    { r: CREWED_PAD_CORE_R_M, rise: 0 },
    { r: (CREWED_PAD_CORE_R_M + CREWED_PAD_R_M) / 2, rise: 0 },
    { r: CREWED_PAD_R_M - 0.5, rise: 0 },
    { r: CREWED_PAD_R_M, rise: -0.03 },
  ]
  const skirt = [0.2, 0.45, 0.7, 0.9, 1]
  const rows = rings.length + skirt.length
  const positions: number[] = []
  const colors: number[] = []
  const uvs: number[] = []
  const index: number[] = []
  const paved = BED.clone().multiplyScalar(0.93)
  for (let s = 0; s < PAD_SPOKES; s++) {
    const a = (s / PAD_SPOKES) * Math.PI * 2
    const push = (r: number, h: number, tone: THREE.Color, k: number, alpha: number) => {
      const v = at(r, a)
        .multiplyScalar(h * M_TO_UNITS)
        .sub(origin)
      positions.push(v.x, v.y, v.z)
      colors.push(tone.r * k, tone.g * k, tone.b * k, alpha)
      uvs.push(0.5 + (Math.cos(a) * r) / PAD_TILE_M, 0.5 + (Math.sin(a) * r) / PAD_TILE_M)
    }
    for (const ring of rings) push(ring.r, top + ring.rise, paved, 1, 1)
    const drop = Math.max(0, top - heightM(at(CREWED_PAD_R_M + 1, a), radiusAt))
    const run = 0.8 + drop * SKIRT_RUN + hash(s * 0.71) * 0.5
    for (const t of skirt) {
      const r = CREWED_PAD_R_M + run * t
      const ground = heightM(at(r, a), radiusAt) + EARTHWORK_LIFT_M
      const h = Math.max(ground, top - 0.03 - drop * t * 1.05)
      const lump = t < 1 ? (hash(s * 5.3 + t * 91) - 0.5) * 0.12 * Math.min(1, drop) : 0
      push(r, h + lump, SPOIL, 0.94 + 0.1 * hash(s * 3.1 + t * 17), t === 1 ? 0 : 1)
    }
  }
  for (let s = 0; s < PAD_SPOKES; s++) {
    const n = ((s + 1) % PAD_SPOKES) * rows
    for (let k = 0; k < rows - 1; k++) {
      const i = s * rows + k
      index.push(i, i + 1, n + k + 1, i, n + k + 1, n + k)
    }
  }
  return { geometry: toGeometry(positions, colors, uvs, index), origin }
}

// The paving, one texture across a whole pad: laid tiles in the core, and passes
// of a sintering head on the apron.
const PAD_TILE_M = 2 * CREWED_PAD_R_M + 8
function pavingTexture(): THREE.Texture | null {
  const SIZE = 2048
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const c = canvas.getContext('2d')
  if (!c) return null
  const px = SIZE / PAD_TILE_M
  const mid = SIZE / 2
  c.fillStyle = '#ffffff'
  c.fillRect(0, 0, SIZE, SIZE)
  // Apron: overlapping rings, each a pass of the machine, none quite the same tone.
  const PASS_M = 1.5
  for (let r = CREWED_PAD_R_M + 1; r > CREWED_PAD_CORE_R_M; r -= PASS_M) {
    const parts = 9
    for (let i = 0; i < parts; i++) {
      const v = Math.round(238 + 14 * hash(r * 3.7 + i * 1.9))
      const from = ((i + hash(r) * 0.8) / parts) * Math.PI * 2
      c.beginPath()
      c.strokeStyle = `rgb(${v},${v},${v - 2})`
      c.lineWidth = PASS_M * px
      c.arc(mid, mid, (r - PASS_M / 2) * px, from, from + (Math.PI * 2) / parts + 0.01)
      c.stroke()
    }
    c.beginPath()
    c.strokeStyle = 'rgba(120,118,113,0.28)'
    c.lineWidth = Math.max(1, 0.03 * px)
    c.arc(mid, mid, r * px, 0, Math.PI * 2)
    c.stroke()
  }
  // Core: square tiles in courses, joints showing.
  c.save()
  c.beginPath()
  c.arc(mid, mid, CREWED_PAD_CORE_R_M * px, 0, Math.PI * 2)
  c.clip()
  const T = 0.9
  for (let x = -14; x <= 14; x++) {
    for (let y = -14; y <= 14; y++) {
      const v = Math.round(206 + 26 * hash(x * 12.9 + y * 78.2))
      c.fillStyle = `rgb(${v},${v},${v - 3})`
      const ox = (y & 1 ? T / 2 : 0) + x * T
      c.fillRect(mid + ox * px + 1, mid + y * T * px + 1, T * px - 2, T * px - 2)
    }
  }
  c.restore()
  // Engines have been here: the middle is swept clean and baked a little darker.
  const g = c.createRadialGradient(mid, mid, 0, mid, mid, 9 * px)
  g.addColorStop(0, 'rgba(120,116,110,0.32)')
  g.addColorStop(1, 'rgba(120,116,110,0)')
  c.fillStyle = g
  c.fillRect(0, 0, SIZE, SIZE)
  const t = new THREE.CanvasTexture(canvas)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 16
  return t
}

// ---------------------------------------------------------------------------
// The reactors' cable
// ---------------------------------------------------------------------------

const CABLE_R_M = 0.07

function buildCable(radiusAt: RadiusAt): Mesh | null {
  const line = reactorCable()
  if (line.length < 2) return null
  const pts = line.map((p) => seat(planDir(p.east, p.north), radiusAt, CABLE_R_M + 0.02))
  const origin = pts[Math.floor(pts.length / 2)].clone()
  // In meters while it is built, so the curve is not solved at the edge of float32.
  const curve = new THREE.CatmullRomCurve3(
    pts.map((p) => p.clone().sub(origin).divideScalar(M_TO_UNITS))
  )
  const geometry = new THREE.TubeGeometry(curve, pts.length * 2, CABLE_R_M, 6)
  geometry.scale(M_TO_UNITS, M_TO_UNITS, M_TO_UNITS)
  return { geometry, origin }
}

// ---------------------------------------------------------------------------

const present = (o?: number) => (o === undefined ? 1 : o)

export default function Groundworks({
  trees,
  layout,
  radiusAt,
  presence,
}: {
  trees: TechTree[]
  layout: ColonyLayout
  radiusAt?: RadiusAt | null
  // Each district's presence on the timeline, by hardware type: nothing is dug or paved
  // before what it serves arrives.
  presence?: Map<string, number>
}) {
  const berms = useMemo(() => {
    if (!radiusAt) return []
    const race = layout.districtOwner.get('lander')
    const field = trees.find((t) => t.raceId === race)?.projects ?? []
    return field.flatMap((p) => {
      const slot = crewedPadOf(p.id) ? undefined : layout.plots.get(p.id)?.slot
      return slot
        ? [buildBerm(bermLine(slot), p.id.length * 31 + p.id.charCodeAt(0), radiusAt)]
        : []
    })
  }, [trees, layout, radiusAt])
  const pads = useMemo(
    () => (radiusAt ? CREWED_PADS.map((p) => buildPad(p, radiusAt)) : []),
    [radiusAt]
  )
  const cable = useMemo(() => (radiusAt ? buildCable(radiusAt) : null), [radiusAt])
  const paving = useMemo(pavingTexture, [])
  const cableMaterial = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ color: '#191a1d', roughness: 0.8 })
    finishHardwareMaterial(m)
    return m
  }, [])

  useEffect(
    () => () =>
      berms.forEach((b) => {
        b.geometry.dispose()
        ;(b.rubble?.material as THREE.Material | undefined)?.dispose()
        b.rubble?.dispose()
      }),
    [berms]
  )
  useEffect(() => () => pads.forEach((p) => p.geometry.dispose()), [pads])
  useEffect(() => () => cable?.geometry.dispose(), [cable])
  useEffect(() => () => paving?.dispose(), [paving])
  useEffect(() => () => cableMaterial.dispose(), [cableMaterial])

  const landing = present(presence?.get('lander'))
  const power = present(presence?.get('power'))
  return (
    <group>
      {landing > 0 &&
        berms.map((b, i) => (
          <group key={i} position={b.origin}>
            <mesh geometry={b.geometry} castShadow receiveShadow raycast={NO_RAYCAST}>
              <GradedMaterial opacity={landing} />
            </mesh>
            {b.rubble && landing >= 1 && <primitive object={b.rubble} />}
          </group>
        ))}
      {landing > 0 &&
        pads.map((pad, i) => (
          <mesh
            key={i}
            position={pad.origin}
            geometry={pad.geometry}
            castShadow
            receiveShadow
            raycast={NO_RAYCAST}
          >
            <GradedMaterial opacity={landing} map={paving} />
          </mesh>
        ))}
      {power > 0 && cable && (
        <mesh
          position={cable.origin}
          geometry={cable.geometry}
          material={cableMaterial}
          castShadow
          receiveShadow
          raycast={NO_RAYCAST}
        />
      )}
    </group>
  )
}

function GradedMaterial({ opacity, map }: { opacity: number; map?: THREE.Texture | null }) {
  return (
    <meshStandardMaterial
      map={map ?? undefined}
      vertexColors
      roughness={0.97}
      metalness={0}
      transparent
      opacity={opacity}
      onBeforeCompile={gradedRegolithShader}
      customProgramCacheKey={GRADED_CACHE_KEY}
    />
  )
}
