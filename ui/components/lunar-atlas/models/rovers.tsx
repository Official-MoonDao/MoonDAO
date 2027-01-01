// Rovers, buggies and drones, each to its operator's published design. Real metres,
// +X forward.
import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Kit, TONE, type Finish, type V3 } from '../hardwareKit'

type V2 = [number, number]
type Opts = { color?: string; dust?: number }

// Enamels a shade under the kit's: under one bare sun its yellow and red go to pastel.
const GRAB = '#b87f00'
const HARNESS = '#74100b'

const HERE = new THREE.Matrix4()
const TAU = Math.PI * 2
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const mix3 = (a: V3, b: V3, t: number): V3 => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
]

/**
 * The kit's dust is thick to eye height, which would bury a rover that is all below the
 * knee. Everything laid inside `fn` takes only this share of the coat.
 */
function coat(k: Kit, share: number, fn: () => void) {
  const add = k.add
  k.add = (f, g, m, o = {}) => add.call(k, f, g, m, { ...o, dust: (o.dust ?? 1) * share })
  fn()
  k.add = add
}

/** Flat faces, each a planar outline, turned to look away from `centre`. */
function facets(k: Kit, f: Finish, polys: V3[][], centre: V3, o: Opts = {}) {
  const pos: number[] = []
  const nor: number[] = []
  const uv: number[] = []
  for (const poly of polys) {
    const n = new THREE.Vector3()
    const mid = new THREE.Vector3()
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length]
      n.x += (p[1] - q[1]) * (p[2] + q[2])
      n.y += (p[2] - q[2]) * (p[0] + q[0])
      n.z += (p[0] - q[0]) * (p[1] + q[1])
      mid.add(new THREE.Vector3(...p).divideScalar(poly.length))
    })
    n.normalize()
    const out = mid.sub(new THREE.Vector3(...centre)).dot(n) >= 0
    if (!out) n.negate()
    const u = new THREE.Vector3(...poly[1]).sub(new THREE.Vector3(...poly[0])).normalize()
    const v = new THREE.Vector3().crossVectors(n, u)
    for (let i = 2; i < poly.length; i++)
      for (const j of out ? [0, i - 1, i] : [0, i, i - 1]) {
        const p = new THREE.Vector3(...poly[j])
        pos.push(p.x, p.y, p.z)
        nor.push(n.x, n.y, n.z)
        uv.push(p.dot(u), p.dot(v))
      }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  k.add(f, mergeVertices(g), HERE, o)
}

/** A skin stretched over a row of convex outlines, flat between them, closed at the ends. */
function loft(k: Kit, f: Finish, rings: V3[][], o: Opts & { open?: boolean } = {}) {
  const centre = (pts: V3[]): V3 =>
    [0, 1, 2].map((a) => pts.reduce((s, p) => s + p[a], 0) / pts.length) as V3
  for (let r = 0; r + 1 < rings.length; r++) {
    const [a, b] = [rings[r], rings[r + 1]]
    const polys = a.map((p, i) => {
      const j = (i + 1) % a.length
      return [p, a[j], b[j], b[i]]
    })
    facets(k, f, polys, centre([...a, ...b]), o)
  }
  if (o.open) return
  const mid = centre(rings.flat())
  facets(k, f, [rings[0], rings[rings.length - 1]], mid, o)
}

// The same number every time, so a rover is creased the same way on every page load.
const jitter = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return (s - Math.floor(s)) * 2 - 1
}

/**
 * Insulation blanket on something the size of a shoebox. The foil finish has its folds a
 * hand's width apart, too coarse here, so the creases are in the shape: a grid over the
 * four corners with every inside point pushed about by `amp`.
 */
function blanket(
  k: Kit,
  f: Finish,
  [a, b, c, d]: [V3, V3, V3, V3],
  nu: number,
  nv: number,
  amp: number,
  centre: V3,
  o: Opts & { seed?: number } = {}
) {
  const A = new THREE.Vector3(...a)
  const n = new THREE.Vector3()
    .crossVectors(new THREE.Vector3(...b).sub(A), new THREE.Vector3(...d).sub(A))
    .normalize()
  const seed = o.seed ?? 1
  const at = (i: number, j: number): V3 => {
    const rim = i === 0 || j === 0 || i === nu || j === nv
    const h = seed * 17 + i * 3.1 + j * 7.7
    const u = (i + (rim ? 0 : jitter(h) * 0.34)) / nu
    const v = (j + (rim ? 0 : jitter(h + 1.3) * 0.34)) / nv
    const p = mix3(mix3(a, b, u), mix3(d, c, u), v)
    const push = rim ? 0 : jitter(h + 2.9) * amp
    return [p[0] + n.x * push, p[1] + n.y * push, p[2] + n.z * push]
  }
  const polys: V3[][] = []
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]
      if (jitter(seed + i * 5.3 + j * 2.1) > 0) polys.push([q[0], q[1], q[2]], [q[0], q[2], q[3]])
      else polys.push([q[0], q[1], q[3]], [q[1], q[2], q[3]])
    }
  facets(k, f, polys, centre, o)
}

/** A handrail or pipe: straight runs with bends of radius `bend` at the points between. */
function rail(
  k: Kit,
  f: Finish,
  pts: V3[],
  r: number,
  bend: number,
  o: Opts & { seg?: number } = {}
) {
  const line: THREE.Vector3[] = [new THREE.Vector3(...pts[0])]
  for (let i = 1; i + 1 < pts.length; i++) {
    const p = new THREE.Vector3(...pts[i])
    const a = new THREE.Vector3(...pts[i - 1]).sub(p)
    const b = new THREE.Vector3(...pts[i + 1]).sub(p)
    const s = Math.min(bend, a.length() * 0.45, b.length() * 0.45)
    a.setLength(s).add(p)
    b.setLength(s).add(p)
    for (let q = 0; q <= 4; q++) {
      const t = q / 4
      line.push(
        a
          .clone()
          .multiplyScalar((1 - t) * (1 - t))
          .addScaledVector(p, 2 * t * (1 - t))
          .addScaledVector(b, t * t)
      )
    }
  }
  line.push(new THREE.Vector3(...pts[pts.length - 1]))
  const seg = o.seg ?? 8
  const pos: number[] = []
  const nor: number[] = []
  const idx: number[] = []
  let side = new THREE.Vector3()
  line.forEach((p, i) => {
    const t = (line[i + 1] ?? p)
      .clone()
      .sub(line[i - 1] ?? p)
      .normalize()
    if (!i) side = Math.abs(t.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
    side.addScaledVector(t, -side.dot(t)).normalize()
    const up = new THREE.Vector3().crossVectors(t, side)
    for (let s = 0; s < seg; s++) {
      const a = (s / seg) * TAU
      const n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a))
      nor.push(n.x, n.y, n.z)
      pos.push(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r)
      if (!i) continue
      const [q, w] = [(i - 1) * seg + s, (i - 1) * seg + ((s + 1) % seg)]
      idx.push(q, w, w + seg, q, w + seg, q + seg)
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setIndex(idx)
  k.add(f, g, HERE, o)
  for (const p of [pts[0], pts[pts.length - 1]]) k.sphere(f, r, p, { ...o, seg: 8 })
}

/**
 * Part of a turned shape, for mudguards: `profile` is [radius, across] and closed, swept
 * from angle `from` to `to` about an axle along Z at `pos`. Angles run from +X (0) over
 * the top (PI / 2) to the back (PI).
 */
function sweep(
  k: Kit,
  f: Finish,
  profile: V2[],
  from: number,
  to: number,
  pos: V3,
  o: Opts & { seg?: number } = {}
) {
  const seg = o.seg ?? 24
  const at = (a: number, [r, z]: V2): V3 => [
    pos[0] + Math.cos(a) * r,
    pos[1] + Math.sin(a) * r,
    pos[2] + z,
  ]
  const p: number[] = []
  const n: number[] = []
  const idx: number[] = []
  const area = profile.reduce((s, q, i) => {
    const w = profile[(i + 1) % profile.length]
    return s + q[0] * w[1] - w[0] * q[1]
  }, 0)
  profile.forEach((q, i) => {
    const w = profile[(i + 1) % profile.length]
    const l = Math.hypot(w[1] - q[1], w[0] - q[0]) || 1
    const nr = ((w[1] - q[1]) / l) * Math.sign(area)
    const nz = (-(w[0] - q[0]) / l) * Math.sign(area)
    const base = p.length / 3
    for (let s = 0; s <= seg; s++) {
      const a = lerp(from, to, s / seg)
      for (const v of [q, w]) {
        p.push(...at(a, v))
        n.push(Math.cos(a) * nr, Math.sin(a) * nr, nz)
      }
    }
    for (let s = 0; s < seg; s++) {
      const j = base + s * 2
      const quad = area > 0 === to > from ? [0, 2, 1, 1, 2, 3] : [0, 1, 2, 1, 3, 2]
      idx.push(...quad.map((c) => j + c))
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3))
  g.setIndex(idx)
  k.add(f, g, HERE, o)
  const mid = (from + to) / 2
  const [mr, mz] = [0, 1].map((a) => profile.reduce((s, q) => s + q[a], 0) / profile.length)
  const caps = THREE.ShapeUtils.triangulateShape(
    profile.map((q) => new THREE.Vector2(...q)),
    []
  )
  facets(
    k,
    f,
    [from, to].flatMap((a) => caps.map((t) => t.map((i) => at(a, profile[i])))),
    at(mid, [mr * Math.cos((to - from) / 2), mz]),
    o
  )
}

/** Solar cells on a flat sheet facing local +Z, `scale` real cells to one drawn cell. */
function cells(k: Kit, w: number, h: number, pos: V3, scale: number, o: Opts & { rot?: V3 } = {}) {
  const g = new THREE.PlaneGeometry(w, h)
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * scale, uv.getY(i) * h * scale)
  k.at(pos, o.rot ?? [0, 0, 0], () => k.add('cells', g, HERE, o))
}

/** A drill string: a shaft with one ribbon of flight wound down it. */
function auger(k: Kit, pos: V3, r: number, h: number, pitch: number, o: Opts = {}) {
  k.cyl('metal', r * 0.45, r * 0.45, h, [pos[0], pos[1] + h / 2, pos[2]], { ...o, seg: 10 })
  const n = Math.ceil((h / pitch) * 14)
  const p: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= n; i++) {
    const a = (i / 14) * TAU
    for (const q of [r * 0.4, r]) p.push(Math.cos(a) * q, (i / n) * h, Math.sin(a) * q)
    if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  k.at(pos, [0, 0, 0], () => k.add('mesh', g, HERE, o))
}

/** The rubber-band outline round a row of circles, counterclockwise. */
function band(circles: { x: number; y: number; r: number }[], grow = 0, n = 64): V2[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU
    const [c, s] = [Math.cos(a), Math.sin(a)]
    const best = circles.reduce((p, q) =>
      q.x * c + q.y * s + q.r > p.x * c + p.y * s + p.r ? q : p
    )
    return [best.x + c * (best.r + grow), best.y + s * (best.r + grow)]
  })
}

/** Walks a closed outline at an even pitch: where, and which way is out. */
function walk(line: V2[], n: number, fn: (x: number, y: number, out: number) => void) {
  const len = line.map((p, i) => {
    const q = line[(i + 1) % line.length]
    return Math.hypot(q[0] - p[0], q[1] - p[1])
  })
  const step = len.reduce((a, b) => a + b, 0) / n
  let i = 0
  let left = 0
  for (let j = 0; j < n; j++) {
    while (left > len[i]) {
      left -= len[i]
      i = (i + 1) % line.length
    }
    const [p, q] = [line[i], line[(i + 1) % line.length]]
    const t = len[i] ? left / len[i] : 0
    fn(lerp(p[0], q[0], t), lerp(p[1], q[1], t), Math.atan2(q[1] - p[1], q[0] - p[0]) - Math.PI / 2)
    left += step
  }
}

/** A lens in its barrel, looking along +X. */
function lens(k: Kit, pos: V3, r: number, len: number, color: string = TONE.black) {
  k.cyl('paint', r, r, len, pos, { rot: [0, 0, Math.PI / 2], seg: 18, color })
  k.cyl('metal', r * 1.12, r * 1.12, len * 0.18, [pos[0] + len * 0.44, pos[1], pos[2]], {
    rot: [0, 0, Math.PI / 2],
    seg: 18,
    color: TONE.darkGrey,
  })
  k.cyl('gloss', r * 0.72, r * 0.72, len * 0.08, [pos[0] + len * 0.52, pos[1], pos[2]], {
    rot: [0, 0, Math.PI / 2],
    seg: 18,
  })
}

/** `loft` in crinkled blanket: every flat between the outlines is creased, about `size` apart. */
function wrapped(
  k: Kit,
  f: Finish,
  rings: V3[][],
  size: number,
  amp: number,
  o: Opts & { open?: boolean } = {}
) {
  const all = rings.flat()
  const mid = [0, 1, 2].map((a) => all.reduce((s, p) => s + p[a], 0) / all.length) as V3
  const span = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
  let seed = 1
  const face = (q: [V3, V3, V3, V3]) => {
    const nu = Math.max(1, Math.round(Math.max(span(q[0], q[1]), span(q[3], q[2])) / size))
    const nv = Math.max(1, Math.round(Math.max(span(q[1], q[2]), span(q[0], q[3])) / size))
    blanket(k, f, q, nu, nv, amp, mid, { ...o, seed: seed++ })
  }
  for (let r = 0; r + 1 < rings.length; r++)
    rings[r].forEach((p, i) => {
      const j = (i + 1) % rings[r].length
      face([p, rings[r + 1][i], rings[r + 1][j], rings[r][j]])
    })
  if (o.open) return
  for (const ring of [rings[0], rings[rings.length - 1]]) {
    const n = ring.length
    for (let i = 0; i < n / 2 - 1; i++)
      face([ring[i], ring[i + 1], ring[n - 2 - i], ring[n - 1 - i]])
  }
}

// MAPP, Lunar Outpost's rover on Intuitive Machines' third landing, carrying NASA's Lunar
// Vertex instruments. 0.45 m long and 0.40 m to the top of the mast: figures carried over from
// our earlier model, which gives them as published. The look is NASA's own description of its
// picture: "a reflective golden shield completely covers
// the rover as it sits on four deeply ribbed wheels", with two solar panels at the top
// "extending out laterally like a pair of wings". The slim mast holds the magnetometer away
// from the rover's own field. Panel size and wheel size are not published.
export function mapp(k: Kit) {
  const r = 0.079
  const [ax, az] = [0.144, 0.149]
  coat(k, 0.75, () => {
    for (const x of [ax, -ax])
      k.sides((s) => {
        k.wheel(x, s * az, r, 0.064, {
          grousers: 20,
          grouserH: 0.0115,
          spokes: 6,
          sweep: 0.95,
          spokeW: 0.011,
          hub: 0.017,
          color: '#b9bcc0',
          spoke: '#c4c6ca',
        })
      })
  })
  coat(k, 0.28, () => {
    // The golden shield, creased, over a body that narrows to its belly and shoulders.
    const ring = (x: number, w: number, lo: number, hi: number): V3[] => [
      [x, lo, -w * 0.78],
      [x, lo + 0.026, -w],
      [x, hi - 0.044, -w],
      [x, hi, -w * 0.72],
      [x, hi, w * 0.72],
      [x, hi - 0.044, w],
      [x, lo + 0.026, w],
      [x, lo, w * 0.78],
    ]
    wrapped(
      k,
      'foil',
      [
        ring(-0.146, 0.086, 0.074, 0.222),
        ring(-0.126, 0.099, 0.062, 0.236),
        ring(0.112, 0.099, 0.062, 0.236),
        ring(0.15, 0.083, 0.08, 0.212),
      ],
      0.03,
      0.0085,
      { color: '#efb548' }
    )
    // Seams where the blanket is laced: a stitched strip round the body, and its buttons.
    for (const x of [-0.126, 0.112])
      k.sides((s) => {
        k.beam('metal', [x, 0.088, s * 0.1005], [x, 0.193, s * 0.1005], 0.005, 0.002, {
          color: '#c78a2c',
        })
        for (const y of [0.1, 0.13, 0.16, 0.185])
          k.cyl('metal', 0.0026, 0.0026, 0.003, [x, y, s * 0.102], {
            rot: [Math.PI / 2, 0, 0],
            seg: 8,
          })
      })

    // Rocker suspension along each flank: one arm from axle to axle on a pivot.
    k.sides((s) => {
      const z = s * 0.1085
      k.beam('metal', [-ax, r, z], [-0.02, 0.112, z], 0.015, 0.008, { color: TONE.steel })
      k.beam('metal', [ax, r, z], [0.02, 0.112, z], 0.015, 0.008, { color: TONE.steel })
      k.cyl('metal', 0.017, 0.017, 0.014, [0, 0.112, s * 0.106], {
        rot: [Math.PI / 2, 0, 0],
        seg: 20,
      })
      k.cyl('metal', 0.008, 0.008, 0.006, [0, 0.112, s * 0.115], {
        rot: [Math.PI / 2, 0, 0],
        seg: 6,
        color: TONE.darkGrey,
      })
      for (const x of [ax, -ax])
        k.cyl('metal', 0.0165, 0.0165, 0.026, [x, r, s * 0.114], {
          rot: [Math.PI / 2, 0, 0],
          seg: 18,
          color: TONE.darkGrey,
        })
    })

    // The deck between the wings: a white plate, two antennas, and the mast.
    const top = 0.236
    k.box('paint', [0.232, 0.007, 0.132], [-0.006, top + 0.003, 0])
    k.sides((s) => {
      // A wing on two hinges, lifted a little, cells on top and dark substrate below.
      k.at([-0.004, top + 0.012, s * 0.07], [-s * 0.13, 0, 0], () => {
        k.box('metal', [0.226, 0.005, 0.03], [0, -0.0025, s * 0.001], { color: TONE.steel })
        for (const x of [-0.085, 0.085]) {
          k.cyl('metal', 0.0042, 0.0042, 0.03, [x, 0.002, 0], { rot: [0, 0, Math.PI / 2], seg: 10 })
        }
        k.box('paint', [0.262, 0.0055, 0.148], [0, 0.002, s * 0.0805], { color: TONE.black })
        for (const [x, w] of [
          [-0.0645, 0.122],
          [0.0645, 0.122],
        ])
          cells(k, w, 0.138, [x, 0.0052, s * 0.0805], 2.6, {
            rot: [-Math.PI / 2, 0, 0],
            color: '#10182f',
          })
        for (const x of [-0.13, 0, 0.13])
          k.box('metal', [0.004, 0.0075, 0.148], [x, 0.002, s * 0.0805], { color: TONE.steel })
        k.beam('metal', [-0.09, -0.003, s * 0.02], [-0.02, -0.003, s * 0.14], 0.006, 0.004)
        k.beam('metal', [0.09, -0.003, s * 0.02], [0.02, -0.003, s * 0.14], 0.006, 0.004)
      })
    })
    for (const x of [-0.075, 0.018])
      k.box('paint', [0.0016, 0.0076, 0.124], [x, top + 0.003, 0], { color: TONE.darkGrey })
    for (const x of [-0.113, 0.101])
      k.sides((s) => k.cyl('metal', 0.003, 0.003, 0.003, [x, top + 0.0075, s * 0.05], { seg: 8 }))
    const mx = -0.05
    k.cyl('metal', 0.019, 0.022, 0.008, [mx, top + 0.01, 0], { seg: 24, color: TONE.steel })
    for (let i = 0; i < 6; i++)
      k.cyl(
        'metal',
        0.0022,
        0.0022,
        0.003,
        [mx + Math.cos(i * 1.047) * 0.0185, top + 0.015, Math.sin(i * 1.047) * 0.0185],
        { seg: 6, color: TONE.darkGrey }
      )
    k.cyl('paint', 0.0075, 0.0085, 0.115, [mx, top + 0.068, 0], { seg: 18, color: TONE.black })
    k.cyl('metal', 0.0105, 0.0105, 0.007, [mx, top + 0.05, 0], { seg: 18 })
    k.cyl('metal', 0.0105, 0.0105, 0.007, [mx, top + 0.122, 0], { seg: 18 })
    k.box('foil', [0.033, 0.036, 0.033], [mx, 0.38, 0], { color: TONE.gold, chamfer: 0.006 })
    k.cyl('paint', 0.012, 0.014, 0.004, [mx, 0.398, 0], { seg: 18 })
    k.path(
      'rubber',
      [
        [mx + 0.02, top + 0.008, 0.012],
        [mx + 0.013, top + 0.03, 0.006],
        [mx + 0.0095, top + 0.07, 0.003],
        [mx + 0.0095, 0.366, 0.002],
      ],
      0.0018,
      { color: TONE.offWhite }
    )
    for (const [x, z] of [
      [0.078, 0.04],
      [0.078, -0.04],
    ]) {
      k.cyl('metal', 0.006, 0.0075, 0.008, [x, top + 0.01, z], { seg: 14 })
      k.cyl('paint', 0.0032, 0.0032, 0.045, [x, top + 0.034, z], { seg: 10 })
    }
    k.box('paint', [0.03, 0.008, 0.03], [0.03, top + 0.01, 0.0], { color: TONE.offWhite })

    // The nose: a bare instrument bulkhead with the stereo pair it drives by, the window
    // of the multispectral microscope below, and two red connector caps.
    k.at([0.1525, 0.146, 0], [0, 0, 0], () => {
      k.box('metal', [0.008, 0.106, 0.118], [0, 0, 0], { color: '#b4b8bd' })
      for (const [y, z] of [
        [0.046, 0.052],
        [0.046, -0.052],
        [-0.046, 0.052],
        [-0.046, -0.052],
      ])
        k.cyl('metal', 0.0032, 0.0032, 0.004, [0.005, y, z], {
          rot: [0, 0, Math.PI / 2],
          seg: 6,
          color: TONE.darkGrey,
        })
      k.box('paint', [0.012, 0.03, 0.092], [0.006, 0.027, 0], { color: TONE.black })
      k.sides((s) => lens(k, [0.018, 0.027, s * 0.031], 0.0098, 0.014))
      k.box('paint', [0.018, 0.042, 0.044], [0.009, -0.022, 0.014], { color: TONE.offWhite })
      k.box('gloss', [0.003, 0.024, 0.026], [0.0185, -0.022, 0.014], { color: '#20483f' })
      for (const z of [-0.026, -0.042])
        k.cyl('paint', 0.0062, 0.0062, 0.008, [0.007, -0.02, z], {
          rot: [0, 0, Math.PI / 2],
          seg: 14,
          color: TONE.red,
        })
      k.box('glow', [0.002, 0.004, 0.02], [0.0125, 0.0055, 0])
    })
    k.box('metal', [0.012, 0.05, 0.09], [-0.147, 0.15, 0], { color: '#b4b8bd' })
    k.box('paint', [0.01, 0.026, 0.05], [-0.156, 0.155, 0], { color: TONE.offWhite })
  })
}

// LUPEX, the JAXA and ISRO polar rover. 2.0 x 1.8 m and 3.3 m tall unfolded, 350 kg, on "a
// 4-legged crawler", with a flat unfolding array and a drill that takes soil from down to
// 1.5 m (JAXA and Mitsubishi Heavy Industries). Four tracked feet, each on a leg that steers;
// a gold blanketed body; one flat array held up to a sun that never leaves the horizon; a
// high-gain dish, a camera mast, and the drill down the right side. How the 3.3 m is shared
// out between body, mast and array is not published.
export function lupex(k: Kit) {
  const [fx, fz] = [0.648, 0.75]
  for (const x of [fx, -fx])
    k.sides((s) => {
      k.at([x, 0, s * fz], [0, 0, 0], () => crawler(k, s))
      // The leg: a steering motor on the body's corner, and an arm down to the foot.
      const [lx, lz] = [x * 0.93, s * 0.52]
      k.beam('metal', [x * 0.76, 0.8, s * 0.38], [lx, 0.8, lz], 0.17, 0.09)
      k.cyl('paint', 0.078, 0.078, 0.2, [lx, 0.82, lz], { seg: 28 })
      k.cyl('metal', 0.088, 0.088, 0.022, [lx, 0.71, lz], { seg: 28, color: TONE.darkGrey })
      k.cyl('metal', 0.055, 0.07, 0.03, [lx, 0.935, lz], { seg: 24, color: TONE.steel })
      k.cyl('foil', 0.062, 0.062, 0.1, [lx, 0.655, lz], { seg: 20, color: TONE.gold })
      k.beam('paint', [lx, 0.65, lz], [x, 0.3, s * 0.56], 0.1, 0.055, { color: TONE.offWhite })
      k.cyl('metal', 0.062, 0.062, 0.09, [x, 0.3, s * 0.575], {
        rot: [Math.PI / 2, 0, 0],
        seg: 24,
        color: TONE.darkGrey,
      })
      k.path(
        'rubber',
        [
          [x * 0.8, 0.95, s * 0.4],
          [lx * 0.98, 0.99, lz * 0.96],
          [lx * 1.13, 0.86, lz],
          [lx * 1.1, 0.6, lz * 1.03],
          [x * 1.04, 0.36, s * 0.545],
        ],
        0.011,
        { color: TONE.darkGrey }
      )
    })

  // The body: a chassis tray under a gold box with its edges folded in.
  const ring = (x: number, w: number, lo: number, hi: number): V3[] => [
    [x, lo, -w + 0.05],
    [x, lo + 0.05, -w],
    [x, hi - 0.07, -w],
    [x, hi, -w + 0.07],
    [x, hi, w - 0.07],
    [x, hi - 0.07, w],
    [x, lo + 0.05, w],
    [x, lo, w - 0.05],
  ]
  loft(
    k,
    'foil',
    [
      ring(-0.575, 0.35, 0.68, 1.16),
      ring(-0.52, 0.41, 0.62, 1.22),
      ring(0.52, 0.41, 0.62, 1.22),
      ring(0.575, 0.35, 0.68, 1.16),
    ],
    { color: '#d9992f' }
  )
  k.box('metal', [1.12, 0.045, 0.78], [0, 0.605, 0], { color: TONE.steel })
  // Tape seams and lacing on the blanket.
  k.sides((s) => {
    for (const x of [-0.34, -0.12, 0.16, 0.36])
      k.box('foil', [0.022, 0.46, 0.006], [x, 0.91, s * 0.412], { color: TONE.amber })
    k.box('metal', [1.02, 0.018, 0.012], [0, 0.675, s * 0.412])
    for (let i = 0; i < 9; i++)
      k.cyl('metal', 0.007, 0.007, 0.008, [-0.46 + i * 0.115, 1.1, s * 0.414], {
        rot: [Math.PI / 2, 0, 0],
        seg: 8,
      })
  })
  // Radiator deck, in four plates.
  for (const [x, w] of [
    [-0.265, 0.5],
    [0.265, 0.5],
  ])
    k.sides((s) => k.box('paint', [w, 0.024, 0.335], [x, 1.232, s * 0.172]))

  // Left flank: louvred radiator and the analyser's housing. Right flank is the drill's.
  k.box('paint', [0.4, 0.32, 0.03], [-0.2, 0.92, -0.425], { color: TONE.offWhite })
  for (let i = 0; i < 9; i++)
    k.box('metal', [0.36, 0.022, 0.008], [-0.2, 0.79 + i * 0.033, -0.443], { rot: [-0.5, 0, 0] })
  k.box('paint', [0.3, 0.3, 0.1], [0.27, 0.92, -0.45], { color: TONE.grey, chamfer: 0.015 })
  k.cyl('metal', 0.06, 0.06, 0.03, [0.27, 0.95, -0.51], { rot: [Math.PI / 2, 0, 0] })
  k.box('metal', [0.12, 0.03, 0.02], [0.27, 0.83, -0.506], { color: TONE.darkGrey })

  // The nose: hazard cameras between two lamps, and the ground radar under them.
  k.box('paint', [0.03, 0.17, 0.52], [0.585, 0.98, 0], { chamfer: 0.012 })
  k.sides((s) => {
    lens(k, [0.62, 0.99, s * 0.07], 0.028, 0.05)
    k.box('metal', [0.04, 0.1, 0.11], [0.612, 0.985, s * 0.19], { color: TONE.darkGrey })
    k.box('glow', [0.006, 0.07, 0.08], [0.634, 0.985, s * 0.19])
  })
  k.box('paint', [0.16, 0.05, 0.42], [0.5, 0.565, 0], { color: TONE.offWhite })
  k.box('paint', [0.03, 0.2, 0.36], [-0.585, 0.94, 0], { color: TONE.offWhite })
  k.cyl('metal', 0.045, 0.045, 0.03, [-0.605, 0.96, 0.08], { rot: [0, 0, Math.PI / 2] })
  k.cyl('metal', 0.03, 0.03, 0.03, [-0.605, 0.96, -0.07], { rot: [0, 0, Math.PI / 2] })

  // The array: three leaves on one frame, on a mast that turns it round to the sun.
  const mx = -0.3
  const [lo, hi] = [1.93, 3.24]
  const cy = (lo + hi) / 2
  k.cyl('metal', 0.115, 0.13, 0.05, [mx, 1.265, 0], { seg: 32, color: TONE.steel })
  k.cyl('paint', 0.08, 0.095, 0.16, [mx, 1.36, 0], { seg: 28 })
  k.cyl('metal', 0.046, 0.046, 0.66, [mx, 1.72, 0], { seg: 24 })
  k.cyl('paint', 0.07, 0.07, 0.17, [mx, 2.08, 0], { seg: 24 })
  for (const z of [0.3, -0.3])
    k.tube('metal', [mx, 1.5, z * 0.12], [mx + 0.05, 1.96, z], 0.012, { seg: 8 })
  k.at([mx + 0.1, cy, 0], [0, Math.PI / 2, 0], () => {
    for (const x of [-0.588, 0, 0.588]) {
      k.panel([0.572, hi - lo], [x, 0, 0], {
        color: '#0f1836',
        t: 0.026,
        margin: 0.014,
        dust: 0.4,
      })
      k.box('paint', [0.54, hi - lo - 0.04, 0.006], [x, 0, -0.016], { color: TONE.black })
      for (const y of [-0.44, 0, 0.44])
        k.box('metal', [0.55, 0.03, 0.024], [x, y, -0.026], { color: TONE.steel })
    }
    for (const x of [-0.294, 0.294])
      for (const y of [-0.46, 0.46])
        k.cyl('metal', 0.015, 0.015, 0.09, [x, y, -0.018], { seg: 14, color: TONE.darkGrey })
    // Yoke from the mast head to the middle leaf.
    k.box('metal', [0.07, 0.84, 0.05], [0, -0.08, -0.058], { color: TONE.steel })
    k.beam('metal', [0, -0.4, -0.055], [0.25, 0.3, -0.04], 0.035, 0.025)
    k.beam('metal', [0, -0.4, -0.055], [-0.25, 0.3, -0.04], 0.035, 0.025)
    k.box('paint', [0.07, 0.05, 0.05], [0, 0.68, 0], { color: TONE.offWhite })
    k.cyl('gloss', 0.018, 0.018, 0.012, [0, 0.69, 0.028], { rot: [Math.PI / 2, 0, 0], seg: 16 })
  })
  k.path(
    'rubber',
    [
      [mx - 0.12, 1.25, 0.1],
      [mx - 0.09, 1.45, 0.06],
      [mx - 0.055, 1.7, 0.03],
      [mx - 0.02, 2.05, 0.08],
      [mx + 0.05, 2.25, 0.06],
    ],
    0.011
  )

  // Camera mast, forward: a stereo pair, a lamp beside each eye.
  const [cx, cz] = [0.4, 0.14]
  k.cyl('paint', 0.055, 0.07, 0.07, [cx, 1.275, cz], { seg: 24 })
  k.cyl('foil', 0.031, 0.034, 0.4, [cx, 1.5, cz], { seg: 20, color: TONE.silver })
  k.cyl('paint', 0.045, 0.045, 0.06, [cx, 1.72, cz], { seg: 22 })
  k.box('paint', [0.1, 0.09, 0.38], [cx + 0.02, 1.795, cz], { chamfer: 0.014 })
  k.sides((s) => {
    lens(k, [cx + 0.09, 1.8, cz + s * 0.09], 0.03, 0.05, TONE.offWhite)
    k.box('glow', [0.006, 0.05, 0.045], [cx + 0.072, 1.8, cz + s * 0.155])
  })
  k.tube('metal', [cx - 0.02, 1.84, cz], [cx - 0.02, 2.0, cz], 0.006, { seg: 8 })

  // High-gain dish on its two-axis mount.
  const [hx, hz] = [0.36, -0.24]
  k.cyl('paint', 0.05, 0.065, 0.1, [hx, 1.29, hz], { seg: 24 })
  k.cyl('metal', 0.03, 0.03, 0.16, [hx, 1.41, hz], { seg: 18 })
  k.box('paint', [0.09, 0.09, 0.12], [hx, 1.52, hz], { chamfer: 0.014 })
  k.at([hx + 0.04, 1.56, hz], [0, 0.35, 0], () =>
    k.at([0, 0, 0], [0, 0, -1.0], () => {
      k.cyl('metal', 0.032, 0.04, 0.05, [0, 0.03, 0], { seg: 18, color: TONE.darkGrey })
      k.dish('paint', 0.19, 0.055, [0, 0.055, 0], { back: TONE.offWhite })
    })
  )
  for (const z of [0.3, -0.05]) {
    k.cyl('paint', 0.035, 0.04, 0.05, [0.08, 1.27, z], { seg: 18, color: TONE.offWhite })
    k.cyl('paint', 0.014, 0.014, 0.16, [0.08, 1.37, z], { seg: 12 })
  }

  // The drill: a flighted string 1.5 m long between two rails, its motor at the top, let
  // down through a collar beside the body.
  const dz = 0.555
  k.at([0, 0, dz], [0, 0, 0], () => {
    for (const x of [-0.095, 0.095]) {
      k.box('metal', [0.035, 1.72, 0.05], [x, 1.2, 0])
      k.box('metal', [0.01, 1.66, 0.012], [x * 0.78, 1.2, 0.022], { color: TONE.darkGrey })
    }
    for (const y of [0.36, 0.86, 1.36, 2.04])
      k.box('metal', [0.225, 0.05, 0.06], [0, y, -0.012], { color: TONE.steel })
    for (const y of [0.75, 1.12]) {
      k.box('paint', [0.2, 0.09, 0.14], [0, y, -0.08], { color: TONE.offWhite })
      k.sides((s) =>
        k.cyl('metal', 0.012, 0.012, 0.02, [s * 0.075, y, 0.03], {
          rot: [Math.PI / 2, 0, 0],
          seg: 6,
        })
      )
    }
    auger(k, [0, 0.24, 0.02], 0.034, 1.5, 0.06, { color: '#b9b4aa' })
    k.cyl('metal', 0.036, 0.008, 0.06, [0, 0.215, 0.02], { seg: 14, color: TONE.titanium })
    k.cyl('paint', 0.058, 0.066, 0.1, [0, 0.36, 0.02], { seg: 24, color: TONE.darkGrey })
    k.box('foil', [0.15, 0.2, 0.13], [0, 1.82, 0.02], { color: TONE.gold, chamfer: 0.02 })
    k.cyl('metal', 0.042, 0.042, 0.13, [0, 1.97, 0.02], { seg: 20, color: TONE.darkGrey })
    k.path(
      'rubber',
      [
        [0.05, 1.93, 0.06],
        [0.17, 1.82, 0.03],
        [0.18, 1.45, -0.04],
        [0.14, 1.2, -0.13],
      ],
      0.01
    )
  })
}

/** One of LUPEX's feet, standing at the origin: a metal belt round two idlers and a sprocket. */
function crawler(k: Kit, side: 1 | -1) {
  const w = 0.3
  const wheels = [
    { x: 0.22, y: 0.132, r: 0.1 },
    { x: 0, y: 0.3, r: 0.11 },
    { x: -0.22, y: 0.132, r: 0.1 },
  ]
  const belt = band(wheels, 0.014, 48)
  k.plate('metal', belt, w, [0, 0, 0], {
    holes: [band(wheels, 0, 48)],
    bevel: 0.003,
    color: '#8c8b88',
  })
  walk(belt, 30, (x, y, a) =>
    k.box('metal', [0.02, 0.012, w * 0.99], [x + Math.cos(a) * 0.008, y + Math.sin(a) * 0.008, 0], {
      rot: [0, 0, a],
      color: '#a9a7a2',
    })
  )
  for (const q of wheels) {
    const top = q.x === 0
    k.cyl('metal', q.r - 0.002, q.r - 0.002, w * 0.5, [q.x, q.y, 0], {
      rot: [Math.PI / 2, 0, 0],
      seg: 32,
      color: '#6f7175',
    })
    k.torus('metal', q.r - 0.016, 0.009, [q.x, q.y, side * w * 0.25], { seg: 24, color: '#a9abb0' })
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU
      k.beam(
        'metal',
        [q.x + Math.cos(a) * 0.02, q.y + Math.sin(a) * 0.02, side * w * 0.26],
        [q.x + Math.cos(a) * (q.r - 0.016), q.y + Math.sin(a) * (q.r - 0.016), side * w * 0.26],
        0.014,
        0.01
      )
    }
    k.cyl('metal', top ? 0.045 : 0.03, top ? 0.045 : 0.03, w * 0.98, [q.x, q.y, 0], {
      rot: [Math.PI / 2, 0, 0],
      seg: 20,
      color: TONE.darkGrey,
    })
  }
  for (const x of [-0.1, 0, 0.1])
    k.cyl('metal', 0.042, 0.042, w * 0.72, [x, 0.074, 0], {
      rot: [Math.PI / 2, 0, 0],
      seg: 18,
      color: '#6f7175',
    })
  // The side frames that carry the axles.
  const frame = band(
    wheels.map((q) => ({ ...q, r: 0.042 })),
    0,
    30
  )
  for (const s of [1, -1])
    k.plate('paint', frame, 0.018, [0, 0, s * w * 0.42], {
      holes: [
        [
          [-0.085, 0.142],
          [0.085, 0.142],
          [0, 0.215],
        ],
      ],
    })
}

// CubeRover, designed at Astrobotic with CMU and now Voyager's. The hull is 30 x 20 x 10 cm
// (CMU and Astrobotic's thermal paper, 2019) on four wheels 20 cm across with up to 7 cm of
// clearance (Astrobotic's payload guide), which makes it 0.40 m long. The guide gives the
// rest too: a kapton blanket on every face but the top, a white top plate that is the
// radiator, wheel spokes that are long, thin and NOT metal so that no heat leaks down them,
// fixed axles and no steering.
export function cubeRover(k: Kit) {
  const r = 0.1
  const [ax, az] = [0.1, 0.136]
  const [lo, hi] = [0.07, 0.17]
  coat(k, 0.7, () => {
    for (const x of [ax, -ax]) k.sides((s) => cubeWheel(k, x, s * az, r, 0.05))
  })
  coat(k, 0.28, () => {
    const ring = (x: number, inset: number): V3[] => [
      [x, lo + inset, -0.1 + inset],
      [x, hi - inset, -0.1 + inset],
      [x, hi - inset, 0.1 - inset],
      [x, lo + inset, 0.1 - inset],
    ]
    wrapped(
      k,
      'foil',
      [ring(-0.15, 0.005), ring(-0.145, 0), ring(0.145, 0), ring(0.15, 0.005)],
      0.029,
      0.006,
      {
        color: '#dd9a3c',
      }
    )
    k.sides((s) => {
      for (const x of [ax, -ax]) {
        // Motor, gearhead and encoder in one housing, straight from hull to hub.
        k.box('metal', [0.044, 0.044, 0.008], [x, r, s * 0.102], { color: TONE.offWhite })
        for (const [i, j] of [
          [1, 1],
          [1, -1],
          [-1, 1],
          [-1, -1],
        ])
          k.cyl('metal', 0.0022, 0.0022, 0.003, [x + i * 0.0175, r + j * 0.0175, s * 0.107], {
            rot: [Math.PI / 2, 0, 0],
            seg: 6,
            color: TONE.darkGrey,
          })
        k.cyl('metal', 0.0175, 0.0175, 0.02, [x, r, s * 0.113], {
          rot: [Math.PI / 2, 0, 0],
          seg: 20,
          color: TONE.steel,
        })
      }
      k.box('foil', [0.012, 0.09, 0.002], [0, 0.12, s * 0.1015], { color: TONE.amber })
      k.box('metal', [0.032, 0.018, 0.004], [0.045, 0.094, s * 0.102], { color: TONE.darkGrey })
    })

    // The radiator, bolted round its rim, with the array inset so an edge still sees sky.
    k.box('paint', [0.308, 0.007, 0.208], [0, hi + 0.003, 0], { chamfer: 0.002 })
    for (let i = 0; i < 7; i++)
      k.sides((s) =>
        k.cyl('metal', 0.0024, 0.0024, 0.002, [-0.141 + i * 0.047, hi + 0.0072, s * 0.096], {
          seg: 8,
          color: TONE.steel,
        })
      )
    k.sides((s) => {
      k.box('paint', [0.196, 0.0045, 0.0815], [-0.036, hi + 0.0085, s * 0.0425], {
        color: TONE.black,
      })
      cells(k, 0.19, 0.0765, [-0.036, hi + 0.0112, s * 0.0425], 2.4, {
        rot: [-Math.PI / 2, 0, 0],
        color: TONE.cellBlue,
      })
    })
    // Forward of the array: the camera head, a pair of eyes under a white hood.
    k.box('paint', [0.04, 0.026, 0.092], [0.104, hi + 0.019, 0], { color: TONE.offWhite })
    k.box('metal', [0.052, 0.003, 0.1], [0.106, hi + 0.0335, 0], { color: TONE.steel })
    k.sides((s) => lens(k, [0.128, hi + 0.019, s * 0.027], 0.0085, 0.012))
    k.box('glow', [0.002, 0.01, 0.014], [0.1245, hi + 0.019, 0])
    // The long-range radio's patch antenna, and a whip.
    k.box('paint', [0.036, 0.008, 0.036], [0.1, hi + 0.01, 0.075], { color: TONE.offWhite })
    k.box('metal', [0.026, 0.002, 0.026], [0.1, hi + 0.015, 0.075], { color: TONE.copper })
    k.cyl('metal', 0.0045, 0.0055, 0.008, [0.1, hi + 0.01, -0.076], { seg: 12 })
    k.cyl('paint', 0.0022, 0.0022, 0.06, [0.1, hi + 0.043, -0.076], { seg: 8 })
    k.path(
      'rubber',
      [
        [0.06, hi + 0.01, 0.02],
        [0.075, hi + 0.012, 0.03],
        [0.07, hi + 0.011, 0.06],
        [0.082, hi + 0.01, 0.075],
      ],
      0.0018
    )
    // Nose and tail: a payload window, connectors, and the hold-down fittings.
    k.box('metal', [0.006, 0.05, 0.11], [0.15, 0.116, 0], { color: '#b4b8bd' })
    k.box('gloss', [0.003, 0.024, 0.038], [0.1535, 0.12, 0.022])
    k.cyl('metal', 0.008, 0.008, 0.006, [0.154, 0.122, -0.026], {
      rot: [0, 0, Math.PI / 2],
      seg: 16,
      color: TONE.darkGrey,
    })
    k.box('metal', [0.006, 0.044, 0.09], [-0.15, 0.118, 0], { color: '#b4b8bd' })
    for (const z of [-0.025, 0, 0.025])
      k.cyl('metal', 0.0062, 0.0062, 0.006, [-0.154, 0.12, z], {
        rot: [0, 0, Math.PI / 2],
        seg: 14,
        color: z ? TONE.copper : TONE.darkGrey,
      })
  })
}

// The rim is bare aluminium with holes between its cleats; the spokes are pale composite.
function cubeWheel(k: Kit, x: number, z: number, r: number, w: number) {
  const face = z > 0 ? 1 : -1
  const rim = r - 0.011
  k.at([x, r, z], [0, 0, 0], () => {
    const ring = (rad: number) =>
      Array.from(
        { length: 48 },
        (_, i): V2 => [Math.cos((i / 48) * TAU) * rad, Math.sin((i / 48) * TAU) * rad]
      )
    k.plate('metal', ring(rim), w, [0, 0, 0], {
      holes: [ring(rim - 0.0022)],
      bevel: 0.0006,
      color: '#b7bac0',
    })
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU
      const b = a + Math.PI / 12
      k.box(
        'metal',
        [0.013, 0.007, w * 0.92],
        [Math.cos(a) * (r - 0.0065), Math.sin(a) * (r - 0.0065), 0],
        { rot: [0, 0, a], color: '#c2c5ca' }
      )
      for (const q of [-0.0115, 0.0115])
        k.cyl('rubber', 0.0068, 0.0068, 0.0026, [Math.cos(b) * rim, Math.sin(b) * rim, q], {
          rot: [Math.PI / 2, 0, b + Math.PI / 2],
          seg: 12,
          color: '#030303',
          dust: 0,
        })
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU
      k.beam(
        'paint',
        [Math.cos(a) * 0.012, Math.sin(a) * 0.012, face * w * 0.12],
        [Math.cos(a) * (rim - 0.001), Math.sin(a) * (rim - 0.001), face * w * 0.36],
        0.0062,
        0.0032,
        { color: '#cfc7b2' }
      )
    }
    k.cyl('metal', 0.0155, 0.0155, 0.012, [0, 0, face * w * 0.12], {
      rot: [Math.PI / 2, 0, 0],
      seg: 20,
    })
    k.cyl('metal', 0.0065, 0.0065, 0.006, [0, 0, face * w * 0.28], {
      rot: [Math.PI / 2, 0, 0],
      seg: 6,
      color: TONE.darkGrey,
    })
  })
}

/** The same outline on both sides: points given for +Z, mirrored to close the loop. */
const mirrored = (half: V2[]): V2[] => [...half, ...half.map(([z, y]): V2 => [-z, y]).reverse()]

/** A flat plate standing across the vehicle: outline is [across, up], facing +X. */
function wall(
  k: Kit,
  f: Finish,
  outline: V2[],
  t: number,
  x: number,
  o: Opts & { holes?: V2[][]; bevel?: number } = {}
) {
  k.plate(f, outline, t, [x, 0, 0], { ...o, rot: [0, Math.PI / 2, 0] })
}

// CLV-1, Astrolab's crewed rover for NASA. NASA publishes three pictures of it and no
// dimensions; its size is read off them against its wheels, taken to be the 93 cm wheels
// Astrolab flies on FLIP: about 4.0 m long, 2.3 m wide and 2.6 m to the antenna. All white:
// a nose with a truss front and two wide lamps, two seats side by side under a roof on bent
// pillars, a tall flat six-sided panel behind them, yellow grab rails, an open cargo tray
// at the back, and each wheel under its own mudguard on an arm that steers from above.
export function clv1(k: Kit) {
  const r = 0.465
  const tw = 0.23
  const [wx, wz] = [1.493, 1.15 - tw / 2 - 0.02]

  for (const fore of [1, -1])
    k.sides((s) => {
      const x = fore * wx
      const z = s * wz
      spokedWheel(k, x, z, r, tw)
      // Mudguard: a channel over the tread, down to the axle on the side away from the crew.
      const h = tw / 2 + 0.018
      const prof: V2[] = [
        [r + 0.042, -h],
        [r + 0.042, h],
        [r - 0.07, h],
        [r - 0.07, h - 0.012],
        [r + 0.022, h - 0.012],
        [r + 0.022, -h + 0.012],
        [r - 0.03, -h + 0.012],
        [r - 0.03, -h],
      ]
      const flip = s > 0 ? prof : prof.map(([a, b]): V2 => [a, -b])
      const [a, b] = fore > 0 ? [-0.12, 2.45] : [0.7, Math.PI + 0.12]
      sweep(k, 'paint', flip, a, b, [x, r, z], { seg: 30 })
      // Steering post on top, its fork down the inside of the wheel, the drive motor.
      const iz = s * (wz - h - 0.035)
      k.cyl('paint', 0.075, 0.075, 0.2, [x, 1.075, z - s * 0.03], { seg: 28 })
      k.cyl('metal', 0.083, 0.083, 0.022, [x, 0.985, z - s * 0.03], { seg: 28, color: TONE.steel })
      k.cyl('metal', 0.05, 0.05, 0.04, [x, 1.18, z - s * 0.03], { seg: 20, color: TONE.darkGrey })
      k.box('paint', [0.17, 0.05, 0.2], [x, 0.995, z - s * 0.09])
      k.plate(
        'paint',
        [
          [-0.085, 0.52],
          [-0.05, 0.03],
          [0, -0.07],
          [0.05, 0.03],
          [0.085, 0.52],
        ],
        0.045,
        [x, r, iz],
        {
          holes: [
            [
              [-0.045, 0.46],
              [-0.028, 0.16],
              [0.028, 0.16],
              [0.045, 0.46],
            ],
          ],
        }
      )
      k.cyl('metal', 0.07, 0.07, 0.06, [x, r, iz + s * 0.02], {
        rot: [Math.PI / 2, 0, 0],
        seg: 26,
        color: TONE.steel,
      })
      k.cyl('paint', 0.062, 0.062, 0.17, [x, r, iz - s * 0.09], {
        rot: [Math.PI / 2, 0, 0],
        seg: 26,
      })
      for (const q of [0.05, 0.085, 0.12])
        k.torus('metal', 0.063, 0.006, [x, r, iz - s * q], { seg: 26, color: TONE.steel })
      k.cyl('metal', 0.04, 0.05, 0.03, [x, r, iz - s * 0.185], {
        rot: [Math.PI / 2, 0, 0],
        seg: 20,
        color: TONE.darkGrey,
      })
      // The suspension arm: a fat tapered tube back to the body, and a slim link above it.
      const root: V3 = [fore * 0.7, 0.98, s * 0.76]
      k.tube('paint', root, [x - fore * 0.05, 1.07, z - s * 0.07], 0.115, { r2: 0.07, seg: 26 })
      k.sphere('paint', 0.115, root, { seg: 20 })
      k.tube('metal', mix3(root, [x, 1.07, z], 0.1), mix3(root, [x, 1.07, z], 0.14), 0.121, {
        seg: 26,
        color: TONE.steel,
      })
      k.box('paint', [0.07, 0.13, 0.045], [x - fore * 0.02, 1.2, z - s * 0.09])
      k.tube('metal', [x - fore * 0.02, 1.24, z - s * 0.09], [fore * 0.78, 1.14, s * 0.74], 0.016, {
        seg: 10,
        color: TONE.darkGrey,
      })
      k.path(
        'rubber',
        [
          [x - fore * 0.05, 1.17, z - s * 0.02],
          [x - fore * 0.14, 1.05, iz],
          [x - fore * 0.1, 0.75, iz - s * 0.01],
          [x - fore * 0.03, 0.55, iz - s * 0.07],
        ],
        0.011
      )
    })

  // Underbody: a flat pan, and the battery box the seats stand on.
  k.box('paint', [2.5, 0.09, 1.2], [-0.1, 0.61, 0], { color: TONE.offWhite, chamfer: 0.02 })
  k.box('paint', [0.86, 0.36, 1.3], [-0.42, 0.83, 0], { chamfer: 0.03 })
  k.box('metal', [0.72, 0.012, 1.16], [0.38, 0.662, 0], { color: TONE.grey })
  for (let i = 0; i < 9; i++)
    k.box('metal', [0.012, 0.014, 1.12], [0.08 + i * 0.075, 0.67, 0], { color: TONE.darkGrey })
  k.sides((s) => {
    k.box('paint', [0.26, 0.22, 0.02], [-0.2, 0.86, s * 0.652], { color: TONE.offWhite })
    k.box('paint', [0.26, 0.22, 0.02], [-0.55, 0.86, s * 0.652], { color: TONE.offWhite })
    k.box('metal', [0.9, 0.014, 0.012], [-0.4, 0.725, s * 0.655], { color: TONE.steel })
    k.box('paint', [0.78, 0.06, 0.11], [0.38, 0.6, s * 0.64])
    rail(
      k,
      'paint',
      [
        [0.02, 0.68, s * 0.66],
        [0.02, 0.72, s * 0.72],
        [-0.17, 0.72, s * 0.72],
        [-0.17, 0.75, s * 0.655],
      ],
      0.016,
      0.03,
      { color: GRAB }
    )
    rail(
      k,
      'paint',
      [
        [0.1, 0.65, s * 0.66],
        [0.0, 1.14, s * 0.7],
        [-0.3, 1.22, s * 0.7],
        [-0.38, 1.14, s * 0.68],
      ],
      0.018,
      0.08,
      { color: GRAB }
    )
  })

  // The nose. Its front face stands up as far as the lamps and then tucks in to the truss.
  const A = (s: number): V3 => [1.53, 1.11, s * 0.67]
  const B = (s: number): V3 => [1.55, 0.9, s * 0.7]
  const C = (s: number): V3 => [1.43, 0.6, s * 0.5]
  const [cx, dx] = [1.2, 0.76]
  const nose: V3[][] = [
    [A(1), A(-1), B(-1), B(1)],
    [C(1), C(-1), [cx, 0.59, -0.68], [dx, 0.59, -0.68], [dx, 0.59, 0.68], [cx, 0.59, 0.68]],
    [
      [dx, 1.13, 0.77],
      [dx, 1.13, -0.77],
      [dx, 0.59, -0.68],
      [dx, 0.59, 0.68],
    ],
  ]
  k.sides((s) => {
    nose.push(
      [A(s), [cx, 1.13, s * 0.79], [cx, 0.92, s * 0.83], B(s)],
      [B(s), [cx, 0.92, s * 0.83], [cx, 0.59, s * 0.68], C(s)],
      [
        [cx, 1.13, s * 0.79],
        [dx, 1.13, s * 0.77],
        [dx, 0.92, s * 0.8],
        [cx, 0.92, s * 0.83],
      ],
      [
        [cx, 0.92, s * 0.83],
        [dx, 0.92, s * 0.8],
        [dx, 0.59, s * 0.68],
        [cx, 0.59, s * 0.68],
      ]
    )
  })
  facets(k, 'paint', nose, [1.1, 0.85, 0], { color: '#bcbdbb' })
  facets(
    k,
    'paint',
    [
      [A(1), [cx, 1.13, 0.79], [cx, 1.13, -0.79], A(-1)],
      [
        [cx, 1.13, 0.79],
        [dx, 1.13, 0.77],
        [dx, 1.13, -0.77],
        [cx, 1.13, -0.79],
      ],
    ],
    [1.1, 0.85, 0],
    { color: TONE.offWhite }
  )
  k.at([1.495, 0.745, 0], [0, Math.PI / 2, 0], () =>
    k.at([0, 0, 0], [0.38, 0, 0], () => {
      // Behind the truss it is dark; the bars stand proud of the opening.
      const half = (y: number) => lerp(0.5, 0.69, (y + 0.16) / 0.32)
      k.plate(
        'paint',
        [
          [-half(-0.13) + 0.03, -0.13],
          [half(-0.13) - 0.03, -0.13],
          [half(0.13) - 0.03, 0.13],
          [-half(0.13) + 0.03, 0.13],
        ],
        0.01,
        [0, 0, 0.004],
        { color: '#050506', bevel: 0.001, dust: 0 }
      )
      const holes: V2[][] = []
      for (let i = -2; i <= 2; i++) {
        const up = i % 2 ? 1 : -1
        const c = i * 0.225
        holes.push([
          [c - 0.185 * (up > 0 ? 1 : 0.1), -0.105],
          [c + 0.185 * (up > 0 ? 1 : 0.1), -0.105],
          [c + 0.185 * (up > 0 ? 0.1 : 1), 0.105],
          [c - 0.185 * (up > 0 ? 0.1 : 1), 0.105],
        ])
      }
      k.plate(
        'paint',
        [
          [-half(-0.155), -0.155],
          [half(-0.155), -0.155],
          [half(0.155), 0.155],
          [-half(0.155), 0.155],
        ],
        0.045,
        [0, 0, 0.012],
        { holes, color: '#cfd0ce' }
      )
      for (const x of [-0.225, 0.225]) k.box('paint', [0.3, 0.026, 0.03], [x, -0.02, 0.014])
    })
  )
  k.sides((s) => {
    k.box('paint', [0.03, 0.125, 0.42], [1.545, 1.005, s * 0.43], { color: TONE.darkGrey })
    k.box('glow', [0.012, 0.09, 0.37], [1.562, 1.005, s * 0.43], { chamfer: 0.004 })
    k.box('paint', [0.36, 0.022, 0.5], [1.32, 1.135, s * 0.3])
    k.box('paint', [0.26, 0.022, 0.5], [0.95, 1.142, s * 0.36])
    k.cyl('metal', 0.022, 0.022, 0.01, [1.46, 1.126, s * 0.56], { seg: 14, color: TONE.darkGrey })
  })
  k.box('paint', [0.03, 0.05, 0.5], [1.532, 1.095, 0], { color: '#20242c' })
  k.box('metal', [0.44, 0.012, 0.1], [1.2, 1.142, 0], { color: TONE.steel })

  // The console between the crew: a box on a tapered stalk, gripped by yellow rails.
  k.plate(
    'paint',
    [
      [-0.035, 0],
      [0.035, 0],
      [0.035, 0.2],
      [0.13, 0.4],
      [-0.13, 0.4],
      [-0.035, 0.2],
    ],
    0.08,
    [0.79, 1.11, 0],
    { rot: [0, Math.PI / 2, 0] }
  )
  k.at([0.76, 1.66, 0], [0, 0, 0.32], () => {
    k.box('paint', [0.17, 0.32, 0.3], [0, 0, 0], { chamfer: 0.025 })
    k.box('gloss', [0.006, 0.2, 0.24], [-0.088, 0.02, 0])
    k.box('metal', [0.02, 0.05, 0.24], [-0.09, -0.12, 0], { color: TONE.darkGrey })
    k.box('paint', [0.1, 0.05, 0.36], [0, 0.2, 0], { color: GRAB })
    k.box('paint', [0.08, 0.03, 0.3], [0, 0.17, 0], { color: TONE.black })
    k.sides((s) =>
      rail(
        k,
        'paint',
        [
          [-0.01, 0.13, s * 0.15],
          [-0.03, 0.1, s * 0.22],
          [-0.03, -0.12, s * 0.22],
          [-0.01, -0.15, s * 0.15],
        ],
        0.014,
        0.04,
        { color: GRAB }
      )
    )
  })

  // The cage: bent front pillars up to the roof, and a deep six-sided frame behind the seats.
  k.sides((s) => {
    const foot: V3 = [0.84, 1.1, s * 0.76]
    const knee: V3 = [0.95, 1.74, s * 0.86]
    const head: V3 = [0.5, 2.3, s * 0.52]
    rail(k, 'paint', [foot, knee, head], 0.052, 0.1, { seg: 14 })
    k.cyl('paint', 0.07, 0.09, 0.05, [foot[0], 1.14, foot[2]], { seg: 20 })
    // Grips on the upper run of the pillar.
    const g = (t: number, d: number): V3 => {
      const p = mix3(knee, head, t)
      return [p[0] + 0.02 - d * 0.6, p[1] - d * 0.5, p[2] - s * d * 0.35]
    }
    rail(k, 'paint', [g(0.12, 0.03), g(0.16, 0.13), g(0.66, 0.13), g(0.7, 0.03)], 0.016, 0.04, {
      color: GRAB,
    })
  })
  const hex: V2[] = [
    [0.6, 0.62],
    [0.66, 1.0],
    [0.93, 1.7],
    [0.55, 2.33],
  ]
  wall(k, 'paint', mirrored(hex), 0.34, -0.62, {
    holes: [
      mirrored([
        [0.48, 0.72],
        [0.55, 1.05],
        [0.81, 1.7],
        [0.47, 2.22],
      ]),
    ],
    bevel: 0.02,
  })
  k.sides((s) => {
    k.beam('paint', [-0.46, 1.05, s * 0.705], [-0.46, 1.66, s * 0.935], 0.05, 0.02, {
      color: TONE.offWhite,
    })
    k.beam('paint', [-0.46, 1.76, s * 0.91], [-0.46, 2.26, s * 0.605], 0.05, 0.02, {
      color: TONE.offWhite,
    })
  })
  // The panel behind the crew, plain as the pictures show it but for its bolts and a cable slot.
  wall(
    k,
    'paint',
    mirrored([
      [0.52, 0.98],
      [0.62, 1.08],
      [0.88, 1.68],
      [0.86, 1.74],
      [0.53, 2.28],
    ]),
    0.05,
    -0.83
  )
  k.box('paint', [0.07, 0.1, 0.05], [-0.835, 2.25, 0.08], { color: TONE.darkGrey })
  for (const [z, y] of [
    [0.3, 2.02],
    [-0.3, 2.02],
    [0.34, 1.28],
    [-0.34, 1.28],
    [0, 1.28],
    [0.62, 1.68],
    [-0.62, 1.68],
  ])
    k.cyl('metal', 0.016, 0.016, 0.012, [-0.859, y, z], {
      rot: [0, 0, Math.PI / 2],
      seg: 10,
      color: TONE.darkGrey,
    })
  wall(
    k,
    'paint',
    mirrored([
      [0.5, 1.02],
      [0.78, 1.7],
      [0.48, 2.2],
    ]),
    0.012,
    -0.79,
    { color: TONE.grey }
  )
  k.box('paint', [0.08, 1.2, 0.09], [-0.74, 1.64, 0], { color: TONE.offWhite })

  // Roof: a flat tray with a lamp bar across its brow.
  k.box('paint', [1.24, 0.05, 1.04], [-0.12, 2.33, 0], { chamfer: 0.018 })
  k.box('paint', [0.62, 0.06, 0.74], [-0.24, 2.375, 0], { color: TONE.offWhite, chamfer: 0.02 })
  for (const x of [-0.45, -0.15, 0.15])
    k.box('paint', [0.05, 0.05, 0.94], [x, 2.285, 0], { color: TONE.grey })
  k.at([0.52, 2.3, 0], [0, 0, 0.18], () => {
    k.box('paint', [0.08, 0.13, 1.16], [0, 0, 0], { chamfer: 0.025 })
    k.sides((s) => {
      k.box('metal', [0.02, 0.09, 0.3], [0.035, 0, s * 0.35], { color: TONE.steel })
      k.box('glow', [0.01, 0.062, 0.26], [0.044, 0, s * 0.35])
    })
    for (const z of [-0.08, 0, 0.08])
      k.cyl('gloss', 0.016, 0.016, 0.014, [0.041, 0, z], { rot: [0, 0, Math.PI / 2], seg: 14 })
  })
  // Antennas on the back corners of the roof: a flat one that turns, and four whips.
  rail(
    k,
    'paint',
    [
      [-0.6, 2.33, -0.46],
      [-0.66, 2.34, -0.64],
      [-0.66, 2.45, -0.68],
    ],
    0.026,
    0.05
  )
  k.at([-0.66, 2.47, -0.69], [0, 0.35, 0.12], () => {
    k.box('paint', [0.045, 0.25, 0.13], [0.045, 0.0, 0], { chamfer: 0.012 })
    k.cyl('metal', 0.056, 0.056, 0.04, [0.01, -0.02, 0], { rot: [0, 0, Math.PI / 2], seg: 24 })
    k.cyl('metal', 0.034, 0.034, 0.05, [-0.02, -0.02, 0], {
      rot: [0, 0, Math.PI / 2],
      seg: 20,
      color: TONE.darkGrey,
    })
  })
  k.box('paint', [0.3, 0.03, 0.14], [-0.5, 2.35, 0.6])
  k.beam('paint', [-0.5, 2.34, 0.6], [-0.5, 2.18, 0.66], 0.16, 0.02)
  for (const [x, z] of [
    [-0.6, 0.56],
    [-0.6, 0.64],
    [-0.42, 0.56],
    [-0.42, 0.64],
  ])
    k.cyl('rubber', 0.009, 0.011, 0.13, [x, 2.42, z], { seg: 10 })

  // Two seats.
  for (const z of [0.36, -0.36])
    k.at([-0.3, 1.02, z], [0, 0, 0], () => {
      k.box('paint', [0.46, 0.09, 0.48], [0.02, 0.05, 0], { chamfer: 0.03 })
      k.box('rubber', [0.38, 0.03, 0.36], [0.03, 0.1, 0], { color: '#46494f' })
      k.at([-0.2, 0.1, 0], [0, 0, 0.12], () => {
        k.plate(
          'paint',
          [
            [-0.24, 0],
            [0.24, 0],
            [0.26, 0.62],
            [0.17, 0.9],
            [-0.17, 0.9],
            [-0.26, 0.62],
          ],
          0.08,
          [0, 0, 0],
          { rot: [0, Math.PI / 2, 0], bevel: 0.02 }
        )
        k.box('rubber', [0.03, 0.6, 0.36], [0.05, 0.4, 0], { color: '#46494f' })
        for (const q of [-0.1, 0.1])
          k.box('rubber', [0.016, 0.5, 0.045], [0.072, 0.48, q], { color: HARNESS })
      })
      k.box('metal', [0.36, 0.03, 0.03], [0.02, 0.17, 0.25], { color: TONE.steel })
      k.box('metal', [0.03, 0.12, 0.03], [0.16, 0.11, 0.25], { color: TONE.steel })
    })

  // The cargo tray over the back axle: an open box with cut-out sides.
  const [t0, t1] = [-0.88, -1.72]
  const [ty0, ty1] = [0.7, 1.08]
  k.box('paint', [t0 - t1, 0.04, 1.1], [(t0 + t1) / 2, ty0, 0], { color: TONE.offWhite })
  for (let i = 0; i < 6; i++)
    k.box('metal', [0.03, 0.014, 1.02], [t1 + 0.1 + i * 0.13, ty0 + 0.026, 0], { color: TONE.grey })
  const slot = (a: number, b: number, y0: number, y1: number, skew: number): V2[] => [
    [a, y0],
    [b, y0],
    [b + skew, y1],
    [a + skew, y1],
  ]
  k.sides((s) => {
    k.plate(
      'paint',
      [
        [t1, ty0 - 0.02],
        [t0, ty0 - 0.02],
        [t0, ty1],
        [t1, ty1],
      ],
      0.03,
      [0, 0, s * 0.55],
      {
        holes: [
          slot(t1 + 0.08, t1 + 0.36, 0.8, 0.88, 0),
          slot(t1 + 0.46, t0 - 0.08, 0.8, 0.88, 0),
          slot(t1 + 0.08, t1 + 0.36, 0.94, 1.02, 0),
          slot(t1 + 0.46, t0 - 0.08, 0.94, 1.02, 0),
        ],
      }
    )
    rail(
      k,
      'paint',
      [
        [t1 - 0.01, 0.79, s * 0.42],
        [t1 - 0.07, 0.79, s * 0.42],
        [t1 - 0.07, 0.79, s * 0.2],
        [t1 - 0.01, 0.79, s * 0.2],
      ],
      0.02,
      0.03,
      { color: GRAB }
    )
    k.box('paint', [0.9, 0.1, 0.09], [-1.3, 0.62, s * 0.36], { color: TONE.offWhite })
    k.box('metal', [0.02, 0.05, 0.09], [t1 - 0.015, 0.73, s * 0.5], { color: TONE.darkGrey })
  })
  wall(
    k,
    'paint',
    mirrored([
      [0.565, ty0 - 0.02],
      [0.565, ty1],
    ]),
    0.03,
    t1,
    {
      holes: [
        slot(-0.46, -0.12, 0.96, 1.03, 0.03),
        slot(0.03, 0.4, 0.96, 1.03, 0.03),
        slot(-0.46, 0.0, 0.85, 0.91, 0.03),
        slot(0.14, 0.4, 0.85, 0.91, 0.03),
      ],
    }
  )
}

// Astrolab's wheel as it is on FLIP and CLV-1: a thin pale tyre on a bright spoked rim.
function spokedWheel(k: Kit, x: number, z: number, r: number, w: number) {
  const face = z > 0 ? 1 : -1
  k.at([x, r, z], [Math.PI / 2, 0, 0], () => {
    const half = w / 2
    k.lathe(
      'paint',
      [
        [r * 0.86, -half + 0.008],
        [r * 0.97, -half],
        [r, -half * 0.8],
        [r, half * 0.8],
        [r * 0.97, half],
        [r * 0.86, half - 0.008],
      ],
      [0, 0, 0],
      { color: '#d2d1cb', seg: 52 }
    )
    k.lathe(
      'mesh',
      [
        [r * 0.86, half - 0.008],
        [r * 0.86, -half + 0.008],
      ],
      [0, 0, 0],
      { color: '#8f959c', seg: 52 }
    )
    const y = face * w * 0.3
    k.torus('paint', r * 0.84, r * 0.022, [0, y, 0], {
      rot: [Math.PI / 2, 0, 0],
      seg: 48,
      color: '#b4b8bd',
    })
    k.torus('metal', r * 0.64, r * 0.014, [0, y, 0], { rot: [Math.PI / 2, 0, 0], seg: 40 })
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU
      const at = (rad: number, da: number): V3 => [
        Math.cos(a + da) * rad,
        y,
        Math.sin(a + da) * rad,
      ]
      for (const q of [0.1, -0.1])
        k.tube('paint', at(r * 0.15, q), at(r * 0.84, 0), 0.0085, { seg: 6, color: '#a3a8ae' })
    }
    k.cyl('metal', r * 0.17, r * 0.21, w * 0.34, [0, face * w * 0.2, 0], {
      color: TONE.steel,
      seg: 28,
    })
    k.cyl('metal', r * 0.11, r * 0.11, w * 0.36, [0, face * w * 0.23, 0], {
      color: TONE.darkGrey,
      seg: 24,
    })
    k.cyl('metal', r * 0.05, r * 0.05, w * 0.4, [0, face * w * 0.24, 0], { seg: 6 })
  })
}

/** Triangular lattice cut into a panel `w` by `h`: the holes, for `plate`. */
function lattice(w: number, h: number, rows: number, bar: number, cx = 0, cy = 0): V2[][] {
  const th = h / rows
  const side = (th * 2) / Math.sqrt(3)
  const n = Math.floor(w / side)
  const holes: V2[][] = []
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < n * 2 - 1; i++) {
      const up = (i + j) % 2 === 0
      const x = cx + (i - (n * 2 - 2) / 2) * (side / 2)
      const y = cy - h / 2 + th * j
      const ins = bar * 0.5
      const [lo, hi] = [y + ins, y + th - ins]
      const half = side / 2 - ins * 1.732
      holes.push(
        up
          ? [
              [x - half, lo],
              [x + half, lo],
              [x, hi - ins],
            ]
          : [
              [x - half, hi],
              [x, lo + ins],
              [x + half, hi],
            ]
      )
    }
  return holes
}

// PEGASUS, Lunar Outpost's crewed rover for NASA. No dimensions are published. NASA asked for
// about 2 m wide by 1.7 m; the rest is read off Lunar Outpost's photographs of its full-size
// model and NASA's render: 3.4 m long on 80 cm wheels, 3.8 m across the open wings. A low
// nose with a triangular lattice grille under a strip of light, two lattice seats, bronze
// handrails, a tall white cowl behind the crew, two blue solar wings swung out from its
// back edges, a round mesh dish on top, black woven tyres, brushed mudguards lipped in copper.
export function pegasus(k: Kit) {
  const r = 0.4
  const tw = 0.27
  const [wx, wz] = [1.2, 0.865]
  const bronze = '#a4683a'
  const brushed = '#c3c7cb'

  for (const fore of [1, -1])
    k.sides((s) => {
      const x = fore * wx
      const z = s * wz
      meshWheel(k, x, z, r, tw)
      const h = tw / 2 + 0.02
      const guard: V2[] = [
        [r + 0.035, -h],
        [r + 0.05, h * 0.55],
        [r + 0.02, h],
        [r - 0.06, h + 0.004],
        [r - 0.06, h - 0.006],
        [r + 0.012, h - 0.01],
        [r + 0.036, h * 0.55],
        [r + 0.022, -h],
      ]
      const lip: V2[] = [
        [r - 0.055, h],
        [r + 0.024, h - 0.004],
        [r + 0.034, h + 0.008],
        [r - 0.055, h + 0.014],
      ]
      const side = (p: V2[]) => (s > 0 ? p : p.map(([a, b]): V2 => [a, -b]))
      const [a, b] = fore > 0 ? [-0.12, 2.7] : [0.42, Math.PI + 0.12]
      sweep(k, 'metal', side(guard), a, b, [x, r, z], { seg: 28, color: brushed })
      sweep(k, 'metal', side(lip), a, b, [x, r, z], { seg: 28, color: bronze })
      // Links to the body: two wishbones, a spring, a bolted steel bracket.
      const iz = s * (wz - h - 0.02)
      k.cyl('metal', 0.085, 0.085, 0.09, [x, r, iz + s * 0.04], {
        rot: [Math.PI / 2, 0, 0],
        seg: 24,
        color: TONE.darkGrey,
      })
      for (const [y, dy] of [
        [r + 0.1, 0.05],
        [r - 0.09, 0.02],
      ])
        for (const d of [-0.12, 0.12])
          k.tube('metal', [x, y, iz], [x + d, y + dy, s * 0.42], 0.018, { seg: 8 })
      k.tube('metal', [x - 0.05, r - 0.06, iz], [x - 0.08, r + 0.3, s * 0.46], 0.03, {
        seg: 14,
        color: TONE.darkGrey,
      })
      k.box('metal', [0.3, 0.22, 0.03], [x, r + 0.07, s * 0.45], { color: TONE.steel })
      for (const q of [-0.12, 0.12])
        for (const y of [-0.08, 0.08])
          k.cyl('metal', 0.012, 0.012, 0.012, [x + q, r + 0.07 + y, s * 0.468], {
            rot: [Math.PI / 2, 0, 0],
            seg: 6,
            color: TONE.darkGrey,
          })
      // The mudguard hangs on two short stays.
      for (const q of [-0.1, 0.1])
        k.beam('metal', [x + q, r + 0.4, iz], [x + q, r + 0.24, s * 0.46], 0.03, 0.01)
    })

  // Chassis: a dark ladder under a flat floor, with a lit step along each door.
  k.sides((s) => k.box('metal', [2.7, 0.1, 0.08], [0, 0.42, s * 0.38], { color: TONE.darkGrey }))
  for (const x of [-1.25, -0.5, 0.4, 1.2])
    k.box('metal', [0.08, 0.08, 0.8], [x, 0.42, 0], { color: TONE.darkGrey })
  k.box('metal', [0.98, 0.025, 1.24], [0.02, 0.482, 0], { color: '#5b5e63' })
  for (let i = 0; i < 8; i++)
    k.box('metal', [0.016, 0.012, 1.18], [-0.38 + i * 0.12, 0.498, 0], { color: TONE.steel })
  k.sides((s) => {
    k.box('paint', [0.84, 0.05, 0.16], [0.02, 0.4, s * 0.72], { color: TONE.darkGrey })
    k.box('glow', [0.42, 0.014, 0.008], [0.02, 0.41, s * 0.803])
    for (let i = 0; i < 5; i++)
      k.box('paint', [0.05, 0.004, 0.13], [-0.24 + i * 0.13, 0.427, s * 0.72], {
        rot: [0, 0.5, 0],
        color: TONE.offWhite,
      })
  })

  // The nose: grille box, light strip in its slot, and the hood lying back over it.
  const [gx, gw] = [1.63, 0.43]
  loft(
    k,
    'paint',
    [
      [
        [gx, 0.36, gw],
        [gx, 0.36, -gw],
        [gx - 0.02, 0.82, -gw],
        [gx - 0.02, 0.82, gw],
      ],
      [
        [gx - 0.16, 0.34, 0.54],
        [gx - 0.16, 0.34, -0.54],
        [gx - 0.18, 0.86, -0.56],
        [gx - 0.18, 0.86, 0.56],
      ],
      [
        [0.52, 0.4, 0.5],
        [0.52, 0.4, -0.5],
        [0.52, 0.95, -0.56],
        [0.52, 0.95, 0.56],
      ],
    ],
    { color: '#aab2bc' }
  )
  k.at([gx + 0.004, 0.59, 0], [0, Math.PI / 2, 0], () =>
    k.at([0, 0, 0], [-0.043, 0, 0], () => {
      k.box('paint', [0.8, 0.42, 0.006], [0, 0, 0], { color: '#060607', dust: 0 })
      k.plate(
        'metal',
        [
          [-0.43, -0.23],
          [0.43, -0.23],
          [0.43, 0.23],
          [-0.43, 0.23],
        ],
        0.014,
        [0, 0, 0.014],
        { holes: lattice(0.84, 0.42, 5, 0.022), color: '#83878d', bevel: 0.001 }
      )
    })
  )
  k.box('paint', [0.07, 0.075, 1.0], [gx - 0.06, 0.875, 0], { color: '#0c0d0f' })
  k.box('glow', [0.012, 0.026, 0.94], [gx - 0.022, 0.878, 0], { chamfer: 0.003 })
  // Hood: a folded sheet, wider than the box, bronze along its edge.
  const [h0, h1]: [V3[], V3[]] = [
    [
      [1.68, 0.915, 0.5],
      [1.6, 0.93, 0.62],
      [0.5, 1.03, 0.72],
    ],
    [
      [1.68, 0.94, 0.5],
      [1.6, 0.955, 0.62],
      [0.5, 1.06, 0.72],
    ],
  ]
  const flip = (pts: V3[]) => pts.map(([x, y, z]): V3 => [x, y, -z]).reverse()
  loft(
    k,
    'paint',
    [
      [...h0, ...flip(h0)],
      [...h1, ...flip(h1)],
    ],
    { color: '#cfd1d2' }
  )
  facets(
    k,
    'paint',
    [
      [
        [1.55, 0.958, 0.44],
        [0.62, 1.09, 0.5],
        [0.62, 1.09, -0.5],
        [1.55, 0.958, -0.44],
      ],
      [
        [1.55, 0.958, 0.44],
        [0.62, 1.09, 0.5],
        [0.62, 1.04, 0.56],
        [1.6, 0.94, 0.5],
      ],
      [
        [1.55, 0.958, -0.44],
        [0.62, 1.09, -0.5],
        [0.62, 1.04, -0.56],
        [1.6, 0.94, -0.5],
      ],
      [
        [0.62, 1.09, 0.5],
        [0.62, 1.09, -0.5],
        [0.55, 1.04, -0.56],
        [0.55, 1.04, 0.56],
      ],
    ],
    [1.1, 0.9, 0],
    { color: '#b9bcbe' }
  )
  k.at([1.085, 1.027, 0], [0, Math.PI / 2, 0], () =>
    k.at([0, 0, 0], [-Math.PI / 2 + 0.141, 0, 0], () => {
      k.box('paint', [0.6, 0.56, 0.004], [0, 0, 0.003], { color: '#0b0c0e', dust: 0.4 })
      k.plate(
        'metal',
        [
          [-0.31, -0.29],
          [0.31, -0.29],
          [0.31, 0.29],
          [-0.31, 0.29],
        ],
        0.004,
        [0, 0, 0.0075],
        { holes: lattice(0.6, 0.54, 4, 0.03), color: '#8c9096', bevel: 0.0005 }
      )
    })
  )
  k.sides((s) => {
    rail(
      k,
      'metal',
      [
        [1.665, 0.925, s * 0.5],
        [1.59, 0.94, s * 0.625],
        [0.5, 1.043, s * 0.726],
        [0.36, 0.86, s * 0.66],
        [0.3, 0.5, s * 0.62],
      ],
      0.012,
      0.05,
      { color: bronze }
    )
    // The body side falling from hood to floor behind the front wheel.
    facets(
      k,
      'paint',
      [
        [
          [0.98, 0.985, s * 0.68],
          [0.5, 1.03, s * 0.72],
          [0.36, 0.86, s * 0.66],
          [0.3, 0.46, s * 0.62],
          [0.78, 0.46, s * 0.6],
        ],
      ],
      [0.6, 0.7, 0],
      { color: '#b3bcc8' }
    )
    k.beam('metal', [0.5, 1.03, s * 0.69], [0.3, 0.5, s * 0.6], 0.03, 0.05, { color: brushed })
  })
  facets(
    k,
    'metal',
    [
      [
        [0.5, 1.03, 0.7],
        [0.5, 1.03, -0.7],
        [0.32, 0.49, -0.6],
        [0.32, 0.49, 0.6],
      ],
    ],
    [1, 0.7, 0],
    { color: '#6e737a' }
  )

  // Centre console: a screen on a post.
  k.beam('metal', [0.34, 0.5, 0], [0.42, 1.12, 0], 0.09, 0.07, { color: TONE.darkGrey })
  k.at([0.42, 1.27, 0], [0, 0, 0.3], () => {
    k.box('paint', [0.06, 0.32, 0.24], [0, 0, 0], { color: TONE.black, chamfer: 0.015 })
    k.box('gloss', [0.006, 0.26, 0.2], [-0.032, 0.01, 0])
    k.box('metal', [0.02, 0.05, 0.28], [0.02, -0.18, 0], { color: TONE.steel })
  })

  // Handrails: up from the floor at each door, over, and across to the console.
  k.sides((s) => {
    rail(
      k,
      'metal',
      [
        [0.3, 0.43, s * 0.8],
        [0.3, 1.18, s * 0.8],
        [0.4, 1.34, s * 0.66],
        [0.46, 1.34, s * 0.2],
        [0.46, 1.06, s * 0.17],
      ],
      0.019,
      0.06,
      { color: bronze, seg: 10 }
    )
    k.cyl('metal', 0.034, 0.034, 0.014, [0.3, 0.432, s * 0.8], { seg: 16, color: TONE.darkGrey })
  })

  // Seats, cut from plate.
  for (const z of [0.36, -0.36]) {
    k.at([-0.28, 0.86, z], [Math.PI / 2, 0, 0], () =>
      k.plate(
        'metal',
        [
          [-0.22, -0.22],
          [0.2, -0.22],
          [0.26, -0.16],
          [0.26, 0.16],
          [0.2, 0.22],
          [-0.22, 0.22],
        ],
        0.014,
        [0, 0, 0],
        { holes: lattice(0.42, 0.38, 5, 0.02), color: '#d6d8da', bevel: 0.001 }
      )
    )
    k.box('metal', [0.4, 0.03, 0.03], [-0.28, 0.835, z + 0.19], { color: TONE.steel })
    k.box('metal', [0.4, 0.03, 0.03], [-0.28, 0.835, z - 0.19], { color: TONE.steel })
    k.box('metal', [0.16, 0.34, 0.24], [-0.32, 0.66, z], { color: TONE.darkGrey })
    k.at([-0.52, 0.9, z], [0, Math.PI / 2, 0], () =>
      k.at([0, 0, 0], [-0.16, 0, 0], () =>
        k.plate(
          'metal',
          [
            [-0.23, 0],
            [0.23, 0],
            [0.26, 0.16],
            [0.15, 0.56],
            [-0.15, 0.56],
            [-0.26, 0.16],
          ],
          0.016,
          [0, 0, 0],
          {
            color: '#d6d8da',
            bevel: 0.001,
            holes: [
              ...lattice(0.42, 0.14, 2, 0.018, 0, 0.1),
              [
                [-0.12, 0.52],
                [0.12, 0.52],
                [0, 0.36],
              ],
              [
                [-0.195, 0.24],
                [-0.03, 0.34],
                [-0.142, 0.48],
              ],
              [
                [0.195, 0.24],
                [0.142, 0.48],
                [0.03, 0.34],
              ],
              [
                [-0.15, 0.22],
                [0.15, 0.22],
                [0, 0.31],
              ],
            ],
          }
        )
      )
    )
    for (const q of [-0.26, 0.26])
      rail(
        k,
        'metal',
        [
          [-0.46, 0.87, z + q],
          [-0.42, 1.08, z + q],
          [-0.16, 1.05, z + q],
          [-0.12, 0.87, z + q],
        ],
        0.013,
        0.04,
        { color: bronze }
      )
  }

  // Rear deck over the axle, and its skirts running down to the doors.
  loft(
    k,
    'paint',
    [
      [
        [-0.56, 0.5, 0.56],
        [-0.56, 0.5, -0.56],
        [-0.56, 0.88, -0.66],
        [-0.56, 0.88, 0.66],
      ],
      [
        [-1.62, 0.56, 0.5],
        [-1.62, 0.56, -0.5],
        [-1.62, 0.9, -0.6],
        [-1.62, 0.9, 0.6],
      ],
    ],
    { color: '#a3abb6' }
  )
  k.box('paint', [1.18, 0.03, 1.5], [-1.09, 0.915, 0], { color: '#cfd1d2' })
  k.sides((s) => {
    facets(
      k,
      'paint',
      [
        [
          [-0.06, 0.62, s * 0.7],
          [-0.02, 0.76, s * 0.72],
          [-0.52, 1.0, s * 0.78],
          [-0.86, 0.96, s * 0.78],
          [-0.6, 0.5, s * 0.7],
          [-0.2, 0.46, s * 0.68],
        ],
      ],
      [-0.4, 0.8, 0],
      { color: '#cfd1d2' }
    )
    k.beam('metal', [-0.12, 0.62, s * 0.66], [-0.56, 0.8, s * 0.66], 0.05, 0.05, {
      color: TONE.steel,
    })
    rail(
      k,
      'metal',
      [
        [-1.66, 0.93, s * 0.76],
        [-0.86, 0.95, s * 0.79],
        [-0.62, 0.52, s * 0.71],
        [-0.2, 0.46, s * 0.69],
      ],
      0.012,
      0.04,
      { color: bronze }
    )
  })
  k.box('metal', [0.03, 0.2, 0.7], [-1.635, 0.72, 0], { color: TONE.steel })
  k.sides((s) => {
    k.box('glow', [0.01, 0.04, 0.14], [-1.655, 0.78, s * 0.24], { color: '#a02018' })
    k.cyl('metal', 0.03, 0.03, 0.03, [-1.65, 0.67, s * 0.18], {
      rot: [0, 0, Math.PI / 2],
      seg: 16,
      color: TONE.darkGrey,
    })
  })

  // The cowl: a white hood open to the front, narrowing to its roof.
  const cowl = (x: number, lo: number, hi: number, foot: number, head: number): V3[] => [
    [x, lo, foot],
    [x, hi - 0.1, head + 0.03],
    [x, hi, head - 0.08],
    [x, hi, -head + 0.08],
    [x, hi - 0.1, -head - 0.03],
    [x, lo, -foot],
  ]
  const front = cowl(-0.62, 0.95, 1.95, 0.75, 0.56)
  const back = cowl(-1.2, 0.93, 1.9, 0.7, 0.49)
  const inF = cowl(-0.62, 0.95, 1.92, 0.715, 0.525)
  const inB = cowl(-1.1, 0.93, 1.87, 0.67, 0.46)
  // Lean: the foot of the opening is further forward than its top.
  const lean = (ring: V3[], d: number) => ring.map(([x, y, z]): V3 => [x - (y - 0.95) * d, y, z])
  const [F, B, IF, IB] = [lean(front, 0.12), lean(back, -0.12), lean(inF, 0.12), lean(inB, -0.12)]
  for (let i = 0; i < 5; i++) {
    const c: V3 = [-0.9, 1.4, 0]
    facets(k, 'paint', [[F[i], F[i + 1], B[i + 1], B[i]]], c)
    // The lining faces inward, so it looks away from a point outside the same wall.
    const far: V3 = [-0.9, (F[i][1] + F[i + 1][1]) * 2 - 4.2, (F[i][2] + F[i + 1][2]) * 2]
    facets(k, 'paint', [[IF[i], IF[i + 1], IB[i + 1], IB[i]]], far, { color: TONE.grey })
    facets(k, 'paint', [[F[i], F[i + 1], IF[i + 1], IF[i]]], [-3, 1.4, 0], { color: TONE.offWhite })
  }
  facets(k, 'paint', [B], [-0.9, 1.4, 0], { color: TONE.offWhite })
  facets(k, 'paint', [IB], [-3, 1.4, 0], { color: '#4b4f55' })
  // Inside: a rack with the stowed blanket panel, a light bar under the brow.
  k.box('metal', [0.03, 0.8, 0.05], [-1.0, 1.36, 0], { color: TONE.steel })
  for (const y of [1.1, 1.62])
    k.box('metal', [0.03, 0.04, 1.02], [-1.0, y, 0], { color: TONE.steel })
  k.box('paint', [0.06, 0.05, 0.92], [-0.79, 1.875, 0], { color: TONE.darkGrey })
  k.box('glow', [0.01, 0.03, 0.86], [-0.757, 1.872, 0])
  k.sides((s) => {
    k.box('metal', [0.42, 0.014, 0.01], [-0.88, 1.2, s * 0.69], { rot: [s * -0.2, s * 0.08, 0] })
    k.beam('metal', [-0.99, 1.78, s * 0.52], [-0.99, 1.8, s * 0.78], 0.05, 0.014, {
      color: TONE.darkGrey,
    })
    k.cyl('metal', 0.016, 0.02, 0.05, [-0.99, 1.82, s * 0.76], { seg: 14 })
    k.cyl('rubber', 0.008, 0.01, 0.2, [-0.99, 1.93, s * 0.76], { seg: 8 })

    // A solar wing on two hinges: swept back, its outer end lifted.
    k.at([-1.17, 1.42, s * 0.62], [0, -s * 0.3, 0], () =>
      k.at([0, 0, 0], [-s * 0.32, 0, 0], () => {
        k.panel([1.2, 0.84], [0, 0, s * 0.68], {
          rot: [0, Math.PI / 2, 0],
          color: '#0b1a4a',
          t: 0.018,
          margin: 0.012,
          frame: TONE.steel,
          back: '#26292f',
          dust: 0.5,
        })
        k.box('metal', [0.02, 0.03, 1.16], [-0.018, 0, s * 0.68], { color: TONE.steel })
        for (const z of [0.3, 0.68, 1.06])
          k.box('metal', [0.018, 0.8, 0.03], [-0.018, 0, s * z], { color: TONE.steel })
        for (const y of [-0.27, 0.27]) {
          k.box('metal', [0.024, 0.045, 0.17], [-0.002, y + s * 0, s * 0.05], {
            color: TONE.darkGrey,
          })
          k.cyl('metal', 0.018, 0.018, 0.09, [0, y, s * 0.02], { seg: 14 })
        }
      })
    )
  })

  // The dish: dark mesh on ribs, on a slim mast.
  k.cyl('metal', 0.06, 0.07, 0.03, [-0.95, 1.945, 0], { seg: 24, color: TONE.steel })
  k.cyl('metal', 0.018, 0.022, 0.4, [-0.95, 2.15, 0], { seg: 16 })
  k.at([-0.95, 2.36, 0], [0, 0, -1.05], () => {
    const R = 0.29
    k.cyl('metal', 0.04, 0.05, 0.07, [0, -0.02, 0], { seg: 18, color: TONE.darkGrey })
    k.dish('mesh', R, 0.07, [0, 0.015, 0], { color: '#3c3f44', feed: false })
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU
      const at = (q: number): V3 => [Math.cos(a) * R * q, q * q * 0.07 + 0.022, Math.sin(a) * R * q]
      k.tube('metal', at(0.1), at(0.55), 0.004, { seg: 5 })
      k.tube('metal', at(0.55), at(1), 0.004, { seg: 5 })
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU
      k.tube('metal', [Math.cos(a) * 0.15, 0.045, Math.sin(a) * 0.15], [0, 0.22, 0], 0.006, {
        seg: 6,
      })
    }
    k.cyl('metal', 0.022, 0.03, 0.05, [0, 0.22, 0], { seg: 14 })
  })
}

// Pegasus's wheel: a black woven tyre, a bolted ring, one flat bar across the opening.
function meshWheel(k: Kit, x: number, z: number, r: number, w: number) {
  const face = z > 0 ? 1 : -1
  k.at([x, r, z], [Math.PI / 2, 0, 0], () => {
    const half = w / 2
    const prof: V2[] = [[r * 0.64, -half * 0.8]]
    for (let i = 0; i <= 12; i++) {
      const a = -Math.PI / 2 + (i / 12) * Math.PI
      const groove = i > 2 && i < 10 && i % 2 ? r * 0.012 : 0
      prof.push([r * 0.8 + Math.cos(a) * r * 0.2 - groove, Math.sin(a) * half])
    }
    prof.push([r * 0.64, half * 0.8])
    k.lathe('mesh', prof, [0, 0, 0], { color: '#34363a', seg: 48 })
    // Cords of the weave where they cross the sidewall.
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * TAU
      const at = (q: number, d: number, y: number): V3 => [
        Math.cos(a + d) * r * q,
        face * y,
        Math.sin(a + d) * r * q,
      ]
      k.tube('metal', at(0.68, 0, half * 0.86), at(0.84, 0.1, half * 1.005), 0.0045, {
        seg: 4,
        color: '#5a5d62',
      })
    }
    const ring = (q: number, n = 40) =>
      Array.from(
        { length: n },
        (_, i): V2 => [Math.cos((i / n) * TAU) * r * q, Math.sin((i / n) * TAU) * r * q]
      )
    k.plate('metal', ring(0.68), 0.02, [0, face * half * 0.82, 0], {
      rot: [Math.PI / 2, 0, 0],
      holes: [ring(0.54)],
      color: '#8b8f95',
      bevel: 0.003,
    })
    k.lathe(
      'mesh',
      [
        [r * 0.62, half * 0.8],
        [r * 0.62, -half * 0.8],
      ],
      [0, 0, 0],
      { color: TONE.darkGrey, seg: 40 }
    )
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU
      k.cyl(
        'metal',
        0.009,
        0.009,
        0.012,
        [Math.cos(a) * r * 0.61, face * (half * 0.82 + 0.014), Math.sin(a) * r * 0.61],
        { seg: 6 }
      )
    }
    k.box('metal', [r * 1.12, 0.018, r * 0.2], [0, face * half * 0.7, 0], {
      rot: [0, 0.6, 0],
      color: '#7a7e84',
    })
    k.cyl('metal', r * 0.24, r * 0.28, w * 0.5, [0, face * half * 0.1, 0], {
      seg: 28,
      color: TONE.darkGrey,
    })
    k.cyl('metal', r * 0.13, r * 0.13, 0.03, [0, face * half * 0.8, 0], { seg: 24 })
    k.cyl('metal', r * 0.06, r * 0.06, 0.02, [0, face * (half * 0.8 + 0.018), 0], {
      seg: 6,
      color: TONE.darkGrey,
    })
  })
}

/** A strip of sheet standing across the vehicle: a line of [x, y] drawn out along Z. */
function ribbon(k: Kit, f: Finish, line: V2[], z0: number, z1: number, o: Opts = {}) {
  const p: number[] = []
  const n: number[] = []
  const idx: number[] = []
  line.forEach(([x, y], i) => {
    const a = line[Math.max(0, i - 1)]
    const b = line[Math.min(line.length - 1, i + 1)]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    for (const z of [z0, z1]) {
      p.push(x, y, z)
      n.push(-(b[1] - a[1]) / l, (b[0] - a[0]) / l, 0)
    }
    if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2)
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3))
  g.setIndex(idx)
  k.add(f, g, HERE, o)
}

// MOON RACER, Intuitive Machines' crewed rover, 4.6 m long. The one published picture gives
// the shape: a wide low nose between the front wheels with square lamps set back in its
// corners and a camera block under the middle; grey mudguards that run down into the
// sills; two seats with red and blue head rests under a wedge of roof; a pack of equipment
// behind them with a long canister along each side; a tall lamp mast; and Michelin's airless
// wheels, a ring of loops between a pale hub and a chevron tread. Only the length is published.
export function moonRacer(k: Kit) {
  const r = 0.47
  const tw = 0.4
  const [wx, wz] = [1.58, 1.0]
  const skin = '#6b7177'
  const dark = '#2a2d31'

  for (const fore of [1, -1])
    k.sides((s) => {
      const x = fore * wx
      const z = s * wz
      loopWheel(k, x, z, r, tw)
      const h = tw / 2 + 0.035
      const guard: V2[] = [
        [r + 0.03, -h],
        [r + 0.075, -h * 0.6],
        [r + 0.085, h * 0.5],
        [r + 0.05, h],
        [r - 0.02, h + 0.012],
        [r - 0.02, h],
        [r + 0.03, h - 0.02],
        [r + 0.062, h * 0.5],
        [r + 0.052, -h * 0.6],
        [r + 0.01, -h],
      ]
      const side = s > 0 ? guard : guard.map(([a, b]): V2 => [a, -b])
      const [a, b] = fore > 0 ? [1.05, 3.25] : [-0.25, 2.2]
      sweep(k, 'paint', side, a, b, [x, r, z], { seg: 26, color: skin })
      // Axle, knuckle and links.
      const iz = s * (wz - h - 0.03)
      k.cyl('metal', 0.1, 0.1, 0.1, [x, r, iz + s * 0.04], {
        rot: [Math.PI / 2, 0, 0],
        seg: 26,
        color: TONE.darkGrey,
      })
      for (const d of [-0.16, 0.16]) {
        k.tube('metal', [x, r + 0.1, iz], [x + d, r + 0.14, s * 0.46], 0.024, { seg: 8 })
        k.tube('metal', [x, r - 0.09, iz], [x + d, r - 0.04, s * 0.42], 0.028, { seg: 8 })
      }
      k.tube('metal', [x, r - 0.05, iz], [x, r + 0.42, s * 0.5], 0.036, {
        seg: 14,
        color: TONE.darkGrey,
      })
    })

  // Nose lamps on the front mudguards.
  k.sides((s) => {
    k.at([wx + 0.2, r + 0.535, s * wz], [0, 0, -0.38], () => {
      k.box('paint', [0.24, 0.05, 0.22], [0, 0, 0], { color: dark, chamfer: 0.016 })
      for (const q of [-0.05, 0.05]) k.box('glow', [0.012, 0.024, 0.075], [0.118, 0.0, q])
    })
  })

  // Belly pan and floor.
  k.box('metal', [3.5, 0.09, 0.84], [-0.05, 0.42, 0], { color: dark })
  // The frame at the back that carries the wheels, the mudguards and the pack.
  k.box('paint', [1.02, 0.54, 1.0], [-1.6, 0.73, 0], { color: '#3a3e43', chamfer: 0.04 })
  k.box('paint', [0.03, 0.34, 0.7], [-2.12, 0.74, 0], { color: '#5a5f65' })
  for (const y of [0.66, 0.72, 0.78, 0.84])
    k.box('paint', [0.012, 0.016, 0.56], [-2.138, y, 0], { color: '#16181b' })
  k.sides((s) => {
    k.box('paint', [0.03, 0.05, 0.09], [-2.14, 0.6, s * 0.28], { color: TONE.steel })
    for (const x of [-1.9, -1.26])
      k.beam('metal', [x, 0.86, s * 0.48], [x, 0.93, s * 0.79], 0.05, 0.026, { color: dark })
    for (const x of [-1.95, -1.25])
      k.beam('metal', [x, 0.8, s * 0.48], [x, 1.0, s * 0.62], 0.05, 0.03, { color: dark })
    k.beam('metal', [-1.08, 0.94, s * 0.79], [-1.16, 1.02, s * 0.62], 0.06, 0.03, { color: dark })
  })
  k.box('metal', [1.2, 0.03, 1.5], [0, 0.45, 0], { color: '#4a4e54' })
  for (let i = 0; i < 8; i++)
    k.box('metal', [0.016, 0.014, 1.42], [-0.48 + i * 0.13, 0.47, 0], { color: TONE.steel })

  // The nose, broad and flat, tucking under to a dark chin.
  const hood = (
    x: number,
    w: number,
    top: number,
    brow: number,
    chin: number,
    cw: number
  ): V3[] => [
    [x, chin, cw],
    [x, brow, w],
    [x, top, w - 0.12],
    [x, top, -w + 0.12],
    [x, brow, -w],
    [x, chin, -cw],
  ]
  loft(
    k,
    'paint',
    [
      hood(0.62, 0.76, 1.06, 0.92, 0.5, 0.6),
      hood(1.35, 0.74, 1.0, 0.84, 0.46, 0.56),
      hood(2.06, 0.72, 0.9, 0.78, 0.54, 0.56),
      hood(2.26, 0.62, 0.845, 0.79, 0.68, 0.54),
    ],
    { color: skin }
  )
  loft(
    k,
    'paint',
    [
      hood(1.2, 0.58, 0.6, 0.5, 0.38, 0.5),
      hood(1.98, 0.56, 0.64, 0.56, 0.42, 0.48),
      hood(2.12, 0.5, 0.66, 0.6, 0.52, 0.44),
    ],
    { color: dark }
  )
  // Hood seams, latches and the row of marker lights along its front edge.
  k.at([1.0, 1.046, 0], [0, 0, -0.082], () => {
    k.box('paint', [0.7, 0.012, 0.92], [0, 0.002, 0], { color: '#7a8086' })
    k.box('paint', [0.5, 0.014, 0.3], [0.02, 0.008, 0], { color: dark })
    for (const x of [-0.31, 0.31])
      k.sides((s) =>
        k.cyl('metal', 0.014, 0.014, 0.012, [x, 0.012, s * 0.41], { seg: 10, color: dark })
      )
  })
  for (let i = -9; i <= 9; i++)
    k.box('glow', [0.01, 0.01, 0.026], [2.263, 0.835, i * 0.052], { chamfer: 0.002 })
  k.sides((s) => {
    // A square lamp at each corner, deep in a dark surround.
    k.at([2.185, 0.765, s * 0.5], [0, -s * 0.3, 0], () => {
      k.box('paint', [0.16, 0.15, 0.33], [0, -0.012, 0], { color: '#101215', chamfer: 0.03 })
      k.box('glow', [0.014, 0.085, 0.13], [0.074, 0.0, s * 0.06], { chamfer: 0.004 })
      k.box('glow', [0.014, 0.016, 0.24], [0.078, -0.062, 0], { chamfer: 0.003 })
    })
  })
  // The camera block hung under the brow.
  k.box('paint', [0.16, 0.17, 0.36], [2.2, 0.66, 0], { color: '#565b61', chamfer: 0.025 })
  k.box('paint', [0.02, 0.07, 0.26], [2.274, 0.69, 0], { color: '#0d0e10' })
  for (const z of [-0.075, 0, 0.075]) {
    k.cyl('gloss', 0.026, 0.026, 0.012, [2.284, 0.69, z], { rot: [0, 0, Math.PI / 2], seg: 18 })
    k.cyl('glow', 0.013, 0.013, 0.004, [2.291, 0.69, z], { rot: [0, 0, Math.PI / 2], seg: 14 })
  }
  k.sides((s) => {
    k.beam('metal', [2.12, 0.55, s * 0.14], [2.24, 0.59, s * 0.14], 0.03, 0.02)
    k.cyl('metal', 0.02, 0.02, 0.05, [2.18, 0.6, s * 0.32], { rot: [0, 0, Math.PI / 2], seg: 12 })
  })

  // Sills: the mudguards run down into them, over an open step with its own rail.
  k.sides((s) => {
    k.plate(
      'paint',
      [
        [1.06, 0.5],
        [1.02, 0.74],
        [0.72, 0.96],
        [0.6, 0.96],
        [0.56, 0.62],
        [0.42, 0.5],
        [-0.46, 0.5],
        [-0.72, 0.7],
        [-0.94, 0.98],
        [-1.1, 0.98],
        [-1.04, 0.56],
        [-1.02, 0.4],
        [1.04, 0.4],
      ],
      0.05,
      [0, 0, s * 0.8],
      { color: skin, bevel: 0.014 }
    )
    k.box('metal', [0.82, 0.03, 0.14], [0, 0.34, s * 0.86], { color: TONE.darkGrey })
    for (const x of [-0.36, 0, 0.36])
      k.beam('metal', [x, 0.42, s * 0.78], [x, 0.345, s * 0.88], 0.03, 0.016)
    rail(
      k,
      'metal',
      [
        [0.5, 0.52, s * 0.8],
        [0.54, 1.0, s * 0.82],
        [0.6, 1.16, s * 0.7],
        [0.62, 1.02, s * 0.6],
      ],
      0.017,
      0.06,
      { color: '#2a2d31' }
    )
  })

  // Dash and hand controller.
  k.box('paint', [0.12, 0.2, 1.3], [0.6, 1.08, 0], { color: dark, chamfer: 0.03 })
  k.at([0.5, 1.2, 0], [0, 0, 0.35], () => {
    k.box('paint', [0.05, 0.24, 0.36], [0, 0, 0], { color: '#17191c' })
    k.box('gloss', [0.006, 0.19, 0.31], [-0.027, 0, 0])
  })
  k.box('metal', [0.5, 0.1, 0.16], [-0.05, 0.78, 0], { color: dark })
  k.cyl('metal', 0.012, 0.012, 0.12, [0.1, 0.88, 0], { seg: 10 })
  k.sphere('rubber', 0.026, [0.1, 0.95, 0], { seg: 14 })

  // Seats: dark blue shells, red across the head rests.
  for (const z of [0.37, -0.37])
    k.at([-0.34, 0.5, z], [0, 0, 0], () => {
      k.box('metal', [0.36, 0.2, 0.34], [0.02, 0.1, 0], { color: dark })
      k.box('rubber', [0.5, 0.1, 0.46], [0.04, 0.25, 0], { color: '#142342', chamfer: 0.03 })
      k.at([-0.22, 0.28, 0], [0, 0, 0.17], () => {
        k.box('rubber', [0.1, 0.86, 0.46], [0, 0.42, 0], { color: '#142342', chamfer: 0.035 })
        k.box('rubber', [0.03, 0.62, 0.3], [0.05, 0.36, 0], { color: '#1b1f25' })
        k.box('rubber', [0.112, 0.09, 0.47], [0, 0.83, 0], { color: '#8e1f18', chamfer: 0.03 })
        for (const q of [-0.21, 0.21])
          k.box('rubber', [0.16, 0.3, 0.05], [0.07, 0.68, q], { color: '#142342', chamfer: 0.02 })
        for (const q of [-0.09, 0.09])
          k.box('rubber', [0.012, 0.6, 0.04], [0.068, 0.4, q], { color: '#0f1012' })
      })
      k.box('rubber', [0.34, 0.04, 0.05], [0.06, 0.42, 0.27], { color: '#23262a' })
    })

  // Equipment pack behind the seats, in bays, with its vents and handles.
  k.at([-0.118, 0, 0], [0, 0, 0], () => {
    k.box('metal', [1.2, 0.08, 1.3], [-1.55, 1.03, 0], { color: dark })
    k.box('paint', [0.98, 0.5, 1.12], [-1.52, 1.32, 0], { color: '#4a4f55', chamfer: 0.04 })
    k.sides((s) => {
      for (const [x, w] of [
        [-1.76, 0.4],
        [-1.3, 0.42],
      ]) {
        k.box('paint', [w, 0.36, 0.02], [x, 1.28, s * 0.565], { color: '#646a71' })
        for (const y of [1.16, 1.2, 1.24])
          k.box('paint', [w * 0.7, 0.012, 0.012], [x, y, s * 0.578], { color: '#16181b' })
        k.box('metal', [0.1, 0.02, 0.03], [x, 1.41, s * 0.585], { color: TONE.steel })
      }
      // A canister along the side, strapped to two cradles.
      const [cy, cz] = [1.6, s * 0.69]
      k.cyl('paint', 0.145, 0.145, 1.06, [-1.62, cy, cz], {
        rot: [0, 0, Math.PI / 2],
        seg: 36,
        color: '#868b90',
      })
      for (const x of [-2.1, -1.86, -1.38, -1.12])
        k.cyl('metal', 0.15, 0.15, 0.035, [x, cy, cz], {
          rot: [0, 0, Math.PI / 2],
          seg: 36,
          color: TONE.steel,
        })
      for (const x of [-2.155, -1.085])
        k.cyl('metal', 0.12, 0.12, 0.05, [x, cy, cz], {
          rot: [0, 0, Math.PI / 2],
          seg: 30,
          color: TONE.darkGrey,
        })
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU
        k.cyl(
          'metal',
          0.011,
          0.011,
          0.014,
          [-1.056, cy + Math.cos(a) * 0.09, cz + Math.sin(a) * 0.09],
          { rot: [0, 0, Math.PI / 2], seg: 6 }
        )
      }
      k.cyl('metal', 0.03, 0.03, 0.06, [-1.04, cy, cz], { rot: [0, 0, Math.PI / 2], seg: 16 })
      for (const x of [-1.95, -1.3])
        k.beam('metal', [x, 1.38, s * 0.56], [x, 1.47, s * 0.66], 0.06, 0.1, { color: dark })
      k.path(
        'rubber',
        [
          [-1.02, 1.6, cz],
          [-0.96, 1.5, cz - s * 0.04],
          [-0.98, 1.25, s * 0.56],
          [-0.96, 1.02, s * 0.5],
        ],
        0.016
      )
    })
    k.box('paint', [0.03, 0.34, 0.9], [-2.02, 1.3, 0], { color: '#646a71' })
    k.sides((s) => k.box('glow', [0.012, 0.05, 0.12], [-2.04, 1.4, s * 0.34], { color: '#a02018' }))
    k.cyl('metal', 0.06, 0.06, 0.04, [-2.05, 1.26, 0], { rot: [0, 0, Math.PI / 2], color: dark })
  })

  // Roof: a wedge from the pack forward over the crew, on two posts from the dash.
  const slab = (x: number, w: number, lo: number, hi: number): V3[] => [
    [x, lo, w - 0.05],
    [x, (lo + hi) / 2, w],
    [x, hi, w - 0.1],
    [x, hi, -w + 0.1],
    [x, (lo + hi) / 2, -w],
    [x, lo, -w + 0.05],
  ]
  loft(
    k,
    'paint',
    [
      slab(-1.98, 0.5, 1.76, 1.88),
      slab(-1.8, 0.6, 1.72, 1.96),
      slab(-0.95, 0.68, 1.75, 1.99),
      slab(0.34, 0.6, 1.8, 1.92),
      slab(0.46, 0.52, 1.82, 1.87),
    ],
    { color: skin }
  )
  k.box('paint', [0.9, 0.2, 0.96], [-1.45, 1.66, 0], { color: dark })
  k.box('paint', [0.8, 0.02, 0.66], [-0.5, 1.985, 0], { rot: [0, 0, -0.054], color: '#7a8086' })
  for (const x of [-0.72, -0.24])
    k.box('paint', [0.012, 0.03, 0.66], [x, 1.985 - (x + 0.5) * 0.054, 0], { color: dark })
  k.sides((s) => {
    k.tube('metal', [0.62, 1.06, s * 0.6], [0.36, 1.84, s * 0.52], 0.022, { seg: 10, color: dark })
    k.box('paint', [0.9, 0.06, 0.012], [-0.55, 1.865, s * 0.672], {
      rot: [0, s * 0.062, 0],
      color: '#b4b8bc',
    })
    for (const y of [1.84, 1.9])
      k.cyl('glow', 0.02, 0.02, 0.012, [-1.25, y, s * 0.655], {
        rot: [Math.PI / 2, 0, 0],
        seg: 16,
      })
    for (const y of [1.835, 1.865])
      k.cyl('glow', 0.012, 0.012, 0.01, [0.47, y, s * 0.42], { rot: [0, 0, Math.PI / 2], seg: 12 })
    // The swept fin on each shoulder of the roof.
    k.plate(
      'paint',
      [
        [-1.72, 1.93],
        [-1.4, 1.96],
        [-1.68, 2.16],
        [-1.76, 2.16],
      ],
      0.03,
      [0, 0, s * 0.5],
      { color: '#50555b' }
    )
  })
  // The mast: slim, dark, with a ring of lamps at its head.
  k.cyl('metal', 0.035, 0.045, 0.06, [-1.9, 1.92, -0.36], { seg: 18, color: dark })
  k.cyl('metal', 0.014, 0.018, 0.78, [-1.9, 2.32, -0.36], { seg: 14, color: dark })
  k.cyl('paint', 0.045, 0.03, 0.06, [-1.9, 2.72, -0.36], { seg: 20, color: dark })
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.4
    k.cyl(
      'glow',
      0.012,
      0.012,
      0.01,
      [-1.9 + Math.cos(a) * 0.04, 2.73, -0.36 + Math.sin(a) * 0.04],
      { rot: [0, -a, Math.PI / 2], seg: 10 }
    )
  }
  k.cyl('rubber', 0.007, 0.009, 0.12, [-1.9, 2.81, -0.36], { seg: 8 })
}

// Michelin's airless wheel for the rover: a metal ring of loops carries the tread off the hub.
function loopWheel(k: Kit, x: number, z: number, r: number, w: number) {
  const face = z > 0 ? 1 : -1
  const half = w / 2
  k.at([x, r, z], [0, 0, 0], () => {
    k.at([0, 0, 0], [Math.PI / 2, 0, 0], () => {
      k.lathe(
        'paint',
        [
          [r * 0.925, -half],
          [r * 0.965, -half],
          [r * 0.978, -half * 0.7],
          [r * 0.978, half * 0.7],
          [r * 0.965, half],
          [r * 0.925, half],
          [r * 0.925, -half],
        ],
        [0, 0, 0],
        { color: '#3d4043', seg: 52 }
      )
      // Hub: a pale dished drum.
      k.lathe(
        'metal',
        [
          [r * 0.42, -half * 0.8],
          [r * 0.42, half * 0.8],
        ],
        [0, 0, 0],
        { color: '#9b9991', seg: 40 }
      )
      const bowl: V2[] = [
        [0.001, face * half * 0.45],
        [r * 0.2, face * half * 0.45],
        [r * 0.24, face * half * 0.6],
        [r * 0.38, face * half * 0.92],
        [r * 0.42, face * half * 0.92],
        [r * 0.42, face * half * 0.8],
      ]
      k.lathe('paint', face > 0 ? bowl.reverse() : bowl, [0, 0, 0], { color: '#a5a399', seg: 40 })
      k.cyl('metal', r * 0.42, r * 0.42, 0.01, [0, -face * half * 0.8, 0], {
        seg: 32,
        color: dark2,
      })
      k.cyl('metal', r * 0.1, r * 0.13, 0.05, [0, face * half * 0.52, 0], { seg: 24, color: dark2 })
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU
        k.cyl(
          'metal',
          0.011,
          0.011,
          0.02,
          [Math.cos(a) * r * 0.165, face * half * 0.48, Math.sin(a) * r * 0.165],
          { seg: 6 }
        )
      }
    })
    // Loops: each a hoop under the tread whose tail curls down to the hub.
    const n = 24
    for (let i = 0; i < n; i++)
      k.at([0, 0, 0], [0, 0, (i / n) * TAU], () => {
        const hoop: V2[] = []
        const c = r * 0.815
        const q = r * 0.1
        for (let j = 0; j <= 10; j++) {
          const a = -2.0 + (j / 10) * 5.6
          hoop.push([c + Math.cos(a) * q, Math.sin(a) * q])
        }
        hoop.push([r * 0.64, r * 0.02], [r * 0.53, r * 0.075], [r * 0.42, r * 0.19])
        ribbon(k, 'paint', hoop, -half * 0.94, half * 0.94, { color: '#8a8d91' })
        ribbon(k, 'paint', hoop.reverse(), -half * 0.94, half * 0.94, { color: '#8a8d91' })
      })
    // Chevron tread.
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * TAU
      for (const s of [1, -1]) {
        const at = (d: number, zz: number): V3 => [
          Math.cos(a + d) * r * 0.985,
          Math.sin(a + d) * r * 0.985,
          s * zz,
        ]
        k.tube('paint', at(0, 0.004), at(0.09, half * 0.92), 0.0072, { seg: 4, color: '#2c2e31' })
      }
    }
  })
}
const dark2 = '#2d3034'

// TENACIOUS, ispace's micro rover: 26 cm tall, 31.5 wide and 54 long, about 5 kg, on a
// carbon-fibre frame, with a camera in front and a shovel to scoop up soil (ispace). A gold
// blanketed box, black along its foot, slung low between four open wheels that stand well
// clear of it; it talks through its lander, so it carries no mast. The wheel, slotted
// right through its tread on broad flat spokes, follows ispace's photographs.
export function tenacious(k: Kit) {
  const r = 0.1
  const [ax, az] = [0.17, 0.126]
  coat(k, 0.7, () => {
    for (const x of [ax, -ax]) k.sides((s) => slottedWheel(k, x, s * az, r, 0.06))
  })
  coat(k, 0.28, () => {
    const w = 0.078
    const ring = (x: number, half: number, lo: number, hi: number): V3[] => [
      [x, lo, -half * 0.8],
      [x, lo + 0.02, -half],
      [x, hi, -half],
      [x, hi, half],
      [x, lo + 0.02, half],
      [x, lo, half * 0.8],
    ]
    // Black blanket below, gold above.
    wrapped(
      k,
      'foil',
      [
        ring(-0.18, w - 0.004, 0.09, 0.143),
        ring(-0.168, w + 0.002, 0.082, 0.145),
        ring(0.165, w + 0.002, 0.082, 0.145),
        ring(0.182, w - 0.004, 0.096, 0.143),
      ],
      0.032,
      0.005,
      { color: '#1d1d20' }
    )
    const top = (x: number, half: number, lo: number, hi: number): V3[] => [
      [x, lo, -half],
      [x, hi - 0.012, -half],
      [x, hi, -half + 0.012],
      [x, hi, half - 0.012],
      [x, hi - 0.012, half],
      [x, lo, half],
    ]
    wrapped(
      k,
      'foil',
      [
        top(-0.178, w - 0.004, 0.142, 0.238),
        top(-0.168, w, 0.142, 0.243),
        top(0.15, w, 0.142, 0.243),
        top(0.18, w - 0.004, 0.142, 0.222),
      ],
      0.028,
      0.006,
      { color: '#e8a93f' }
    )
    // The frame shows as four black rails along the box's edges, bolted through.
    k.sides((s) => {
      k.box('paint', [0.33, 0.007, 0.007], [-0.008, 0.143, s * 0.08], { color: '#141517' })
      for (const x of [-0.165, 0.147])
        k.box('paint', [0.008, 0.1, 0.006], [x, 0.193, s * 0.08], { color: '#141517' })
      for (const x of [-0.14, -0.05, 0.04, 0.13])
        k.cyl('metal', 0.0028, 0.0028, 0.004, [x, 0.143, s * 0.0845], {
          rot: [Math.PI / 2, 0, 0],
          seg: 8,
        })
      for (const x of [ax, -ax]) {
        k.box('paint', [0.05, 0.05, 0.01], [x * 0.94, r + 0.012, s * 0.081], { color: '#1a1b1e' })
        k.cyl('metal', 0.0145, 0.0145, 0.03, [x, r, s * 0.094], {
          rot: [Math.PI / 2, 0, 0],
          seg: 20,
          color: TONE.steel,
        })
      }
    })
    // Bare top plate with its hold-downs, radio patch and handles.
    k.box('metal', [0.3, 0.007, 0.14], [-0.012, 0.246, 0], { color: '#c4c7ca' })
    k.box('paint', [0.13, 0.005, 0.1], [-0.07, 0.2515, 0], { color: '#a7a9a8' })
    k.box('paint', [0.045, 0.009, 0.045], [0.055, 0.2535, 0.03], { color: TONE.white })
    k.box('metal', [0.034, 0.0015, 0.034], [0.055, 0.2585, 0.03], { color: TONE.copper })
    for (const [x, z] of [
      [-0.15, 0.056],
      [-0.15, -0.056],
      [0.122, 0.056],
      [0.122, -0.056],
    ]) {
      k.cyl('metal', 0.008, 0.01, 0.007, [x, 0.253, z], { seg: 18, color: TONE.steel })
      k.cyl('metal', 0.004, 0.004, 0.003, [x, 0.2585, z], { seg: 6, color: TONE.darkGrey })
    }
    k.path(
      'rubber',
      [
        [0.035, 0.252, 0.03],
        [0.02, 0.254, 0.01],
        [0.04, 0.253, -0.03],
        [0.08, 0.252, -0.04],
        [0.1, 0.251, -0.025],
      ],
      0.002
    )
    // The front: one camera in a black hood, a lamp either side, and the shovel's arm.
    k.box('paint', [0.018, 0.05, 0.1], [0.185, 0.186, 0], { color: '#131416', chamfer: 0.005 })
    k.box('paint', [0.03, 0.005, 0.104], [0.188, 0.212, 0], { color: '#131416' })
    lens(k, [0.199, 0.188, 0], 0.013, 0.016)
    k.sides((s) => k.box('glow', [0.003, 0.012, 0.016], [0.195, 0.188, s * 0.033]))
    for (const z of [0.022, 0.058])
      k.beam('paint', [0.18, 0.126, z], [0.226, 0.056, z], 0.012, 0.005, { color: '#1a1b1e' })
    k.cyl('metal', 0.008, 0.008, 0.056, [0.183, 0.124, 0.04], {
      rot: [Math.PI / 2, 0, 0],
      seg: 16,
      color: TONE.steel,
    })
    const scoop: V2[] = [
      [0.212, 0.062],
      [0.212, 0.036],
      [0.22, 0.022],
      [0.236, 0.016],
      [0.258, 0.018],
    ]
    ribbon(k, 'mesh', scoop, 0.008, 0.072, { color: '#c9ccd0' })
    for (const z of [0.008, 0.072])
      k.plate('metal', [...scoop, [0.222, 0.062]], 0.0025, [0, 0, z], {
        color: '#c9ccd0',
        bevel: 0,
      })
    // The payload's grey housing, between the wheels on the right.
    k.box('paint', [0.1, 0.07, 0.034], [-0.005, 0.125, 0.096], { color: '#6f7479', chamfer: 0.006 })
    k.box('metal', [0.07, 0.004, 0.003], [-0.005, 0.14, 0.1145], { color: TONE.steel })
    for (const x of [-0.045, 0.035])
      k.cyl('metal', 0.003, 0.003, 0.003, [x, 0.105, 0.114], { rot: [Math.PI / 2, 0, 0], seg: 6 })
    k.box('metal', [0.006, 0.05, 0.08], [-0.184, 0.19, 0], { color: '#a9adb2' })
    k.cyl('metal', 0.009, 0.009, 0.008, [-0.189, 0.195, 0.018], {
      rot: [0, 0, Math.PI / 2],
      seg: 16,
      color: TONE.darkGrey,
    })
  })
}

// An open drum: the tread is two hoops joined by bars, with daylight between them.
function slottedWheel(k: Kit, x: number, z: number, r: number, w: number) {
  const face = z > 0 ? 1 : -1
  const pale = '#b9bbbd'
  const circle = (q: number, n = 48) =>
    Array.from(
      { length: n },
      (_, i): V2 => [Math.cos((i / n) * TAU) * q, Math.sin((i / n) * TAU) * q]
    )
  k.at([x, r, z], [0, 0, 0], () => {
    for (const s of [1, -1])
      k.plate('paint', circle(r - 0.004), 0.013, [0, 0, s * (w / 2 - 0.0065)], {
        holes: [circle(r - 0.0085)],
        color: pale,
        bevel: 0.001,
      })
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU
      k.box(
        'paint',
        [0.011, 0.012, w],
        [Math.cos(a) * (r - 0.0055), Math.sin(a) * (r - 0.0055), 0],
        {
          rot: [0, 0, a],
          color: '#a4a7aa',
          chamfer: 0.002,
        }
      )
    }
    for (let i = 0; i < 9; i++)
      k.at([0, 0, face * w * 0.3], [0, 0, (i / 9) * TAU], () =>
        k.plate(
          'paint',
          [
            [0.012, -0.0055],
            [r - 0.007, -0.0125],
            [r - 0.007, 0.0125],
            [0.012, 0.0055],
          ],
          0.0045,
          [0, 0, 0],
          { color: pale, bevel: 0.0008 }
        )
      )
    k.cyl('metal', 0.02, 0.02, 0.016, [0, 0, face * w * 0.3], {
      rot: [Math.PI / 2, 0, 0],
      seg: 24,
      color: TONE.steel,
    })
    k.cyl('metal', 0.008, 0.008, 0.007, [0, 0, face * (w * 0.3 + 0.01)], {
      rot: [Math.PI / 2, 0, 0],
      seg: 6,
      color: TONE.darkGrey,
    })
  })
}

// IRIS, Carnegie Mellon's student-built rover: a carbon-fibre box 250 x 175 x 105 mm, two
// cameras and nothing else to carry, on four carbon-fibre wheels of twelve spokes that weigh
// thirty grams each (CMU). With 18 cm wheels it is 0.38 m long. The wheels are pressed thin
// like a bottle cap, the spokes raised in the disc and folded over at the rim to grip.
export function iris(k: Kit) {
  const r = 0.09
  const [ax, az] = [0.1, 0.1165]
  const [lo, hi] = [0.045, 0.15]
  coat(k, 0.6, () => {
    for (const x of [ax, -ax]) k.sides((s) => capWheel(k, x, s * az, r, 0.038))
  })
  coat(k, 0.28, () => {
    const ring = (x: number, d: number): V3[] => [
      [x, lo + 0.012, -0.0865 + d],
      [x, hi - 0.012, -0.0865 + d],
      [x, hi - 0.012, 0.0865 - d],
      [x, lo + 0.012, 0.0865 - d],
    ]
    wrapped(
      k,
      'foil',
      [ring(-0.125, 0.004), ring(-0.121, 0), ring(0.121, 0), ring(0.125, 0.004)],
      0.027,
      0.0045,
      {
        color: '#e6b04a',
      }
    )
    // The carbon box shows above and below its blanket: a floor tray and a lid.
    k.box('paint', [0.25, 0.014, 0.175], [0, lo + 0.007, 0], { color: '#1b1c1f', chamfer: 0.002 })
    k.box('paint', [0.25, 0.013, 0.175], [0, hi - 0.0065, 0], { color: '#1b1c1f', chamfer: 0.002 })
    k.box('paint', [0.226, 0.002, 0.15], [0, hi + 0.001, 0], { color: '#26282b' })
    for (let i = 0; i < 6; i++)
      k.sides((s) =>
        k.cyl('metal', 0.0024, 0.0024, 0.002, [-0.1 + i * 0.04, hi + 0.0008, s * 0.081], { seg: 8 })
      )
    k.sides((s) => {
      for (const x of [ax, -ax]) {
        k.cyl('metal', 0.021, 0.021, 0.004, [x, r, s * 0.0885], {
          rot: [Math.PI / 2, 0, 0],
          seg: 24,
          color: '#b4b8bd',
        })
        k.cyl('metal', 0.0125, 0.0125, 0.02, [x, r, s * 0.097], {
          rot: [Math.PI / 2, 0, 0],
          seg: 18,
          color: TONE.steel,
        })
      }
      for (const x of [-0.03, 0.03])
        k.box('foil', [0.007, 0.078, 0.0015], [x, 0.0975, s * 0.0875], { color: TONE.amber })
      // The two posts Peregrine held it by.
      k.cyl('metal', 0.0085, 0.0085, 0.003, [-0.085, hi + 0.003, s * 0.048], { seg: 18 })
      k.cyl('metal', 0.005, 0.005, 0.022, [-0.085, hi + 0.014, s * 0.048], { seg: 14 })
      // A camera at each side of the nose.
      k.box('paint', [0.006, 0.03, 0.032], [0.127, 0.112, s * 0.034], { color: '#17181a' })
      lens(k, [0.136, 0.112, s * 0.034], 0.0095, 0.013)
    })
    // Lid fittings: antenna, connector, a pair of access plates.
    k.box('metal', [0.05, 0.003, 0.04], [0.035, hi + 0.0025, 0.035], { color: '#9ea2a7' })
    k.box('metal', [0.04, 0.003, 0.05], [0.03, hi + 0.0025, -0.035], { color: '#9ea2a7' })
    k.box('paint', [0.03, 0.007, 0.03], [-0.03, hi + 0.0045, 0], { color: TONE.white })
    k.box('metal', [0.022, 0.0015, 0.022], [-0.03, hi + 0.0085, 0], { color: TONE.copper })
    k.cyl('metal', 0.0065, 0.0075, 0.009, [0.09, hi + 0.0055, 0.045], { seg: 16 })
    k.cyl('paint', 0.0022, 0.0022, 0.045, [0.09, hi + 0.031, 0.045], { seg: 8, color: TONE.black })
    k.path(
      'rubber',
      [
        [-0.045, hi + 0.003, 0],
        [-0.06, hi + 0.004, 0.012],
        [-0.055, hi + 0.004, 0.045],
        [-0.01, hi + 0.004, 0.05],
        [0.012, hi + 0.003, 0.04],
      ],
      0.0018
    )
    k.box('metal', [0.004, 0.03, 0.06], [-0.1265, 0.1, 0], { color: '#b4b8bd' })
    for (const z of [-0.015, 0.015])
      k.cyl('metal', 0.006, 0.006, 0.005, [-0.13, 0.1, z], {
        rot: [0, 0, Math.PI / 2],
        seg: 14,
        color: TONE.darkGrey,
      })
  })
}

function capWheel(k: Kit, x: number, z: number, r: number, w: number) {
  const face = z > 0 ? 1 : -1
  const carbon = '#34373c'
  const rim = r * 0.87
  k.at([x, r, z], [Math.PI / 2, 0, 0], () => {
    const half = w / 2
    // The cap: a dished disc and its rim wall, one skin seen from both sides.
    const cap: V2[] = [
      [0.001, face * half * 0.35],
      [r * 0.2, face * half * 0.35],
      [r * 0.55, face * half * 0.7],
      [rim, face * half],
      [rim, -face * half],
    ]
    k.lathe('paint', cap, [0, 0, 0], { color: carbon, seg: 40 })
    k.lathe('paint', [...cap].reverse(), [0, 0, 0], { color: carbon, seg: 40 })
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU
      const at = (q: number, y: number): V3 => [Math.cos(a) * q, face * y, Math.sin(a) * q]
      k.beam('paint', at(r * 0.17, half * 0.42), at(r * 0.55, half * 0.76), 0.008, 0.005, {
        color: '#565a60',
      })
      k.beam('paint', at(r * 0.55, half * 0.76), at(rim, half * 1.02), 0.0095, 0.005, {
        color: '#565a60',
      })
      // Where the spoke folds over the rim it becomes a grouser.
      k.box('paint', [r * 0.125, w, 0.007], [Math.cos(a) * r * 0.935, 0, Math.sin(a) * r * 0.935], {
        rot: [0, -a, 0],
        color: '#303236',
      })
      // Lightening cut between the spokes.
      const b = a + Math.PI / 12
      k.cyl(
        'rubber',
        r * 0.075,
        r * 0.075,
        0.002,
        [Math.cos(b) * r * 0.62, face * half * 0.79, Math.sin(b) * r * 0.62],
        { seg: 12, color: '#050506', dust: 0 }
      )
    }
    k.cyl('metal', r * 0.17, r * 0.19, 0.008, [0, face * half * 0.5, 0], { seg: 24 })
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU
      k.cyl(
        'metal',
        0.0024,
        0.0024,
        0.004,
        [Math.cos(a) * r * 0.1, face * (half * 0.5 + 0.005), Math.sin(a) * r * 0.1],
        { seg: 6, color: TONE.darkGrey }
      )
    }
  })
}

// MOONFALL, JPL's hopping drone. NASA gives 2.0 m across and 1.2 m tall, three legs, six
// engines and about 250 kg with fuel. The build follows JPL's full-size mock-up: aluminium tube
// joined by clamps, a triangular ring at the top, a leg from each of its corners, a node half
// way down each side tied to both neighbouring feet, a round tank hung in the middle with
// three small ones below, and black dished feet. The blanket under the tank and the thin
// antenna are from NASA's artwork; that antenna is not counted in the 1.2 m.
export function moonfall(k: Kit) {
  const top = 1.13
  const foot = 0.87 // plus a 13 cm pad: 2.0 m across the circle through the feet
  const T = (i: number): V3 => {
    const a = Math.PI / 3 + (i * TAU) / 3
    return [Math.cos(a) * 0.5, top, Math.sin(a) * 0.5]
  }
  const F = (i: number): V3 => {
    const a = Math.PI / 3 + (i * TAU) / 3
    return [Math.cos(a) * foot, 0.09, Math.sin(a) * foot]
  }
  const N = (i: number): V3 => {
    const a = (i * TAU) / 3
    return [Math.cos(a) * 0.53, 0.42, Math.sin(a) * 0.53]
  }
  const alu = '#b9bcc0'
  const clamp = (a: V3, b: V3, t: number, r: number) =>
    k.tube('paint', mix3(a, b, t), mix3(a, b, t + 0.09), r + 0.007, { color: '#1c1d20', seg: 16 })
  const tube = (a: V3, b: V3, r: number) => {
    k.tube('metal', a, b, r, { color: alu, seg: 16 })
    clamp(a, b, 0.03, r)
    clamp(a, b, 0.88, r)
  }
  for (let i = 0; i < 3; i++) {
    const [t, u, f] = [T(i), T((i + 1) % 3), F(i)]
    const out = Math.PI / 3 + (i * TAU) / 3
    tube(t, u, 0.026)
    // Each leg is a pair of tubes from the ring's corner to the foot.
    const side: V3 = [-Math.sin(out) * 0.034, 0, Math.cos(out) * 0.034]
    for (const s of [1, -1]) {
      const p = (v: V3, q: number): V3 => [v[0] + side[0] * s * q, v[1], v[2] + side[2] * s * q]
      k.tube('metal', p(t, 0.7), p(f, 1), 0.021, { color: alu, seg: 14 })
      clamp(p(t, 0.7), p(f, 1), 0.02, 0.021)
      clamp(p(t, 0.7), p(f, 1), 0.86, 0.021)
      k.tube('paint', mix3(p(t, 0.7), p(f, 1), 0.52), mix3(p(t, 0.7), p(f, 1), 0.56), 0.03, {
        color: '#1c1d20',
        seg: 14,
      })
    }
    k.sphere('paint', 0.048, t, { color: '#1c1d20', seg: 16 })
    // Foot: a black dish on a ball joint.
    k.at([f[0], 0, f[2]], [0, 0, 0], () => {
      k.lathe(
        'paint',
        [
          [0.001, 0.0],
          [0.07, 0.0],
          [0.13, 0.034],
          [0.13, 0.042],
          [0.122, 0.042],
          [0.066, 0.014],
          [0.001, 0.014],
        ],
        [0, 0, 0],
        { color: '#222327', seg: 40 }
      )
      for (let q = 0; q < 8; q++) {
        const a = (q / 8) * TAU
        k.beam(
          'paint',
          [Math.cos(a) * 0.03, 0.024, Math.sin(a) * 0.03],
          [Math.cos(a) * 0.118, 0.038, Math.sin(a) * 0.118],
          0.006,
          0.014,
          { color: '#2c2d31' }
        )
      }
      k.cyl('paint', 0.034, 0.046, 0.07, [0, 0.045, 0], { color: '#1c1d20', seg: 20 })
      k.sphere('metal', 0.034, [0, 0.09, 0], { color: TONE.steel, seg: 16 })
    })

    // The side node, tied up to both corners of the ring and down to both feet.
    const n = N(i)
    const [ta, tb] = [T((i + 2) % 3), T(i)]
    const [fa, fb] = [F((i + 2) % 3), F(i)]
    tube(ta, n, 0.024)
    tube(tb, n, 0.024)
    tube(n, fa, 0.024)
    tube(n, fb, 0.024)
    k.sphere('metal', 0.05, n, { color: '#6d7075', seg: 18 })
    const a = (i * TAU) / 3
    k.at([0, 0, 0], [0, -a, 0], () => {
      // Struts in from the node to carry the tank, and one along the floor to the hub.
      for (const s of [1, -1])
        k.tube('metal', [0.52, 0.43, 0], [0.3, 0.69, s * 0.16], 0.014, { color: alu, seg: 10 })
      k.tube('metal', [0.52, 0.41, 0], [0.12, 0.35, 0], 0.016, { color: alu, seg: 10 })
      // Two engines to a node, each on its valve, canted a little out.
      for (const s of [1, -1])
        k.at([0.5, 0.36, s * 0.13], [s * 0.12, 0, 0.06], () => {
          k.beam('metal', [0.01, 0.07, -s * 0.11], [0, 0.03, 0], 0.026, 0.018, { color: '#6d7075' })
          k.box('metal', [0.05, 0.05, 0.05], [0, 0.02, 0], { color: '#8b8f94' })
          k.cyl('metal', 0.016, 0.016, 0.05, [0.035, 0.03, 0], {
            rot: [0, 0, Math.PI / 2],
            seg: 14,
            color: TONE.steel,
          })
          k.lathe(
            'mesh',
            [
              [0.036, -0.115],
              [0.028, -0.075],
              [0.013, -0.035],
              [0.018, -0.015],
              [0.018, 0.0],
            ],
            [0, 0, 0],
            { color: '#8c7f73', seg: 24 }
          )
        })
      // The small tank between this node and the next, lying along the frame.
      k.at([0, 0, 0], [0, -Math.PI / 3, 0], () => {
        k.cyl('paint', 0.088, 0.088, 0.2, [0.42, 0.55, 0], { rot: [Math.PI / 2, 0, 0], seg: 28 })
        for (const s of [1, -1]) {
          k.sphere('paint', 0.088, [0.42, 0.55, s * 0.1], { scale: [1, 1, 0.8], seg: 24 })
          k.torus('metal', 0.09, 0.005, [0.42, 0.55, s * 0.07], { seg: 28, color: TONE.steel })
          k.cyl('metal', 0.014, 0.014, 0.05, [0.42, 0.55, s * 0.19], {
            rot: [Math.PI / 2, 0, 0],
            seg: 12,
            color: TONE.darkGrey,
          })
          k.beam('metal', [0.42, 0.56, s * 0.12], [0.3, 0.68, s * 0.1], 0.02, 0.01)
          k.beam('metal', [0.46, 0.5, s * 0.05], [0.675, 0.62, s * 0.026], 0.02, 0.01)
        }
        k.path(
          'metal',
          [
            [0.42, 0.55, 0.21],
            [0.42, 0.46, 0.27],
            [0.44, 0.41, 0.34],
            [0.38, 0.4, 0.42],
          ],
          0.006,
          { color: TONE.steel }
        )
      })
    })
  }

  // The main tank, hung by its waist band.
  const ty = 0.83
  const tr = 0.34
  k.sphere('paint', tr, [0, ty, 0], { seg: 48 })
  k.lathe(
    'paint',
    [
      [tr - 0.01, -0.055],
      [tr + 0.022, -0.055],
      [tr + 0.03, -0.045],
      [tr + 0.03, 0.045],
      [tr + 0.022, 0.055],
      [tr - 0.01, 0.055],
    ],
    [0, ty - 0.02, 0],
    { seg: 56, color: '#c9cac8' }
  )
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU
    k.at([0, 0, 0], [0, -a, 0], () => {
      k.box('metal', [0.05, 0.09, 0.05], [tr + 0.04, ty - 0.02, 0], { color: '#1c1d20' })
      if (i % 2) k.tube('metal', [tr + 0.05, ty, 0], [0.48, top - 0.02, 0], 0.012, { seg: 8 })
    })
  }
  k.cyl('metal', 0.04, 0.05, 0.03, [0, ty + tr + 0.008, 0], { seg: 24, color: TONE.steel })
  k.cyl('metal', 0.014, 0.014, 0.012, [0, 1.194, 0], { seg: 12, color: TONE.darkGrey })
  // The blanket that closes the floor above the engines.
  k.lathe(
    'foil',
    [
      [0.001, 0.33],
      [0.2, 0.34],
      [0.42, 0.41],
      [0.44, 0.44],
      [0.4, 0.45],
      [0.24, 0.42],
      [0.001, 0.41],
    ],
    [0, 0, 0],
    { seg: 24, color: '#c98a35' }
  )

  // Avionics on the front node: a box with its radiator, a plate of instruments.
  k.box('paint', [0.17, 0.22, 0.26], [0.63, 0.45, 0], { color: '#2b2d31', chamfer: 0.012 })
  k.box('paint', [0.012, 0.18, 0.22], [0.721, 0.45, 0], { color: '#b4b6b5' })
  for (const y of [0.39, 0.43, 0.47, 0.51])
    k.box('metal', [0.01, 0.01, 0.2], [0.729, y, 0], { color: TONE.steel })
  k.box('paint', [0.1, 0.06, 0.14], [0.6, 0.59, 0], { color: '#8a8d8f' })
  lens(k, [0.67, 0.6, 0.03], 0.022, 0.04)
  // Cameras and star trackers, in pairs on the ring and one leg.
  for (const [p, turn] of [
    [T(0), 0.2],
    [T(2), -0.2],
  ] as [V3, number][])
    k.at([p[0], p[1] - 0.09, p[2]], [0, turn, 0], () => {
      k.box('metal', [0.05, 0.05, 0.09], [0.04, 0, 0], { color: '#3a3d42' })
      k.sides((s) => {
        k.cyl('paint', 0.034, 0.028, 0.05, [0.075, 0, s * 0.036], {
          rot: [0, 0, -Math.PI / 2],
          seg: 20,
          color: '#1c1d20',
        })
        k.cyl('gloss', 0.024, 0.024, 0.006, [0.1, 0, s * 0.036], {
          rot: [0, 0, Math.PI / 2],
          seg: 18,
        })
      })
    })
  // The antenna spike beside the rear leg.
  const leg = mix3(T(1), F(1), 0.3)
  k.tube('metal', [leg[0] - 0.05, 0.62, leg[2]], [leg[0] - 0.05, 1.62, leg[2]], 0.009, {
    r2: 0.002,
    seg: 8,
    color: '#55585d',
  })
  for (const y of [0.72, 0.9])
    k.beam('metal', [leg[0] + 0.02, y, leg[2]], [leg[0] - 0.05, y, leg[2]], 0.02, 0.012, {
      color: '#1c1d20',
    })
}

// THE LUNAR CRUISER, JAXA and Toyota's pressurised rover: 6.0 m long, 5.2 wide and 3.8 tall
// (JAXA). Shape from JAXA's and Toyota's latest renders: six metal wheels under dark brackets, a
// hull of flat panels, white at the cab and grey behind, a two-row windscreen tinted gold,
// round lamps across the brow, a dish and stub antennas on the roof, a dark solar strip low
// along each side, and at the back the hatch, a platform with steps, and stowed cases.
// Parked, it also raises a pair of roll-out arrays from those strips, each far taller than the
// rover is long. They are left out here: the strips are shown closed, as when it drives.
export function lunarCruiser(k: Kit) {
  const r = 0.66
  const tw = 0.6
  const wz = 2.597 - tw / 2
  const wheelX = [1.62, 0.06, -1.42]
  const white = '#c4c5c3'
  const grey = '#878b90'
  const steel = '#5b5f65'
  const dark = '#25282c'

  for (const x of wheelX)
    k.sides((s) => {
      cruiserWheel(k, x, s * wz, r, tw)
      // Bracket down from the chassis, swing arm, hub motor.
      const z = s * (wz - tw / 2 - 0.12)
      k.plate(
        'paint',
        [
          [-0.52, 1.46],
          [0.52, 1.46],
          [0.3, 1.0],
          [0.16, 0.62],
          [-0.16, 0.62],
          [-0.3, 1.0],
        ],
        0.16,
        [x, 0, z],
        {
          color: steel,
          bevel: 0.03,
          holes: [
            [
              [-0.2, 1.3],
              [0.2, 1.3],
              [0.1, 1.04],
              [-0.1, 1.04],
            ],
          ],
        }
      )
      k.cyl('metal', 0.17, 0.17, 0.26, [x, r, z + s * 0.05], {
        rot: [Math.PI / 2, 0, 0],
        seg: 30,
        color: dark,
      })
      k.tube('metal', [x, r + 0.02, z - s * 0.12], [x - 0.25, 1.35, s * 1.35], 0.07, {
        seg: 16,
        color: steel,
      })
      k.tube('metal', [x + 0.12, r - 0.1, z - s * 0.1], [x + 0.2, 1.1, s * 0.95], 0.05, {
        seg: 14,
        color: steel,
      })
      // Mudguard over the inner shoulder of the wheel.
      sweep(
        k,
        'paint',
        [
          [r + 0.07, s * -0.32],
          [r + 0.1, s * -0.32],
          [r + 0.1, s * 0.16],
          [r + 0.07, s * 0.16],
        ],
        0.55,
        Math.PI - 0.55,
        [x, r, s * wz],
        { seg: 18, color: dark }
      )
    })

  // Chassis: a deep dark box, with side beams that carry the solar strips.
  k.box('paint', [4.7, 0.5, 2.5], [-0.05, 1.3, 0], { color: dark, chamfer: 0.08 })
  k.box('paint', [4.4, 0.16, 3.7], [-0.15, 1.53, 0], { color: steel, chamfer: 0.04 })
  for (const x of [-1.9, -0.7, 0.8])
    k.cyl('metal', 0.18, 0.18, 0.7, [x, 1.06, 0], {
      rot: [Math.PI / 2, 0, 0],
      seg: 26,
      color: '#7d8187',
    })
  k.sides((s) => {
    // The strip: cells behind a frame, its face tipped up a little, a pivot at each end.
    const len = 3.95
    k.at([-0.32, 1.69, s * 2.2], [0, s > 0 ? 0 : Math.PI, 0], () => {
      k.box('paint', [len, 0.46, 0.34], [0, 0, 0], { color: '#9da0a2', chamfer: 0.05 })
      k.at([0, 0, 0.176], [0, 0, 0], () => {
        k.box('paint', [len - 0.16, 0.36, 0.03], [0, 0, 0], { color: '#141416' })
        const g = new THREE.PlaneGeometry(len - 0.22, 0.31)
        const uv = g.attributes.uv
        for (let i = 0; i < uv.count; i++)
          uv.setXY(i, (uv.getX(i) * (len - 0.22)) / 1.4, uv.getY(i) * 0.31)
        k.at([0, 0, 0.0165], [0, 0, 0], () => k.add('cells', g, HERE, { color: '#1a0f12' }))
        for (let i = 1; i < 8; i++)
          k.box('paint', [0.022, 0.33, 0.012], [-len / 2 + (i * len) / 8, 0, 0.018], {
            color: '#6e2a1c',
          })
        for (const y of [-0.155, 0, 0.155])
          k.box('paint', [len - 0.2, 0.012, 0.01], [0, y, 0.018], { color: '#6e2a1c' })
      })
      k.box('paint', [len - 0.1, 0.012, 0.3], [0, 0.236, 0], { color: steel })
      for (let i = 0; i < 9; i++)
        k.cyl('metal', 0.014, 0.014, 0.01, [-1.8 + i * 0.45, 0.2, 0.172], {
          rot: [Math.PI / 2, 0, 0],
          seg: 8,
        })
    })
    // The hinge ahead of the strip, where the array swings out.
    k.box('paint', [0.4, 0.3, 0.34], [1.92, 1.7, s * 2.12], { color: white, chamfer: 0.06 })
    k.cyl('paint', 0.13, 0.13, 0.44, [1.86, 1.7, s * 2.3], { seg: 30, color: '#a9acae' })
    k.cyl('metal', 0.14, 0.14, 0.05, [1.86, 1.94, s * 2.3], { seg: 30, color: steel })
    k.cyl('metal', 0.14, 0.14, 0.05, [1.86, 1.46, s * 2.3], { seg: 30, color: steel })
    k.beam('paint', [2.0, 1.62, s * 2.0], [2.45, 1.42, s * 1.35], 0.2, 0.14, { color: steel })
    // A work lamp between the first two wheels.
    k.cyl('paint', 0.12, 0.1, 0.16, [0.84, 1.24, s * 2.26], {
      rot: [(s * Math.PI) / 2, 0, 0],
      seg: 28,
      color: white,
    })
    k.cyl('glow', 0.095, 0.095, 0.012, [0.84, 1.24, s * 2.345], {
      rot: [Math.PI / 2, 0, 0],
      seg: 28,
    })
    k.beam('metal', [0.84, 1.36, s * 2.2], [0.84, 1.48, s * 2.1], 0.08, 0.05, { color: dark })
  })

  // Hull. Outlines are [half width, height] from the sill to the crown.
  const ring = (x: number, half: V2[]): V3[] => mirrored(half).map(([z, y]): V3 => [x, y, z])
  const rear: V2[] = [
    [1.55, 1.6],
    [2.0, 1.98],
    [2.02, 2.62],
    [1.72, 3.02],
    [1.1, 3.27],
    [0.4, 3.34],
  ]
  const mid: V2[] = [
    [1.5, 1.6],
    [1.94, 1.98],
    [1.94, 2.56],
    [1.55, 2.98],
    [1.0, 3.2],
    [0.4, 3.26],
  ]
  const neck: V2[] = [
    [1.46, 1.6],
    [1.9, 1.98],
    [1.86, 2.5],
    [1.46, 2.94],
    [0.95, 3.18],
    [0.4, 3.24],
  ]
  loft(k, 'paint', [ring(-2.3, rear), ring(-0.62, rear)], { color: '#9a9ea2' })
  loft(k, 'paint', [ring(-0.7, mid), ring(0.72, mid), ring(1.12, neck)], { color: grey })
  // Panel seams: along the flanks, round the joints, and a ladder of cleats over the roof.
  const seam = (x: number, half: V2[], lift: number, w: number, color: string) =>
    k.sides((s) => {
      for (let i = 0; i + 1 < half.length; i++)
        k.beam(
          'paint',
          [x, half[i][1] + lift * 0.4, s * (half[i][0] + lift)],
          [x, half[i + 1][1] + lift, s * (half[i + 1][0] + lift * 0.5)],
          w,
          0.02,
          { color }
        )
    })
  seam(-0.61, rear, 0.004, 0.05, '#64686d')
  seam(-1.5, rear, 0.0, 0.014, '#54585d')
  seam(0.2, mid, 0.0, 0.014, '#54585d')
  seam(1.12, neck, 0.004, 0.04, '#9b9fa3')
  for (let i = -5; i <= 5; i++) {
    const z = i * 0.27
    const at =
      Math.abs(z) < 0.4
        ? 3.345
        : Math.abs(z) < 1.1
        ? 3.345 - (Math.abs(z) - 0.4) * 0.1
        : 3.24 - (Math.abs(z) - 1.1) * 0.4
    k.box('paint', [0.16, 0.022, 0.05], [-0.66, at + 0.008, z], { color: '#c2c5c7' })
  }
  k.sides((s) => {
    for (const [x0, x1, half] of [
      [-2.28, -0.64, rear],
      [-0.58, 1.1, mid],
    ] as [number, number, V2[]][])
      for (const q of [1, 2]) {
        const [z, y] = half[q]
        k.beam(
          'paint',
          [x0, y, s * (z - 0.004)],
          [x1, y - (x1 > 0 ? 0.03 : 0), s * (z - (x1 > 0 ? 0.03 : 0.004))],
          0.02,
          0.012,
          {
            color: '#54585d',
          }
        )
        for (let i = 0; i < 5; i++)
          k.cyl('metal', 0.013, 0.013, 0.01, [lerp(x0, x1, (i + 0.5) / 5), 2.06, s * half[1][0]], {
            rot: [Math.PI / 2, 0, 0],
            seg: 8,
          })
      }
    // A hatch cover and a grab bar on the flank.
    k.box('paint', [0.62, 0.42, 0.02], [-1.94, 2.3, s * 2.014], { color: '#8c9094' })
    k.box('paint', [0.5, 0.3, 0.02], [-0.15, 2.28, s * 1.946], { color: '#7a7e83' })
    rail(
      k,
      'metal',
      [
        [0.86, 2.14, s * 1.9],
        [0.86, 2.14, s * 2.0],
        [0.86, 2.44, s * 1.99],
        [0.86, 2.44, s * 1.88],
      ],
      0.016,
      0.03
    )
  })

  // Cab. Flat white panels round a two-row windscreen.
  const n0 = neck
  const P = (x: number, y: number, z: number, s: number): V3 => [x, y, s * z]
  const A = (i: number, s: number): V3 => [1.12, n0[i][1], s * n0[i][0]]
  const b0 = (s: number) => P(2.36, 1.62, 1.12, s)
  const b1 = (s: number) => P(2.56, 1.98, 1.24, s)
  const b2 = (s: number) => P(2.52, 2.3, 1.3, s)
  const b3 = (s: number) => P(2.28, 2.7, 1.2, s)
  const c3 = (s: number) => P(1.72, 3.06, 1.08, s)
  const cab: V3[][] = [
    [b0(1), b0(-1), b1(-1), b1(1)],
    [b1(1), b1(-1), b2(-1), b2(1)],
    [b2(1), b2(-1), b3(-1), b3(1)],
    [b3(1), b3(-1), c3(-1), c3(1)],
    [c3(1), c3(-1), A(4, -1), A(4, 1)],
    [A(4, 1), A(4, -1), A(5, -1), A(5, 1)],
    [A(0, 1), A(0, -1), b0(-1), b0(1)],
  ]
  k.sides((s) =>
    cab.push(
      [A(0, s), b0(s), b1(s)],
      [A(0, s), b1(s), A(1, s)],
      [A(1, s), b1(s), b2(s)],
      [A(1, s), b2(s), A(2, s)],
      [A(2, s), b2(s), b3(s)],
      [A(2, s), b3(s), A(3, s)],
      [A(3, s), b3(s), c3(s)],
      [A(3, s), c3(s), A(4, s)]
    )
  )
  facets(k, 'paint', cab, [1.7, 2.3, 0], { color: white })
  // Glass: each pane is the flat of the cab drawn in from its edges and stood just off it.
  const pane = (
    lo: (s: number) => V3,
    hi: (s: number) => V3,
    z0: number,
    z1: number,
    s: number,
    t0: number,
    t1: number,
    color: string,
    lift: number
  ) => {
    const at = (t: number, q: number): V3 => {
      const p = mix3(lo(1), hi(1), t)
      return [p[0] + lift, p[1] + lift * 0.4, s * p[2] * q]
    }
    facets(k, 'gloss', [[at(t0, z0), at(t0, z1), at(t1, z1), at(t1, z0)]], [1, 2.2, 0], { color })
  }
  const frame = (lo: (s: number) => V3, hi: (s: number) => V3, t0: number, t1: number) => {
    const at = (t: number, q: number): V3 => {
      const p = mix3(lo(1), hi(1), t)
      return [p[0] + 0.004, p[1], p[2] * q]
    }
    facets(
      k,
      'paint',
      [[at(t0, -0.985), at(t0, 0.985), at(t1, 0.985), at(t1, -0.985)]],
      [1, 2.2, 0],
      {
        color: '#1a1b1d',
      }
    )
  }
  frame(b2, b3, 0.03, 0.97)
  frame(b1, b2, 0.0, 0.97)
  k.sides((s) => {
    pane(b2, b3, 0.02, 0.5, s, 0.08, 0.92, '#2b1806', 0.012)
    pane(b2, b3, 0.53, 0.955, s, 0.08, 0.92, '#2f1b07', 0.012)
    pane(b1, b2, 0.02, 0.5, s, 0.1, 0.9, '#5c3a0c', 0.012)
    pane(b1, b2, 0.53, 0.955, s, 0.36, 0.9, '#684310', 0.012)
    // Sills and mullions in white between the panes.
    k.beam('paint', mix3(b2(s), b3(s), 0.02), mix3(b2(0), b3(0), 0.02), 0.05, 0.05, {
      color: white,
    })
    // Lamps on the brow: three a side, and one out on the shoulder.
    for (const [x, y, z, q] of [
      [2.12, 2.86, 0.92, 0.12],
      [1.99, 2.88, 1.24, 0.12],
      [1.78, 2.82, 1.52, 0.13],
    ]) {
      k.cyl('paint', q, q * 0.82, 0.34, [x, y, s * z], {
        rot: [0, 0, -Math.PI / 2],
        seg: 30,
        color: white,
      })
      k.cyl('metal', q * 1.04, q * 1.04, 0.04, [x + 0.165, y, s * z], {
        rot: [0, 0, Math.PI / 2],
        seg: 30,
        color: steel,
      })
      k.cyl('glow', q * 0.86, q * 0.86, 0.012, [x + 0.186, y, s * z], {
        rot: [0, 0, Math.PI / 2],
        seg: 28,
      })
    }
    k.beam('metal', [1.42, 2.7, s * 1.4], [1.76, 2.74, s * 1.52], 0.06, 0.04, { color: dark })
  })
  // The sensor bar over the brow.
  k.box('paint', [0.3, 0.2, 0.92], [1.62, 3.17, 0], { color: white, chamfer: 0.05 })
  k.box('gloss', [0.02, 0.11, 0.74], [1.775, 3.17, 0])
  for (const z of [-0.24, 0, 0.24])
    k.cyl('metal', 0.035, 0.035, 0.02, [1.785, 3.17, z], {
      rot: [0, 0, Math.PI / 2],
      seg: 18,
      color: '#3c4046',
    })

  // Front frame: a bumper with lamps set in it, two jaws, and the winch between them.
  k.box('paint', [0.34, 0.24, 2.7], [2.52, 1.5, 0], { color: white, chamfer: 0.07 })
  k.box('paint', [0.05, 0.1, 1.5], [2.7, 1.51, 0], { color: steel })
  k.box('paint', [0.44, 0.62, 1.1], [2.5, 1.12, 0], { color: steel, chamfer: 0.06 })
  k.box('paint', [0.16, 0.6, 0.34], [2.76, 1.12, 0], { color: '#8d9196', chamfer: 0.05 })
  k.sides((s) => {
    k.cyl('metal', 0.16, 0.16, 0.12, [2.69, 1.5, s * 1.08], {
      rot: [0, 0, Math.PI / 2],
      seg: 32,
      color: steel,
    })
    k.cyl('glow', 0.13, 0.13, 0.014, [2.755, 1.5, s * 1.08], { rot: [0, 0, Math.PI / 2], seg: 30 })
    k.box('metal', [0.02, 0.05, 0.27], [2.76, 1.5, s * 1.08], { color: steel })
    k.plate(
      'paint',
      [
        [2.2, 1.42],
        [2.84, 1.42],
        [3.0, 1.2],
        [2.94, 0.78],
        [2.72, 0.62],
        [2.34, 0.86],
      ],
      0.2,
      [0, 0, s * 0.86],
      { color: steel, bevel: 0.03 }
    )
    k.box('paint', [0.03, 0.34, 0.26], [2.9, 1.04, s * 0.38], { color: '#777b81' })
    k.cyl('metal', 0.04, 0.04, 0.1, [2.9, 0.86, s * 0.86], { rot: [0, 0, Math.PI / 2], seg: 16 })
    k.box('glow', [0.012, 0.03, 0.2], [2.866, 1.38, s * 0.5])
  })
  // The winch drum, wound with cable.
  k.at([2.76, 0.84, 0], [Math.PI / 2, 0, 0], () => {
    const wound: V2[] = []
    for (let i = 0; i < 20; i++)
      wound.push([0.105, -0.7 + i * 0.07], [0.122, -0.68 + i * 0.07], [0.122, -0.65 + i * 0.07])
    k.lathe('metal', [...wound, [0.105, 0.71]], [0, 0, 0], { seg: 20, color: '#8a8e93' })
  })

  // Roof: dish on its mount, stubs and rods, all kept inside the 3.8 m.
  k.cyl('paint', 0.2, 0.24, 0.08, [1.02, 3.27, 0], { seg: 32, color: '#a9acae' })
  k.box('paint', [0.16, 0.2, 0.3], [0.98, 3.4, 0], { color: steel, chamfer: 0.03 })
  k.at([1.06, 3.41, 0], [0, 0.25, 0], () =>
    k.at([0, 0, 0], [0, 0, -1.12], () => {
      k.cyl('metal', 0.06, 0.08, 0.1, [0, 0.03, 0], { seg: 20, color: dark })
      k.dish('paint', 0.34, 0.1, [0, 0.07, 0], { color: white, back: '#a9acae' })
    })
  )
  for (const [x, z, q, h] of [
    [-1.95, 0.95, 0.12, 0.58],
    [-1.2, 1.1, 0.055, 0.54],
    [-1.95, -1.05, 0.06, 0.54],
    [-0.3, -1.05, 0.05, 0.48],
    [1.2, 1.12, 0.045, 0.7],
    [1.2, -1.12, 0.03, 0.7],
  ]) {
    const y = 3.04 // a little inside the skin
    k.cyl('paint', q, q, h, [x, y + h / 2, z], { seg: 24, color: '#b7b9ba' })
    k.cyl('metal', q * 1.35, q * 1.5, 0.05, [x, y + (x < -0.5 ? 0.24 : 0.13), z], {
      seg: 24,
      color: steel,
    })
    k.cyl('metal', q * 1.06, q * 1.06, 0.02, [x, y + h - 0.03, z], { seg: 24, color: steel })
  }
  k.box('paint', [0.5, 0.05, 0.9], [0.2, 3.27, 0], { color: '#777b80' })
  k.box('paint', [0.7, 0.04, 0.7], [-1.5, 3.355, 0], { color: '#8c9094' })
  for (const x of [-1.75, -1.5, -1.25])
    k.box('paint', [0.02, 0.05, 0.62], [x, 3.36, 0], { color: '#5b5f65' })

  // The back: a dark arch round the hatch, cases one side, tanks the other.
  const arch: V2[] = [
    [1.42, 1.62],
    [1.62, 2.0],
    [1.6, 2.6],
    [1.32, 2.98],
    [0.8, 3.18],
  ]
  wall(k, 'paint', mirrored(arch), 0.08, -2.33, { color: '#3c4046' })
  const door = (w: number, h: number, c: number): V2[] =>
    mirrored([
      [w - c, -h],
      [w, -h + c],
      [w, h - c],
      [w - c, h],
    ])
  k.at([-2.39, 2.32, 0], [0, -Math.PI / 2, 0], () => {
    k.plate('paint', door(0.68, 0.78, 0.2), 0.1, [0, 0, 0], { color: '#5b5f65', bevel: 0.03 })
    k.plate('metal', door(0.56, 0.66, 0.16), 0.05, [0, 0, 0.06], { color: '#25282c' })
    k.plate('metal', door(0.47, 0.57, 0.12), 0.05, [0, 0, 0.09], { color: '#a7abb0' })
    k.torus('metal', 0.13, 0.016, [0, 0, 0.14], { seg: 32, color: '#a4683a' })
    k.cyl('metal', 0.05, 0.06, 0.06, [0, 0, 0.13], { rot: [Math.PI / 2, 0, 0], color: dark })
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU
      k.tube('metal', [0, 0, 0.14], [Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0.14], 0.01, {
        seg: 6,
      })
    }
    for (const [x, y] of [
      [-0.3, 0.36],
      [0.3, 0.36],
      [-0.3, -0.36],
      [0.3, -0.36],
    ])
      k.beam('metal', [x * 0.6, y * 0.6, 0.118], [x, y, 0.118], 0.02, 0.01, { color: '#7d8187' })
    for (const y of [-0.5, -0.17, 0.17, 0.5])
      for (const s of [1, -1])
        k.box('metal', [0.07, 0.05, 0.03], [s * 0.625, y, 0.06], { color: '#8b8f94' })
    rail(
      k,
      'paint',
      [
        [0.74, -0.5, 0.0],
        [0.74, -0.5, 0.08],
        [0.74, 0.4, 0.08],
        [0.74, 0.4, 0.0],
      ],
      0.016,
      0.03,
      { color: GRAB }
    )
  })
  k.box('glow', [0.02, 0.09, 1.2], [-2.385, 3.17, 0])
  k.sides((s) =>
    k.box('glow', [0.02, 0.09, 0.2], [-2.385, 3.05, s * 0.95], { rot: [s * 0.42, 0, 0] })
  )
  for (let i = 0; i < 3; i++) {
    k.box('paint', [0.42, 0.34, 0.6], [-2.56, 1.82 + i * 0.36, 1.12], {
      color: '#5b5f65',
      chamfer: 0.035,
    })
    k.box('metal', [0.02, 0.25, 0.48], [-2.775, 1.82 + i * 0.36, 1.12], { color: '#74787e' })
    k.beam('metal', [-2.788, 1.72 + i * 0.36, 0.92], [-2.788, 1.92 + i * 0.36, 1.32], 0.02, 0.01)
  }
  k.box('paint', [0.36, 0.72, 0.42], [-2.54, 2.06, -1.28], { color: '#a9acae', chamfer: 0.05 })
  for (const z of [-0.92, -1.04])
    k.cyl('metal', 0.055, 0.055, 0.78, [-2.5, 2.06, z], { seg: 20, color: '#a7abb0' })
  for (const q of [0, 1])
    k.cyl('metal', 0.13, 0.13, 0.14, [-2.43, 2.72 - q * 0.22, 1.2 - q * 0.12], {
      rot: [0, 0, Math.PI / 2],
      seg: 26,
      color: '#8b8f94',
    })

  // Platform and steps, with their rails.
  k.box('metal', [0.62, 0.04, 1.7], [-2.68, 1.48, -0.05], { color: '#6b6f75' })
  for (let i = 0; i < 7; i++)
    k.box('metal', [0.58, 0.012, 0.02], [-2.68, 1.505, -0.75 + i * 0.235], { color: '#a7abb0' })
  k.box('paint', [0.3, 0.26, 1.7], [-2.5, 1.22, 0], { color: steel, chamfer: 0.05 })
  for (const z of [-0.6, -0.2, 0.2, 0.6])
    k.cyl('metal', 0.12, 0.12, 0.1, [-2.68, 1.22, z], {
      rot: [0, 0, Math.PI / 2],
      seg: 26,
      color: '#a7abb0',
    })
  const [s0, s1] = [-0.78, -0.12]
  for (let i = 0; i < 4; i++)
    k.box('metal', [0.17, 0.03, s1 - s0], [-2.855, 1.2 - i * 0.3, (s0 + s1) / 2], {
      color: '#a7abb0',
    })
  for (const z of [s0, s1]) {
    k.beam('metal', [-2.93, 1.47, z], [-2.93, 0.2, z], 0.04, 0.03, { color: '#8b8f94' })
    k.beam('metal', [-2.78, 1.47, z], [-2.78, 0.26, z], 0.03, 0.02, { color: '#8b8f94' })
  }
  for (const z of [-0.88, 0.78])
    rail(
      k,
      'metal',
      [
        [-2.96, 1.5, z],
        [-2.96, 2.3, z],
        [-2.46, 2.3, z],
      ],
      0.02,
      0.08,
      { color: TONE.steel }
    )
  k.sides((s) => {
    k.cyl('metal', 0.12, 0.12, 0.08, [-2.44, 1.66, s * 1.55], {
      rot: [0, 0, Math.PI / 2],
      seg: 28,
      color: steel,
    })
    k.cyl('glow', 0.095, 0.095, 0.012, [-2.486, 1.66, s * 1.55], {
      rot: [0, 0, Math.PI / 2],
      seg: 26,
    })
  })
}

// Bridgestone's all-metal wheel as the renders have it: a ribbed drum round a deep dish.
function cruiserWheel(k: Kit, x: number, z: number, r: number, w: number) {
  const face = z > 0 ? 1 : -1
  const half = w / 2
  k.at([x, r, z], [Math.PI / 2, 0, 0], () => {
    const tyre: V2[] = [
      [r * 0.74, -half],
      [r * 0.88, -half],
      [r * 0.945, -half * 0.88],
      [r * 0.97, -half * 0.6],
      [r * 0.97, half * 0.6],
      [r * 0.945, half * 0.88],
      [r * 0.88, half],
      [r * 0.74, half],
    ]
    k.lathe('paint', tyre, [0, 0, 0], { color: '#35383d', seg: 56 })
    // Forty cleats, each one strip bent down over both shoulders.
    const across: V2[] = [
      [0.885, -0.98],
      [0.975, -0.68],
      [0.975, 0.68],
      [0.885, 0.98],
    ]
    for (let i = 0; i < 40; i++)
      k.at([0, 0, 0], [0, (i / 40) * TAU, 0], () => {
        const at = (q: number, up: number, t: number): V3 => [
          r * (across[q][0] + up),
          half * across[q][1],
          t * 0.016,
        ]
        for (let q = 0; q < 3; q++) {
          const polys = [
            [at(q, 0.025, -1), at(q, 0.025, 1), at(q + 1, 0.025, 1), at(q + 1, 0.025, -1)],
          ]
          for (const t of [1, -1])
            polys.push([at(q, -0.02, t), at(q, 0.025, t), at(q + 1, 0.025, t), at(q + 1, -0.02, t)])
          facets(k, 'metal', polys, mix3(at(q, -0.03, 0), at(q + 1, -0.03, 0), 0.5), {
            color: '#7d8187',
          })
        }
      })
    // The dish: bright lip, a dark well with a ring of slots, the hub at its foot.
    const dish: V2[] = [
      [r * 0.74, face * half * 0.98],
      [r * 0.7, face * half * 0.96],
      [r * 0.66, face * half * 0.7],
      [r * 0.46, face * half * 0.2],
      [r * 0.26, face * half * 0.12],
      [0.001, face * half * 0.12],
    ]
    k.lathe('paint', face > 0 ? dish : [...dish].reverse(), [0, 0, 0], {
      color: '#4b4f55',
      seg: 48,
    })
    const lip: V2[] = [
      [r * 0.75, face * half * 0.96],
      [r * 0.74, face * half],
      [r * 0.705, face * half],
      [r * 0.69, face * half * 0.94],
    ]
    k.lathe('metal', face > 0 ? lip : [...lip].reverse(), [0, 0, 0], { color: '#b4b8bd', seg: 48 })
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU
      const at = (q: number, y: number, t: number): V3 => [
        Math.cos(a) * r * q - Math.sin(a) * t,
        face * half * y,
        Math.sin(a) * r * q + Math.cos(a) * t,
      ]
      const rib = [at(0.49, 0.32, -0.016), at(0.49, 0.32, 0.016), at(0.645, 0.7, 0.016)]
      facets(k, 'metal', [[...rib, at(0.645, 0.7, -0.016)]], [0, -face, 0], { color: '#8b8f94' })
    }
    k.cyl('metal', r * 0.24, r * 0.27, half * 0.4, [0, face * half * 0.26, 0], {
      seg: 32,
      color: '#5b5f65',
    })
    k.cyl('metal', r * 0.1, r * 0.12, half * 0.2, [0, face * half * 0.54, 0], { seg: 24 })
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU
      k.cyl(
        'metal',
        0.016,
        0.016,
        0.03,
        [Math.cos(a) * r * 0.185, face * half * 0.48, Math.sin(a) * r * 0.185],
        { seg: 6 }
      )
    }
    k.cyl('paint', r * 0.72, r * 0.72, 0.02, [0, -face * half * 0.6, 0], {
      seg: 36,
      color: '#25282c',
    })
  })
}

export const ROVERS: Record<string, { build: (k: Kit) => void; sizeM: number }> = {
  'lunar-outpost-mapp': { build: mapp, sizeM: 0.45 },
  'isro-jaxa-lupex': { build: lupex, sizeM: 3.3 },
  'voyager-cuberover': { build: cubeRover, sizeM: 0.4 },
  'astrolab-flex': { build: clv1, sizeM: 4.0 },
  'lunar-outpost-lunar-dawn': { build: pegasus, sizeM: 3.82 },
  'lunar-outpost-night': { build: pegasus, sizeM: 3.82 },
  'im-moon-racer': { build: moonRacer, sizeM: 4.6 },
  'ispace-tenacious': { build: tenacious, sizeM: 0.54 },
  'cmu-iris': { build: iris, sizeM: 0.38 },
  'jaxa-lunar-cruiser': { build: lunarCruiser, sizeM: 6.0 },
  'nasa-moonfall': { build: moonfall, sizeM: 2.0 },
}
