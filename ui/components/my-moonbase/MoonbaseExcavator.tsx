// The My Moonbase excavator: a full-size electric lunar excavator on four
// track pods, built for a 2 x 2 lot (12 m). It digs on a loop: reach, bite,
// drag, curl, lift, swing to the spoil pile, dump, swing back.
//
// Authored in meters with the slew bearing at the origin, the arm reaching
// along +X and +Y up. The arm is posed by forward kinematics each frame, so
// the hydraulic rams can be aimed between the two bodies they join. Every
// point of the cycle stays inside a 5.9 m radius so the swing never leaves
// the lot.
import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { rockGeometry } from '@/components/lunar-atlas/rocks'

type V2 = [number, number]
type V3 = [number, number, number]
// Absolute angles in the arm's plane, measured off +X; slew is about +Y.
type Pose = [slew: number, boom: number, stick: number, bucket: number]

const ARM_Z = 0.55
const SHOULDER: V2 = [1.15, 2.15]
const BOOM_L = 2.95
const STICK_L = 2.15

const POD_L = 2.3
const POD_R = 0.42
const POD_W = 0.62
const SHOE_T = 0.07
const POD_Y = POD_R + SHOE_T
const POD_X = 1.35
const POD_Z = 1.45
const SHOE_PITCH = 0.165

const LUNAR_G = 1.62

const REACH: Pose = [0, 0.3, -0.95, -1.2]
const BITE: Pose = [0, 0.2, -1.38, -1.6]
const DRAG: Pose = [0, 0.12, -1.72, -2.45]
const CURL: Pose = [0, 0.24, -1.7, -3.05]
const LIFT: Pose = [0, 0.6, -1.5, -3.05]
const SWING: Pose = [1.2, 0.6, -1.45, -3.0]
const DUMP: Pose = [1.2, 0.5, -1.05, -0.85]

const DIG_KEYS: { at: number; pose: Pose }[] = [
  { at: 0, pose: REACH },
  { at: 0.12, pose: BITE },
  { at: 0.26, pose: DRAG },
  { at: 0.36, pose: CURL },
  { at: 0.48, pose: LIFT },
  { at: 0.62, pose: SWING },
  { at: 0.74, pose: DUMP },
  { at: 0.84, pose: DUMP },
  { at: 1, pose: REACH },
]

const DUMP_START = 0.72
const DUMP_SPREAD = 0.1
const SPILL_COUNT = 14
const SPILL_TUMBLE_AXIS = new THREE.Vector3(1, 1, 0.4).normalize()

const BUCKET_W = 1.2
const BUCKET_MOUTH: V2 = [0.52, -0.08]
const BUCKET_OUTER: V2[] = [
  [-0.14, 0.2],
  [0.25, 0.34],
  [0.62, 0.3],
  [0.9, 0.12],
  [1.06, -0.14],
  [1.06, -0.36],
  [1.0, -0.48],
]
const BUCKET_INNER: V2[] = [
  [0.9, -0.4],
  [0.92, -0.18],
  [0.8, 0.02],
  [0.56, 0.16],
  [0.26, 0.18],
  [0.02, 0.06],
  [-0.14, -0.06],
]

function hash(n: number): number {
  const s = Math.sin(n * 127.1) * 43758.5453
  return s - Math.floor(s)
}

function smooth(x: number): number {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}

function rotate(a: number, x: number, y: number, out: THREE.Vector2): THREE.Vector2 {
  const c = Math.cos(a)
  const s = Math.sin(a)
  return out.set(x * c - y * s, x * s + y * c)
}

function digPose(cycle: number, out: Pose): Pose {
  let i = 0
  while (i < DIG_KEYS.length - 2 && cycle >= DIG_KEYS[i + 1].at) i++
  const a = DIG_KEYS[i]
  const b = DIG_KEYS[i + 1]
  const f = smooth((cycle - a.at) / (b.at - a.at))
  for (let k = 0; k < 4; k++) out[k] = a.pose[k] + (b.pose[k] - a.pose[k]) * f
  return out
}

// How full the bucket is through the cycle.
function bucketLoad(cycle: number): number {
  if (cycle < DUMP_START) return smooth((cycle - 0.14) / 0.2)
  return 1 - smooth((cycle - DUMP_START) / DUMP_SPREAD)
}

// Where the bucket mouth sits at the dump pose, in the lot's frame.
function dumpMouth(): THREE.Vector3 {
  const [slew, boom, stick, bucket] = DUMP
  const e = rotate(boom, BOOM_L, 0, new THREE.Vector2()).add(new THREE.Vector2(...SHOULDER))
  const w = rotate(stick, STICK_L, 0, new THREE.Vector2()).add(e)
  const m = rotate(bucket, BUCKET_MOUTH[0], BUCKET_MOUTH[1], new THREE.Vector2()).add(w)
  return new THREE.Vector3(m.x, m.y, ARM_Z).applyAxisAngle(new THREE.Vector3(0, 1, 0), slew)
}

// ---------------------------------------------------------------------------
// Shared geometry and materials, built once for every excavator on the plot
// ---------------------------------------------------------------------------

// A curved arm member as one extruded side profile: a spline centre line with
// a width at each control point, rounded ends, and Warren-truss cut-outs
// between `trusses` [from, to, count] (as fractions of the length).
function armGeometry(
  centre: V2[],
  widths: number[],
  depth: number,
  trusses: [number, number, number][]
) {
  const curve = new THREE.SplineCurve(centre.map(([x, y]) => new THREE.Vector2(x, y)))
  const widthAt = (u: number) => {
    const t = u * (widths.length - 1)
    const i = Math.min(widths.length - 2, Math.floor(t))
    return widths[i] + (widths[i + 1] - widths[i]) * (t - i)
  }
  const at = (u: number, v: number) => {
    const p = curve.getPointAt(u)
    const t = curve.getTangentAt(u)
    return new THREE.Vector2(p.x - t.y * v, p.y + t.x * v)
  }
  const cap = (u: number, from: number) => {
    const p = curve.getPointAt(u)
    const t = curve.getTangentAt(u)
    const r = widthAt(u) / 2
    const start = Math.atan2(t.x, -t.y) + from
    return Array.from({ length: 9 }, (_, k) => {
      const a = start - (k / 8) * Math.PI
      return new THREE.Vector2(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r)
    })
  }
  const steps = 48
  const top = Array.from({ length: steps + 1 }, (_, i) => at(i / steps, widthAt(i / steps) / 2))
  const bottom = Array.from({ length: steps + 1 }, (_, i) =>
    at(1 - i / steps, -widthAt(1 - i / steps) / 2)
  )
  const outline = [...top.slice(0, -1), ...cap(1, 0), ...bottom.slice(1, -1), ...cap(0, Math.PI)]

  const solid = new THREE.Shape(outline)
  const cut = new THREE.Shape(outline)
  const margin = 0.09
  const tri = (pts: THREE.Vector2[]) => {
    const c = pts.reduce((acc, p) => acc.add(p), new THREE.Vector2()).divideScalar(pts.length)
    cut.holes.push(new THREE.Path(pts.map((p) => p.clone().lerp(c, 0.26))))
  }
  for (const [u0, u1, count] of trusses) {
    const step = (u1 - u0) / count
    for (let k = 0; k < count; k++) {
      const a = u0 + k * step
      const b = a + step
      const m = (a + b) / 2
      const h = (u: number) => widthAt(u) / 2 - margin
      tri([at(a, -h(a)), at(b, -h(b)), at(m, h(m))])
      if (k < count - 1) tri([at(m, h(m)), at(m + step, h(m + step)), at(b, -h(b))])
    }
  }

  const body = new THREE.ExtrudeGeometry(cut, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 8,
  })
  body.translate(0, 0, -depth / 2)
  const web = new THREE.ExtrudeGeometry(solid, { depth: depth * 0.3, bevelEnabled: false })
  web.translate(0, 0, -depth * 0.15)

  // Hydraulic lines along the top edge, either side of centre.
  const hoses = [-1, 1].map((side) => {
    const pts = Array.from({ length: 16 }, (_, i) => {
      const u = 0.06 + (i / 15) * 0.86
      const p = at(u, widthAt(u) / 2 + 0.04)
      return new THREE.Vector3(p.x, p.y, side * depth * 0.28)
    })
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.024, 6, false)
  })
  return { body, web, hoses }
}

function bucketGeometry() {
  const toVec = (pts: V2[]) => pts.map(([x, y]) => new THREE.Vector2(x, y))
  const shell = new THREE.ExtrudeGeometry(
    new THREE.Shape(toVec([...BUCKET_OUTER, ...BUCKET_INNER])),
    {
      depth: BUCKET_W - 0.08,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.015,
      bevelSegments: 1,
    }
  )
  shell.translate(0, 0, -(BUCKET_W - 0.08) / 2)
  const side = new THREE.ExtrudeGeometry(
    new THREE.Shape(toVec([...BUCKET_OUTER, [-0.14, -0.06]])),
    {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 1,
    }
  )
  side.translate(0, 0, -0.025)
  return { shell, side }
}

const boxCache = new Map<string, THREE.BufferGeometry>()
function rbox(w: number, h: number, d: number, r = 0.06): THREE.BufferGeometry {
  const key = `${w}:${h}:${d}:${r}`
  let geo = boxCache.get(key)
  if (!geo) {
    geo = new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2) - 1e-4)
    boxCache.set(key, geo)
  }
  return geo
}

const cylCache = new Map<string, THREE.BufferGeometry>()
function cyl(r: number, h: number, seg = 20): THREE.BufferGeometry {
  const key = `${r}:${h}:${seg}`
  let geo = cylCache.get(key)
  if (!geo) {
    geo = new THREE.CylinderGeometry(r, r, h, seg)
    cylCache.set(key, geo)
  }
  return geo
}

function buildParts() {
  const glow = (color: string, intensity: number) =>
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: intensity,
      toneMapped: false,
    })
  const mat = {
    shell: new THREE.MeshPhysicalMaterial({
      color: '#eef0f2',
      roughness: 0.34,
      metalness: 0.04,
      clearcoat: 0.7,
      clearcoatRoughness: 0.22,
    }),
    satin: new THREE.MeshStandardMaterial({ color: '#dfe3e8', roughness: 0.48, metalness: 0.08 }),
    panel: new THREE.MeshStandardMaterial({ color: '#b9bfc8', roughness: 0.55, metalness: 0.15 }),
    graphite: new THREE.MeshStandardMaterial({
      color: '#2b3038',
      roughness: 0.55,
      metalness: 0.45,
    }),
    // The plot has no environment map, so anything near fully metallic renders black.
    steel: new THREE.MeshStandardMaterial({ color: '#b4bac3', roughness: 0.38, metalness: 0.5 }),
    chrome: new THREE.MeshStandardMaterial({ color: '#e8ecf0', roughness: 0.18, metalness: 0.55 }),
    bucket: new THREE.MeshStandardMaterial({ color: '#a7aeb7', roughness: 0.5, metalness: 0.3 }),
    rubber: new THREE.MeshStandardMaterial({ color: '#16171a', roughness: 0.92 }),
    shoe: new THREE.MeshStandardMaterial({ color: '#25272c', roughness: 0.7, metalness: 0.35 }),
    visor: new THREE.MeshPhysicalMaterial({
      color: '#0b1620',
      roughness: 0.06,
      metalness: 0.5,
      clearcoat: 1,
    }),
    dish: new THREE.MeshStandardMaterial({
      color: '#eef0f2',
      roughness: 0.4,
      metalness: 0.1,
      side: THREE.DoubleSide,
    }),
    coreGlass: new THREE.MeshStandardMaterial({
      color: '#7cc4ff',
      emissive: '#2a8cff',
      emissiveIntensity: 0.6,
      roughness: 0.05,
      metalness: 0.2,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    }),
    core: glow('#3a9dff', 2.4),
    led: glow('#4fb2ff', 3.2),
    lamp: glow('#fff4dc', 2.6),
    tail: glow('#ff3b3b', 2),
    beacon: glow('#ffb454', 2.2),
    regolith: new THREE.MeshStandardMaterial({
      color: '#b3ada5',
      vertexColors: true,
      roughness: 1,
      metalness: 0,
    }),
    spoil: new THREE.MeshStandardMaterial({ color: '#a39d95', roughness: 1, flatShading: true }),
    pit: new THREE.MeshStandardMaterial({
      color: '#4a4641',
      roughness: 1,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
    pitRim: new THREE.MeshStandardMaterial({
      color: '#7c7770',
      roughness: 1,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  }

  const boom = armGeometry(
    [
      [-0.32, -0.08],
      [0, 0],
      [1.55, 0.55],
      [BOOM_L, 0],
    ],
    [0.5, 0.62, 0.74, 0.42],
    0.44,
    [
      [0.17, 0.44, 3],
      [0.6, 0.88, 3],
    ]
  )
  const stick = armGeometry(
    [
      [-0.6, 0.2],
      [0, 0],
      [1.1, -0.05],
      [STICK_L, 0],
    ],
    [0.42, 0.5, 0.44, 0.32],
    0.36,
    [[0.38, 0.82, 3]]
  )

  // A heap of loose regolith: a lathed mound, roughened with smooth noise
  // keyed on position so the lathe's seam stays closed.
  const heap = new THREE.LatheGeometry(
    [
      [1.7, -0.05],
      [1.55, 0.05],
      [1.3, 0.2],
      [0.95, 0.44],
      [0.6, 0.66],
      [0.25, 0.8],
      [0, 0.82],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    28
  )
  const pos = heap.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const n = Math.sin(x * 3.1 + y * 2.3) + Math.sin(z * 2.7 - x * 1.4) + Math.sin(y * 6 + z * 2.1)
    const k = 1 + n * 0.045
    pos.setXYZ(i, x * k, y > 0.01 ? y * (1 + n * 0.06) : y, z * k)
  }
  heap.computeVertexNormals()

  const tooth = new THREE.ConeGeometry(0.05, 0.2, 4)
  const dishGeo = new THREE.SphereGeometry(0.3, 20, 8, 0, Math.PI * 2, 0, 0.85)
  const disc = new THREE.CircleGeometry(1, 40)
  const ring = new THREE.RingGeometry(1, 1.32, 40)
  const unitBox = new THREE.BoxGeometry(1, 1, 1)

  return {
    mat,
    boom,
    stick,
    bucket: bucketGeometry(),
    heap,
    tooth,
    dishGeo,
    disc,
    ring,
    unitBox,
  }
}

type Parts = ReturnType<typeof buildParts>
let partsCache: Parts | null = null
function getParts(): Parts {
  return (partsCache ??= buildParts())
}

// ---------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------

function Box({
  size,
  position,
  rotation,
  r,
  material,
}: {
  size: V3
  position: V3
  rotation?: V3
  r?: number
  material: THREE.Material
}) {
  return (
    <mesh
      geometry={rbox(size[0], size[1], size[2], r)}
      position={position}
      rotation={rotation}
      material={material}
    />
  )
}

// A cylinder lying along Z (a pin, a hub, a wheel).
function Pin({
  r,
  length,
  position,
  material,
  seg = 20,
}: {
  r: number
  length: number
  position: V3
  material: THREE.Material
  seg?: number
}) {
  return (
    <mesh
      geometry={cyl(r, length, seg)}
      position={position}
      rotation={[Math.PI / 2, 0, 0]}
      material={material}
    />
  )
}

// A beam between two fixed points.
function Beam({
  from,
  to,
  thick,
  material,
}: {
  from: V3
  to: V3
  thick: [number, number]
  material: THREE.Material
}) {
  const { position, quaternion, length } = useMemo(() => {
    const a = new THREE.Vector3(...from)
    const b = new THREE.Vector3(...to)
    const dir = b.clone().sub(a)
    return {
      position: a.clone().add(b).multiplyScalar(0.5),
      quaternion: new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        dir.clone().normalize()
      ),
      length: dir.length(),
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...from, ...to])
  return (
    <mesh
      geometry={rbox(thick[0], length, thick[1], 0.05)}
      position={position}
      quaternion={quaternion}
      material={material}
    />
  )
}

function stadiumPoint(s: number) {
  const a = POD_L / 2 - POD_R
  const straight = 2 * a
  const arc = Math.PI * POD_R
  const total = 2 * straight + 2 * arc
  let d = ((s % total) + total) % total
  if (d < straight) return { x: -a + d, y: -POD_R, angle: 0 }
  d -= straight
  if (d < arc) {
    const t = -Math.PI / 2 + d / POD_R
    return { x: a + Math.cos(t) * POD_R, y: Math.sin(t) * POD_R, angle: t + Math.PI / 2 }
  }
  d -= arc
  if (d < straight) return { x: a - d, y: POD_R, angle: Math.PI }
  d -= straight
  const t = Math.PI / 2 + d / POD_R
  return { x: -a + Math.cos(t) * POD_R, y: Math.sin(t) * POD_R, angle: t + Math.PI / 2 }
}

const POD_CENTRES: V3[] = [
  [POD_X, POD_Y, POD_Z],
  [POD_X, POD_Y, -POD_Z],
  [-POD_X, POD_Y, POD_Z],
  [-POD_X, POD_Y, -POD_Z],
]

// Every track shoe and grouser on all four pods, as two instanced meshes.
function TrackShoes() {
  const { mat } = getParts()
  const shoesRef = useRef<THREE.InstancedMesh>(null)
  const grousersRef = useRef<THREE.InstancedMesh>(null)
  const perimeter = 2 * (POD_L - 2 * POD_R) + 2 * Math.PI * POD_R
  const perPod = Math.round(perimeter / SHOE_PITCH)
  const count = perPod * POD_CENTRES.length

  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    const p = new THREE.Vector3()
    const one = new THREE.Vector3(1, 1, 1)
    let i = 0
    for (const [cx, cy, cz] of POD_CENTRES) {
      for (let k = 0; k < perPod; k++) {
        const pt = stadiumPoint((k / perPod) * perimeter)
        const nx = Math.sin(pt.angle)
        const ny = -Math.cos(pt.angle)
        q.setFromEuler(e.set(0, 0, pt.angle))
        p.set(cx + pt.x + nx * (SHOE_T / 2), cy + pt.y + ny * (SHOE_T / 2), cz)
        shoesRef.current?.setMatrixAt(i, m.compose(p, q, one))
        p.set(cx + pt.x + nx * (SHOE_T + 0.02), cy + pt.y + ny * (SHOE_T + 0.02), cz)
        grousersRef.current?.setMatrixAt(i, m.compose(p, q, one))
        i++
      }
    }
    if (shoesRef.current) shoesRef.current.instanceMatrix.needsUpdate = true
    if (grousersRef.current) grousersRef.current.instanceMatrix.needsUpdate = true
  }, [perPod, perimeter])

  return (
    <>
      <instancedMesh ref={shoesRef} args={[rbox(0.14, SHOE_T, POD_W, 0.02), mat.shoe, count]} />
      <instancedMesh
        ref={grousersRef}
        args={[rbox(0.035, 0.045, POD_W - 0.02, 0.01), mat.rubber, count]}
      />
    </>
  )
}

function TrackPod({ position }: { position: V3 }) {
  const { mat } = getParts()
  const a = POD_L / 2 - POD_R
  const outer = Math.sign(position[2])
  const face = (POD_W / 2 + 0.03) * outer
  return (
    <group position={position}>
      {/* the belt's inner run, behind the shoes */}
      <Box
        size={[2 * a, 2 * POD_R - 0.04, POD_W - 0.06]}
        position={[0, 0, 0]}
        r={0.02}
        material={mat.rubber}
      />
      {[-1, 1].map((end) => (
        <group key={end} position={[end * a, 0, 0]}>
          <Pin
            r={POD_R - 0.02}
            length={POD_W - 0.06}
            position={[0, 0, 0]}
            material={mat.graphite}
            seg={28}
          />
          {[-1, 1].map((s) => (
            <group key={s} position={[0, 0, s * (POD_W / 2 + 0.01)]}>
              <Pin
                r={POD_R - 0.1}
                length={0.07}
                position={[0, 0, 0]}
                material={mat.shell}
                seg={32}
              />
              <Pin r={0.15} length={0.1} position={[0, 0, s * 0.02]} material={mat.graphite} />
              <Pin r={0.06} length={0.12} position={[0, 0, s * 0.03]} material={mat.steel} />
            </group>
          ))}
        </group>
      ))}
      {/* road rollers along the bottom run, carrier roller along the top */}
      {[-0.42, 0, 0.42].map((x) => (
        <Pin
          key={x}
          r={0.12}
          length={POD_W + 0.04}
          position={[x, -POD_R + 0.15, 0]}
          material={mat.graphite}
        />
      ))}
      <Pin r={0.08} length={POD_W + 0.02} position={[0, POD_R - 0.1, 0]} material={mat.steel} />
      {/* outboard frame cover with its running light */}
      <Box
        size={[2 * a - 0.42, 0.36, 0.08]}
        position={[0, 0.04, face]}
        r={0.04}
        material={mat.satin}
      />
      <Box
        size={[0.36, 0.035, 0.02]}
        position={[0, 0.12, face + outer * 0.045]}
        r={0.008}
        material={mat.led}
      />
    </group>
  )
}

function Undercarriage() {
  const { mat } = getParts()
  return (
    <group>
      {POD_CENTRES.map((p) => (
        <TrackPod key={p.join(':')} position={p} />
      ))}
      <TrackShoes />
      {/* car body and the four legs out to the pods */}
      <Box size={[2.0, 0.44, 1.5]} position={[0, 0.84, 0]} r={0.1} material={mat.graphite} />
      <Box size={[1.7, 0.08, 1.3]} position={[0, 1.08, 0]} r={0.03} material={mat.satin} />
      {POD_CENTRES.map(([x, , z]) => (
        <Beam
          key={`${x}:${z}`}
          from={[Math.sign(x) * 0.7, 0.84, Math.sign(z) * 0.55]}
          to={[x, POD_Y + 0.08, Math.sign(z) * (POD_Z - POD_W / 2 - 0.02)]}
          thick={[0.32, 0.3]}
          material={mat.graphite}
        />
      ))}
      {/* slew bearing */}
      <Pin r={1.22} length={0.16} position={[0, 1.15, 0]} material={mat.graphite} seg={40} />
      <mesh geometry={cyl(1.25, 0.05, 40)} position={[0, 1.2, 0]} material={mat.steel} />
    </group>
  )
}

function House({ lidarRef }: { lidarRef: RefObject<THREE.Group> }) {
  const { mat, dishGeo } = getParts()
  const left = -1.43
  const right = 1.43
  return (
    <group>
      <mesh geometry={cyl(1.3, 0.07, 40)} position={[0, 1.255, 0]} material={mat.graphite} />
      {/* deck with its running lights */}
      <Box size={[4.3, 0.34, 3.0]} position={[-0.3, 1.45, 0]} r={0.1} material={mat.panel} />
      <Box size={[0.03, 0.05, 2.2]} position={[1.86, 1.42, 0.1]} r={0.01} material={mat.led} />
      {[-1, 1].map((s) => (
        <Box
          key={s}
          size={[3.0, 0.045, 0.03]}
          position={[-0.4, 1.4, s * 1.505]}
          r={0.01}
          material={mat.led}
        />
      ))}

      {/* main shell */}
      <Box size={[2.9, 1.2, 2.85]} position={[-0.75, 2.22, 0]} r={0.22} material={mat.shell} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box
            size={[0.02, 1.0, 0.012]}
            position={[-1.15, 2.22, s * 1.427]}
            r={0.004}
            material={mat.graphite}
          />
          <Box
            size={[2.5, 0.02, 0.012]}
            position={[-0.8, 1.95, s * 1.427]}
            r={0.004}
            material={mat.graphite}
          />
        </group>
      ))}
      <Box size={[2.6, 0.16, 2.55]} position={[-0.8, 2.9, 0]} r={0.06} material={mat.panel} />

      {/* battery bay under glass on the roof */}
      <Box size={[1.5, 0.05, 1.1]} position={[-0.8, 3.0, -0.15]} r={0.02} material={mat.graphite} />
      {[-1, 0, 1].map((ix) =>
        [-1, 1].map((iz) => (
          <Box
            key={`${ix}:${iz}`}
            size={[0.42, 0.08, 0.42]}
            position={[-0.8 + ix * 0.47, 3.06, -0.15 + iz * 0.24]}
            r={0.02}
            material={mat.core}
          />
        ))
      )}
      <Box
        size={[1.6, 0.24, 1.2]}
        position={[-0.8, 3.1, -0.15]}
        r={0.08}
        material={mat.coreGlass}
      />

      {/* core window down the left flank */}
      <Box size={[1.5, 0.62, 0.04]} position={[-1.0, 2.3, left]} r={0.03} material={mat.graphite} />
      <Box
        size={[1.32, 0.46, 0.03]}
        position={[-1.0, 2.3, left - 0.02]}
        r={0.02}
        material={mat.core}
      />
      {[-0.33, 0, 0.33].map((x) => (
        <Box
          key={x}
          size={[0.03, 0.46, 0.02]}
          position={[-1.0 + x, 2.3, left - 0.04]}
          r={0.005}
          material={mat.graphite}
        />
      ))}

      {/* cooling grille and access step on the right flank */}
      {Array.from({ length: 8 }, (_, i) => (
        <Box
          key={i}
          size={[0.05, 0.5, 0.03]}
          position={[-1.95 + i * 0.1, 2.25, right + 0.01]}
          r={0.01}
          material={mat.graphite}
        />
      ))}
      {[1.72, 1.9].map((y, i) => (
        <Box
          key={y}
          size={[0.4, 0.04, 0.18]}
          position={[0.2 - i * 0.05, y, right + 0.1]}
          r={0.015}
          material={mat.graphite}
        />
      ))}

      {/* head module, front left: visor, lamps, stereo cameras, chin light */}
      <Box size={[1.5, 1.0, 1.42]} position={[1.2, 2.13, -0.72]} r={0.24} material={mat.shell} />
      <Box size={[0.1, 0.34, 1.12]} position={[1.94, 2.3, -0.72]} r={0.04} material={mat.visor} />
      <Box
        size={[0.14, 0.05, 1.18]}
        position={[1.94, 2.49, -0.72]}
        r={0.02}
        material={mat.graphite}
      />
      {[-1, 1].map((s) => (
        <Box
          key={s}
          size={[0.06, 0.07, 0.26]}
          position={[1.9, 2.58, -0.72 + s * 0.44]}
          r={0.02}
          material={mat.lamp}
        />
      ))}
      <Box
        size={[0.14, 0.08, 0.7]}
        position={[1.7, 2.68, -0.72]}
        r={0.03}
        material={mat.graphite}
      />
      {[-1, 1].map((s) => (
        <mesh
          key={s}
          geometry={cyl(0.03, 0.03, 12)}
          position={[1.78, 2.68, -0.72 + s * 0.26]}
          rotation={[0, 0, Math.PI / 2]}
          material={mat.visor}
        />
      ))}
      <Box size={[0.55, 0.26, 1.36]} position={[1.72, 1.66, -0.72]} r={0.1} material={mat.satin} />
      <Box size={[0.03, 0.05, 1.0]} position={[2.0, 1.64, -0.72]} r={0.01} material={mat.led} />
      <Box size={[0.42, 0.05, 0.03]} position={[1.78, 1.64, -1.405]} r={0.01} material={mat.led} />

      {/* counterweight */}
      <Box size={[0.8, 1.15, 2.9]} position={[-2.35, 2.12, 0]} r={0.28} material={mat.shell} />
      {[-0.75, -0.25, 0.25, 0.75].map((z) => (
        <Box
          key={z}
          size={[0.02, 0.7, 0.06]}
          position={[-2.755, 2.1, z]}
          r={0.008}
          material={mat.graphite}
        />
      ))}
      {[-1, 1].map((s) => (
        <Box
          key={s}
          size={[0.03, 0.08, 0.32]}
          position={[-2.75, 2.55, s * 1.1]}
          r={0.01}
          material={mat.tail}
        />
      ))}
      <Box size={[0.03, 0.045, 2.2]} position={[-2.755, 1.72, 0]} r={0.01} material={mat.led} />

      {/* roof rails */}
      {[-1.25, 1.25].map((z) => (
        <group key={z}>
          <mesh
            geometry={cyl(0.025, 2.3, 8)}
            position={[-0.85, 3.26, z]}
            rotation={[0, 0, Math.PI / 2]}
            material={mat.graphite}
          />
          {[-1.9, -0.85, 0.2].map((x) => (
            <mesh
              key={x}
              geometry={cyl(0.022, 0.28, 8)}
              position={[x, 3.12, z]}
              material={mat.graphite}
            />
          ))}
        </group>
      ))}

      {/* lidar mast */}
      <mesh geometry={cyl(0.04, 0.7, 10)} position={[-1.9, 3.33, 0.85]} material={mat.steel} />
      <mesh geometry={cyl(0.12, 0.08, 20)} position={[-1.9, 3.7, 0.85]} material={mat.graphite} />
      <group ref={lidarRef} position={[-1.9, 3.79, 0.85]}>
        <mesh geometry={cyl(0.1, 0.09, 20)} material={mat.visor} />
        <Box size={[0.03, 0.04, 0.05]} position={[0.1, 0, 0]} r={0.01} material={mat.led} />
      </group>

      {/* relay dish, tipped up toward Earth */}
      <mesh geometry={cyl(0.04, 0.4, 10)} position={[-2.0, 3.18, -0.85]} material={mat.steel} />
      <group position={[-2.0, 3.42, -0.85]} rotation={[0.5, 0, -0.6]}>
        <mesh
          geometry={dishGeo}
          rotation={[Math.PI, 0, 0]}
          position={[0, 0.25, 0]}
          material={mat.dish}
        />
        <mesh geometry={cyl(0.012, 0.3, 6)} position={[0, 0.18, 0]} material={mat.graphite} />
      </group>

      {/* hazard beacon */}
      <mesh geometry={cyl(0.03, 0.22, 8)} position={[-1.2, 3.09, 1.1]} material={mat.steel} />
      <mesh geometry={cyl(0.07, 0.12, 16)} position={[-1.2, 3.25, 1.1]} material={mat.beacon} />

      {/* boom foot: clevis plates, pin, and the boom-ram lug on the deck */}
      {[-1, 1].map((s) => (
        <Box
          key={s}
          size={[0.8, 0.75, 0.07]}
          position={[SHOULDER[0] - 0.1, SHOULDER[1] - 0.18, ARM_Z + s * 0.27]}
          r={0.03}
          material={mat.panel}
        />
      ))}
      <Pin r={0.1} length={0.7} position={[SHOULDER[0], SHOULDER[1], ARM_Z]} material={mat.steel} />
      <Box
        size={[0.32, 0.16, 0.92]}
        position={[1.55, 1.68, ARM_Z]}
        r={0.04}
        material={mat.graphite}
      />
    </group>
  )
}

function Bucket({ loadRef }: { loadRef: RefObject<THREE.Mesh> }) {
  const { mat, bucket, tooth } = getParts()
  const tip = BUCKET_OUTER[BUCKET_OUTER.length - 1]
  const before = BUCKET_OUTER[BUCKET_OUTER.length - 2]
  const toothAngle = Math.atan2(tip[1] - before[1], tip[0] - before[0]) - Math.PI / 2
  const rock = useMemo(() => rockGeometry(2), [])
  return (
    <group>
      <mesh geometry={bucket.shell} material={mat.bucket} />
      {[-1, 1].map((s) => (
        <mesh
          key={s}
          geometry={bucket.side}
          position={[0, 0, s * (BUCKET_W / 2 - 0.02)]}
          material={mat.satin}
        />
      ))}
      {/* ears up to the pin and the ram lug */}
      {[-1, 1].map((s) => (
        <Box
          key={s}
          size={[0.42, 0.52, 0.05]}
          position={[-0.02, 0.2, s * 0.21]}
          r={0.02}
          material={mat.graphite}
        />
      ))}
      <Pin r={0.07} length={0.5} position={[0, 0, 0]} material={mat.steel} />
      <Pin r={0.05} length={0.5} position={[-0.12, 0.36, 0]} material={mat.steel} />
      {/* wear strips across the back */}
      {[
        [0.62, 0.32, -0.12],
        [0.98, 0.0, -0.95],
      ].map(([x, y, a]) => (
        <Box
          key={x}
          size={[0.06, 0.04, BUCKET_W]}
          position={[x, y, 0]}
          rotation={[0, 0, a]}
          r={0.015}
          material={mat.graphite}
        />
      ))}
      {/* cutting edge and teeth */}
      <Box
        size={[0.06, 0.12, BUCKET_W + 0.02]}
        position={[tip[0] - 0.01, tip[1] + 0.03, 0]}
        rotation={[0, 0, toothAngle]}
        r={0.015}
        material={mat.graphite}
      />
      {Array.from({ length: 5 }, (_, i) => (
        <mesh
          key={i}
          geometry={tooth}
          position={[
            tip[0] - Math.sin(toothAngle) * 0.06,
            tip[1] + Math.cos(toothAngle) * 0.06,
            -BUCKET_W * 0.4 + (i * BUCKET_W * 0.8) / 4,
          ]}
          rotation={[0, Math.PI / 4, toothAngle]}
          material={mat.graphite}
        />
      ))}
      <mesh
        ref={loadRef}
        geometry={rock}
        position={[BUCKET_MOUTH[0], BUCKET_MOUTH[1], 0]}
        material={mat.regolith}
      />
    </group>
  )
}

// The pit it is digging and the pile it is building, fixed to the lot.
function Worksite({ spillRef }: { spillRef: RefObject<THREE.InstancedMesh> }) {
  const { mat, disc, ring, heap } = getParts()
  const pile = useMemo(() => dumpMouth(), [])
  const rocks = useMemo(
    () =>
      Array.from({ length: 9 }, (_, i) => {
        const a = (i / 9) * Math.PI * 2 + hash(i + 3) * 0.5
        return {
          x: 3.5 + Math.cos(a) * 1.55,
          z: ARM_Z + Math.sin(a) * 1.1,
          size: 0.2 + hash(i + 11) * 0.25,
          variant: i % 6,
        }
      }),
    []
  )
  const pileRocks = useMemo(
    () =>
      Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2 + hash(i + 31)
        const r = 1.35 + hash(i + 41) * 0.4
        return {
          x: pile.x + Math.cos(a) * r,
          z: pile.z + Math.sin(a) * r,
          size: 0.25 + hash(i + 51) * 0.3,
          variant: (i + 2) % 6,
        }
      }),
    [pile]
  )
  return (
    <group>
      <group position={[3.5, 0, ARM_Z]}>
        <mesh
          geometry={ring}
          position={[0, 0.04, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[1.25, 0.85, 1]}
          material={mat.pitRim}
        />
        <mesh
          geometry={disc}
          position={[0, 0.05, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[1.25, 0.85, 1]}
          material={mat.pit}
        />
      </group>
      {rocks.map((r, i) => (
        <mesh
          key={i}
          geometry={rockGeometry(r.variant)}
          position={[r.x, r.size * 0.25, r.z]}
          scale={[r.size, r.size * 0.7, r.size]}
          material={mat.regolith}
        />
      ))}
      <mesh
        geometry={heap}
        position={[pile.x, 0, pile.z]}
        scale={[0.9, 0.95, 0.8]}
        material={mat.spoil}
      />
      {pileRocks.map((r, i) => (
        <mesh
          key={i}
          geometry={rockGeometry(r.variant)}
          position={[r.x, r.size * 0.2, r.z]}
          scale={[r.size, r.size * 0.7, r.size]}
          material={mat.regolith}
        />
      ))}
      <instancedMesh
        ref={spillRef}
        args={[rockGeometry(1, 1), mat.regolith, SPILL_COUNT]}
        frustumCulled={false}
      />
    </group>
  )
}

// ---------------------------------------------------------------------------
// The machine
// ---------------------------------------------------------------------------

function useRam() {
  return { barrel: useRef<THREE.Group>(null), rod: useRef<THREE.Group>(null) }
}

function Ram({
  ram,
  z,
  barrelLen,
  rodLen,
  r,
}: {
  ram: ReturnType<typeof useRam>
  z: number
  barrelLen: number
  rodLen: number
  r: number
}) {
  const { mat } = getParts()
  return (
    <>
      <group ref={ram.barrel} position-z={z}>
        <mesh
          geometry={cyl(r, barrelLen, 16)}
          position={[0, barrelLen / 2, 0]}
          material={mat.graphite}
        />
        <mesh
          geometry={cyl(r * 1.18, 0.08, 16)}
          position={[0, barrelLen - 0.04, 0]}
          material={mat.steel}
        />
        <Pin r={r * 0.9} length={r * 2.2} position={[0, 0, 0]} material={mat.steel} />
      </group>
      <group ref={ram.rod} position-z={z}>
        <mesh
          geometry={cyl(r * 0.5, rodLen, 12)}
          position={[0, rodLen / 2, 0]}
          material={mat.chrome}
        />
        <Pin r={r * 0.9} length={r * 2.2} position={[0, 0, 0]} material={mat.steel} />
      </group>
    </>
  )
}

function aimRam(ram: ReturnType<typeof useRam>, a: THREE.Vector2, b: THREE.Vector2) {
  const angle = Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 2
  const barrel = ram.barrel.current
  const rod = ram.rod.current
  if (barrel) {
    barrel.position.x = a.x
    barrel.position.y = a.y
    barrel.rotation.z = angle
  }
  if (rod) {
    rod.position.x = b.x
    rod.position.y = b.y
    rod.rotation.z = angle + Math.PI
  }
}

export default function MoonbaseExcavator({ seed = 0 }: { seed?: number }) {
  const { mat, boom, stick } = getParts()

  const slewRef = useRef<THREE.Group>(null)
  const boomRef = useRef<THREE.Group>(null)
  const stickRef = useRef<THREE.Group>(null)
  const bucketRef = useRef<THREE.Group>(null)
  const loadRef = useRef<THREE.Mesh>(null)
  const linkRefs = [useRef<THREE.Mesh>(null), useRef<THREE.Mesh>(null)]
  const lidarRef = useRef<THREE.Group>(null)
  const spillRef = useRef<THREE.InstancedMesh>(null)
  const boomRams = [useRam(), useRam()]
  const stickRam = useRam()
  const bucketRam = useRam()

  // A couple of seconds either way, so neighbouring machines don't dig in step.
  const period = 13 + hash(seed * 7 + 5) * 3
  const phase = hash(seed * 7 + 6) * period

  const scratch = useMemo(
    () => ({
      pose: [0, 0, 0, 0] as Pose,
      s: new THREE.Vector2(...SHOULDER),
      e: new THREE.Vector2(),
      w: new THREE.Vector2(),
      t: new THREE.Vector2(),
      a: new THREE.Vector2(),
      b: new THREE.Vector2(),
      deck: new THREE.Vector2(1.55, 1.68),
      m: new THREE.Matrix4(),
      q: new THREE.Quaternion(),
      p: new THREE.Vector3(),
      sc: new THREE.Vector3(),
      spillFrom: dumpMouth(),
    }),
    []
  )

  const apply = (time: number) => {
    const cycle = ((((time + phase) / period) % 1) + 1) % 1
    const [slew, b, st, bu] = digPose(cycle, scratch.pose)
    const { s, e, w, t, a } = scratch

    rotate(b, BOOM_L, 0, e).add(s)
    rotate(st, STICK_L, 0, w).add(e)

    slewRef.current?.rotation.set(0, slew, 0)
    boomRef.current?.position.set(s.x, s.y, ARM_Z)
    boomRef.current?.rotation.set(0, 0, b)
    stickRef.current?.position.set(e.x, e.y, ARM_Z)
    stickRef.current?.rotation.set(0, 0, st)
    bucketRef.current?.position.set(w.x, w.y, ARM_Z)
    bucketRef.current?.rotation.set(0, 0, bu)

    rotate(b, 1.15, -0.05, t).add(s)
    for (const ram of boomRams) aimRam(ram, scratch.deck, t)
    rotate(b, 1.5, 0.95, a).add(s)
    rotate(st, -0.55, 0.22, t).add(e)
    aimRam(stickRam, a, t)
    rotate(st, 0.3, 0.3, a).add(e)
    rotate(bu, -0.12, 0.36, t).add(w)
    aimRam(bucketRam, a, t)

    // Guide links from the stick nose to the bucket lug.
    rotate(st, STICK_L - 0.32, 0.16, a).add(e)
    const len = a.distanceTo(t)
    for (const link of linkRefs) {
      const mesh = link.current
      if (!mesh) continue
      mesh.position.x = (a.x + t.x) / 2
      mesh.position.y = (a.y + t.y) / 2
      mesh.rotation.z = Math.atan2(t.y - a.y, t.x - a.x)
      mesh.scale.x = len + 0.1
    }

    const load = bucketLoad(cycle)
    if (loadRef.current) {
      loadRef.current.visible = load > 0.02
      loadRef.current.scale.set(0.8 * load, 0.42 * load, 1.0 * load)
    }

    const spill = spillRef.current
    if (spill) {
      const { m, q, p, sc, spillFrom } = scratch
      for (let i = 0; i < SPILL_COUNT; i++) {
        const born = DUMP_START + (i / SPILL_COUNT) * DUMP_SPREAD
        const age = (cycle - born) * period
        const drop = 0.5 * LUNAR_G * age * age
        const y = spillFrom.y - drop
        const live = age > 0 && y > 0.45
        const size = live ? 0.1 + hash(i + 71) * 0.12 : 0
        p.set(spillFrom.x + (hash(i + 81) - 0.5) * 0.7, y, spillFrom.z + (hash(i + 91) - 0.5) * 0.9)
        q.setFromAxisAngle(SPILL_TUMBLE_AXIS, age * 2 + i)
        sc.set(size, size, size)
        spill.setMatrixAt(i, m.compose(p, q, sc))
      }
      spill.instanceMatrix.needsUpdate = true
    }
  }

  useLayoutEffect(() => {
    apply(0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useFrame((state) => {
    const t = state.clock.elapsedTime
    apply(t)
    if (lidarRef.current) lidarRef.current.rotation.y = t * 4
    mat.beacon.emissiveIntensity = 1.2 + 1.6 * Math.max(0, Math.sin(t * 5))
    mat.core.emissiveIntensity = 2.1 + 0.5 * Math.sin(t * 1.6)
  })

  return (
    <group>
      <Undercarriage />
      <Worksite spillRef={spillRef} />
      <group ref={slewRef}>
        <House lidarRef={lidarRef} />

        <group ref={boomRef}>
          <mesh geometry={boom.body} material={mat.shell} />
          <mesh geometry={boom.web} material={mat.graphite} />
          {boom.hoses.map((h, i) => (
            <mesh key={i} geometry={h} material={mat.graphite} />
          ))}
          <Box
            size={[0.3, 0.22, 0.24]}
            position={[1.5, 0.86, 0]}
            r={0.04}
            material={mat.graphite}
          />
          <Box
            size={[0.28, 0.26, 0.82]}
            position={[1.15, 0.02, 0]}
            r={0.04}
            material={mat.graphite}
          />
          <Box
            size={[0.5, 0.035, 0.02]}
            position={[1.55, 0.4, 0.235]}
            rotation={[0, 0, -0.05]}
            r={0.008}
            material={mat.led}
          />
          <Pin r={0.085} length={0.62} position={[BOOM_L, 0, 0]} material={mat.steel} />
        </group>

        <group ref={stickRef}>
          <mesh geometry={stick.body} material={mat.shell} />
          <mesh geometry={stick.web} material={mat.graphite} />
          {stick.hoses.map((h, i) => (
            <mesh key={i} geometry={h} material={mat.graphite} />
          ))}
          <Box
            size={[0.24, 0.16, 0.2]}
            position={[0.3, 0.26, 0]}
            r={0.03}
            material={mat.graphite}
          />
          <Pin r={0.07} length={0.5} position={[STICK_L, 0, 0]} material={mat.steel} />
          <Pin r={0.05} length={0.5} position={[STICK_L - 0.32, 0.16, 0]} material={mat.steel} />
        </group>

        <group ref={bucketRef}>
          <Bucket loadRef={loadRef} />
        </group>

        {[-1, 1].map((s, i) => (
          <mesh
            key={s}
            ref={linkRefs[i]}
            geometry={rbox(1, 0.1, 0.05, 0.02)}
            position-z={ARM_Z + s * 0.22}
            material={mat.graphite}
          />
        ))}

        <Ram ram={boomRams[0]} z={ARM_Z - 0.34} barrelLen={0.78} rodLen={0.68} r={0.085} />
        <Ram ram={boomRams[1]} z={ARM_Z + 0.34} barrelLen={0.78} rodLen={0.68} r={0.085} />
        <Ram ram={stickRam} z={ARM_Z} barrelLen={1.2} rodLen={1.0} r={0.08} />
        <Ram ram={bucketRam} z={ARM_Z} barrelLen={1.15} rodLen={1.1} r={0.07} />
      </group>
    </group>
  )
}
