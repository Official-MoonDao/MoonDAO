// The base itself: habitats, the plants that make oxygen and metal, and the machines
// that pave. Real metres, +X forward. Each to its maker's published picture where there
// is one; where there is none the comment above the function says so.
import * as THREE from 'three'
import { Kit, TONE, type Finish, type V3 } from '../hardwareKit'

type Opts = { color?: string; dust?: number }

const PI = Math.PI
const HERE = new THREE.Matrix4()
// Turns an upright part over so that its top points along +X.
const LAID: V3 = [0, 0, -PI / 2]
// Turns a flat part that faces +Z so that it faces +X.
const FORE: V3 = [0, PI / 2, 0]

const steps = (n: number, a = 0, b = 1) =>
  Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n)
// The same number every time for the same place, so nothing changes between visits.
const chance = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return s - Math.floor(s)
}
const shade = (hex: string, f: number) =>
  '#' + new THREE.Color(hex).multiplyScalar(f).getHexString()
// The turn that points a part's +X along (dx, dz).
const toward = (dx: number, dz: number) => Math.atan2(-dz, dx)

/** A curved skin: `fn` gives the point at (u, v), and its outside is on the dv x du side. */
function skin(
  k: Kit,
  f: Finish,
  fn: (u: number, v: number) => V3,
  us: number[],
  vs: number[],
  o: Opts & { flip?: boolean } = {}
) {
  const pos: number[] = []
  const nor: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const e = 1e-3
  const s = o.flip ? -1 : 1
  for (const u of us)
    for (const v of vs) {
      pos.push(...fn(u, v))
      a.set(...fn(u + e, v)).sub(b.set(...fn(u - e, v)))
      const du = a.clone()
      a.set(...fn(u, v + e)).sub(b.set(...fn(u, v - e)))
      a.cross(du).normalize().multiplyScalar(s)
      nor.push(a.x, a.y, a.z)
      uv.push(u, v)
    }
  const n = vs.length
  for (let i = 0; i < us.length - 1; i++)
    for (let j = 0; j < n - 1; j++) {
      const p = i * n + j
      if (o.flip) idx.push(p, p + n, p + 1, p + n, p + n + 1, p + 1)
      else idx.push(p, p + 1, p + n, p + n, p + 1, p + n + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  k.add(f, g, HERE, o)
}

/** Flat four-sided patches, each its own four corners counter-clockwise from outside. */
function patches(k: Kit, f: Finish, quads: [V3, V3, V3, V3][], o: Opts = {}) {
  const pos: number[] = []
  const idx: number[] = []
  quads.forEach((q, i) => {
    q.forEach((p) => pos.push(...p))
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  k.add(f, g, HERE, o)
}

/** A point `t` of the way along a profile, measured by its length. */
function along(profile: [number, number][]) {
  const at = [0]
  for (let i = 1; i < profile.length; i++)
    at.push(
      at[i - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1])
    )
  const all = at[at.length - 1]
  return (t: number): [number, number] => {
    const d = THREE.MathUtils.clamp(t, 0, 1) * all
    let i = 1
    while (i < at.length - 1 && at[i] < d) i++
    const q = (d - at[i - 1]) / Math.max(at[i] - at[i - 1], 1e-9)
    const [a, b] = [profile[i - 1], profile[i]]
    return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q]
  }
}

/** The outline of a blown-up fabric drum: straight sides, round shoulders, two necks. */
function drum(R: number, h: number, neckLow: number, neckHigh: number, square = 3.6) {
  const out: [number, number][] = []
  for (let i = 0; i <= 120; i++) {
    const a = -PI / 2 + (i / 120) * PI
    const r = R * Math.pow(Math.max(Math.cos(a), 0), 2 / square)
    const y = (h / 2) * Math.sign(a) * Math.pow(Math.abs(Math.sin(a)), 2 / square)
    if (r >= (a < 0 ? neckLow : neckHigh)) out.push([r, y + h / 2])
  }
  return out
}

/**
 * Quilted fabric turned about +Y: `na` pillows round and `nt` up, each blown out by
 * `puff`, with webbing sewn along the seams.
 */
function quilt(
  k: Kit,
  profile: [number, number][],
  na: number,
  nt: number,
  puff: number,
  // `strap`: how far the webbing stands proud, for hulls that wear theirs outside.
  o: Opts & { web?: string; soft?: [number, number]; rows?: number[]; strap?: number } = {}
) {
  const at = along(profile)
  const [pa, pt] = o.soft ?? [0.45, 0.45]
  const lift = (s: number, p: number) => {
    const q = s - Math.floor(s)
    return Math.pow(Math.max(4 * q * (1 - q), 0), p)
  }
  const face =
    (out: number) =>
    (u: number, v: number): V3 => {
      const [r, y] = at(v)
      const [r0, y0] = at(v - 0.01)
      const [r1, y1] = at(v + 0.01)
      const len = Math.hypot(r1 - r0, y1 - y0) || 1
      const cell = Math.floor((((u % 1) + 1) % 1) * na) * 31 + Math.floor(v * nt) * 7
      const d =
        out + (out ? 0 : puff * (0.8 + 0.4 * chance(cell)) * lift(u * na, pa) * lift(v * nt, pt))
      const a = u * PI * 2
      const rr = r + (d * (y1 - y0)) / len
      return [Math.cos(a) * rr, y - (d * (r1 - r0)) / len, Math.sin(a) * rr]
    }
  const cuts = (n: number, at: number[]) =>
    Array.from({ length: n }, (_, i) => at.map((q) => (i + q) / n))
      .flat()
      .concat(1)
  skin(k, 'paint', face(0), cuts(na, [0, 0.2, 0.8]), cuts(nt, o.rows ?? [0, 0.2, 0.8]), o)
  const web = { color: o.web ?? '#63645f', dust: o.dust }
  const w = o.strap ? 0.045 : 0.026
  const fine = o.strap ? 4 : 1
  const R = Math.max(...profile.map((p) => p[0]))
  const len = profile.reduce(
    (sum, p, i) => (i ? sum + Math.hypot(p[0] - profile[i - 1][0], p[1] - profile[i - 1][1]) : 0),
    0
  )
  for (let i = 0; i < na; i++) {
    const c = i / na
    const h = w / (PI * 2 * R)
    skin(k, 'paint', face(o.strap ?? 0.012), [c - h, c + h], steps((nt + 1) * fine), web)
  }
  for (let j = 1; j < nt; j++) {
    const h = w / len
    skin(k, 'paint', face(o.strap ?? 0.014), steps(24 * fine), [j / nt - h, j / nt + h], web)
  }
}

const roundRect = (w: number, h: number, r: number, n = 5): [number, number][] =>
  [
    [w / 2 - r, h / 2 - r, 0],
    [-w / 2 + r, h / 2 - r, PI / 2],
    [-w / 2 + r, -h / 2 + r, PI],
    [w / 2 - r, -h / 2 + r, PI * 1.5],
  ].flatMap(([x, y, a]) =>
    steps(n).map((t): [number, number] => [
      x + Math.cos(a + (t * PI) / 2) * r,
      y + Math.sin(a + (t * PI) / 2) * r,
    ])
  )

/** A small plain block: brackets and joints too little for their corners to show. */
const block = (k: Kit, f: Finish, size: V3, pos: V3, o: Opts & { rot?: V3 } = {}) =>
  k.box(f, size, pos, { ...o, chamfer: 0 })

/** A thin rod, the same economy. */
const rod = (k: Kit, f: Finish, a: V3, b: V3, r: number, o: Opts = {}) =>
  k.tube(f, a, b, r, { ...o, seg: 6 })

/** A raised hoop round an upright part: radius, height of its middle, how deep, how proud. */
const band = (
  k: Kit,
  r: number,
  y: number,
  h: number,
  t: number,
  o: Opts & { rot?: V3; seg?: number } = {},
  at: V3 = [0, 0, 0]
) =>
  k.lathe(
    'metal',
    [
      [r, y - h / 2],
      [r + t, y - h * 0.3],
      [r + t, y + h * 0.3],
      [r, y + h / 2],
    ],
    at,
    { seg: 36, ...o }
  )

/** A levelling leg: sleeve, chromed screw, dished foot. `reach` ties it to a hull in +X. */
function jack(k: Kit, x: number, z: number, top: number, reach: V3, r = 0.075) {
  k.tube('paint', [x, top, z], [x, top * 0.42, z], r, { seg: 8 })
  k.tube('metal', [x, top * 0.46, z], [x, 0.07, z], r * 0.66, { color: TONE.silver, seg: 6 })
  k.lathe(
    'metal',
    [
      [r * 3.2, 0],
      [r * 3.1, 0.03],
      [r * 0.6, 0.12],
    ],
    [x, 0, z],
    { color: TONE.steel, seg: 12 }
  )
  block(k, 'paint', [r * 2.9, r * 1.5, r * 2.9], [x, top, z], { color: TONE.offWhite })
  const [bx, by, bz] = reach
  k.beam('paint', [x, top - 0.02, z], [bx, by, bz], 0.13, 0.1)
  rod(
    k,
    'metal',
    [x, top * 0.62, z],
    [x + (bx - x) * 0.9, by - 0.24, z + (bz - z) * 0.9],
    r * 0.4,
    {
      color: TONE.grey,
    }
  )
}

/** A pressure door in a wall that faces +Z: frame, plate, port, lever, yellow rails. */
function hatch(k: Kit, w: number, h: number) {
  k.plate('metal', roundRect(w + 0.2, h + 0.2, w * 0.24), 0.07, [0, 0, 0.02], { color: TONE.steel })
  k.plate('paint', roundRect(w, h, w * 0.19), 0.09, [0, 0, 0.05])
  k.plate('paint', roundRect(w * 0.86, h * 0.9, w * 0.14), 0.02, [0, 0, 0.1], { color: '#cfd1d0' })
  k.cyl('metal', w * 0.12, w * 0.13, 0.03, [0, h * 0.2, 0.115], {
    rot: [PI / 2, 0, 0],
    color: TONE.steel,
    seg: 22,
  })
  k.cyl('gloss', w * 0.09, w * 0.09, 0.012, [0, h * 0.2, 0.131], { rot: [PI / 2, 0, 0], seg: 22 })
  k.box('paint', [0.15, 0.05, 0.012], [0, h * 0.07, 0.112], { color: '#b0701f' })
  k.cyl('metal', 0.035, 0.04, 0.05, [w * 0.12, -h * 0.05, 0.13], { rot: [PI / 2, 0, 0], seg: 14 })
  k.tube('paint', [w * 0.12, -h * 0.05, 0.15], [w * 0.28, h * 0.0, 0.16], 0.016, {
    color: TONE.yellow,
    seg: 8,
  })
  for (const y of [-0.36, -0.12, 0.12, 0.36])
    k.box('metal', [0.05, 0.12, 0.05], [w * 0.55, h * y, 0.07], { color: TONE.darkGrey })
  k.sides((s) => {
    const x = s * w * 0.72
    k.path(
      'paint',
      [
        [x, h * 0.24, 0.03],
        [x + s * 0.02, h * 0.25, 0.2],
        [x + s * 0.12, -h * 0.05, 0.28],
        [x + s * 0.12, -h * 0.42, 0.26],
        [x + s * 0.03, -h * 0.44, 0.2],
        [x, -h * 0.3, 0.03],
      ],
      0.017,
      { color: TONE.yellow, seg: 20 }
    )
  })
}

/** The end of a metal hull, in a frame where +Z points out of it. */
function hullEnd(k: Kit, R: number, door = true) {
  const flat: V3 = [PI / 2, 0, 0]
  k.lathe(
    'metal',
    [
      [R * 1.005, -0.12],
      [R * 1.02, 0.04],
      [R * 0.985, 0.06],
      [R * 0.95, 0.05],
      [R * 0.93, -0.14],
    ],
    [0, 0, 0],
    { rot: flat, color: TONE.silver, seg: 44 }
  )
  // The black recess round the cone, with a rib across it every so often.
  k.lathe(
    'gloss',
    [
      [R * 0.94, -0.1],
      [R * 0.66, -0.2],
    ],
    [0, 0, 0],
    { rot: flat, color: '#17181b', seg: 44 }
  )
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * PI * 2
    const p = (r: number, z: number): V3 => [Math.cos(a) * r, Math.sin(a) * r, z]
    k.beam('metal', p(R * 0.95, -0.02), p(R * 0.7, -0.06), 0.05, 0.03, { color: TONE.steel })
  }
  k.lathe(
    'metal',
    [
      [R * 0.71, -0.2],
      [R * 0.72, 0],
      [R * 0.68, 0.03],
      [R * 0.64, 0],
      [R * 0.6, -0.06],
      [0.001, -0.06],
    ],
    [0, 0, 0],
    { rot: flat, color: TONE.aluminium, seg: 44 }
  )
  if (door) k.at([0, 0, -0.03], [0, 0, 0], () => hatch(k, R * 0.72, R * 1.06))
}

/** The folding stair under a door: `y` is the sill, treads lead away along +Z. */
function stair(k: Kit, w: number, y: number) {
  const n = 3
  const run = 0.62
  k.box('metal', [w, 0.05, 0.46], [0, y, 0.2], { color: TONE.steel })
  k.box('mesh', [w * 0.9, 0.012, 0.38], [0, y + 0.03, 0.2], { color: TONE.grey })
  k.sides((s) => {
    const x = (s * w) / 2
    k.tube('metal', [x, y, 0.4], [x * 1.06, 0.03, 0.4 + run], 0.024, { seg: 10 })
    k.tube('metal', [x, y, 0.08], [x * 1.06, 0.03, 0.12 + run], 0.024, { seg: 10 })
    k.box('metal', [0.1, 0.03, 0.42], [x * 1.06, 0.02, 0.26 + run], { color: TONE.grey })
  })
  for (let i = 1; i <= n; i++) {
    const t = i / (n + 0.6)
    const z = 0.24 + run * t
    k.box('metal', [w, 0.03, 0.26], [0, y * (1 - t), z], { color: TONE.grey })
    k.box('paint', [w, 0.036, 0.03], [0, y * (1 - t), z + 0.13], { color: TONE.yellow })
  }
}

/** The soft joint between two modules: flanges and three fabric ribs, `len` along +X. */
function collar(k: Kit, len: number, r: number) {
  const ribs: [number, number][] = [
    [r * 1.1, 0],
    [r * 1.1, len * 0.14],
    [r * 0.94, len * 0.16],
  ]
  k.lathe('metal', ribs, [0, 0, 0], { rot: LAID, color: TONE.steel, seg: 20 })
  k.lathe('metal', ribs.map(([a, b]): [number, number] => [a, len - b]).reverse(), [0, 0, 0], {
    rot: LAID,
    color: TONE.steel,
    seg: 20,
  })
  const soft: [number, number][] = []
  for (const t of steps(4))
    soft.push([r * (0.94 + 0.08 * (Math.round(t * 4) % 2)), len * (0.16 + 0.68 * t)])
  k.lathe('paint', soft, [0, 0, 0], { rot: LAID, color: '#b9b4a4', seg: 22 })
}

/** An upright roll-out array on a mast: cells face +X, `y` is the foot of the mast. */
function sail(k: Kit, pos: V3, w: number, h: number, mast: number, turn = 0) {
  k.at(pos, [0, turn, 0], () => {
    k.cyl('metal', 0.035, 0.05, mast + 0.1, [0, mast / 2, 0], { color: TONE.silver, seg: 12 })
    k.at([0, mast, 0], FORE, () => {
      k.cyl('metal', 0.045, 0.045, w + 0.06, [0, 0, 0], {
        rot: [0, 0, PI / 2],
        color: TONE.silver,
        seg: 12,
      })
      k.box('metal', [w + 0.08, 0.06, 0.07], [0, h, 0], { color: TONE.silver })
      k.box('metal', [0.035, h, 0.03], [0, h / 2, -0.012], { color: TONE.steel })
      k.sides((s) => {
        k.panel([w / 2 - 0.03, h - 0.08], [(s * w) / 4, h / 2, 0], {
          t: 0.012,
          both: true,
          margin: 0.012,
          color: TONE.cellBlue,
          frame: TONE.offWhite,
        })
      })
    })
  })
}

// NASA's Moon Base, Phase Three: the core of the settlement. NASA publishes pictures but
// no dimensions, so everything here is read off its renders of the central and secondary
// habitation regions, scaled by the 3.4 m hull of the Italian habitat standing among the
// modules. Upright habitats, a white metal drum on four legs under a taller quilted one;
// one inflatable lying between two metal ends; white isogrid nodes on wheels joining
// them by short soft tunnels; cream stores on four legs; an airlock with a stair.
const AXIS = 2.95 // height of every tunnel above the ground

function uprightHab(k: Kit, i: number, legs: number, wings = true) {
  const r = 1.75
  const floor = 1.45
  const neck = 4.3
  // The metal drum: flanges top and bottom, eight panels, brackets on the seams.
  k.lathe(
    'paint',
    [
      [r * 0.7, floor - 0.1],
      [r * 1.05, floor + 0.14],
      [r, floor + 0.18],
      [r, neck - 0.2],
      [r * 1.06, neck - 0.16],
      [r * 1.07, neck + 0.06],
      [r * 0.6, neck + 0.08],
    ],
    [0, 0, 0],
    { seg: 40, color: '#b9bbba' }
  )
  band(k, r * 1.05, floor + 0.04, 0.1, 0.05, { color: TONE.darkGrey })
  band(k, r * 1.07, neck - 0.04, 0.09, 0.04, { color: TONE.darkGrey })
  k.cyl('foil', r * 0.86, r * 0.7, 0.16, [0, floor - 0.14, 0], { color: TONE.blackFoil, seg: 40 })
  k.around(
    8,
    (n) => {
      block(k, 'metal', [0.03, neck - floor - 0.4, 0.045], [r + 0.012, (neck + floor) / 2, 0], {
        color: TONE.darkGrey,
      })
      for (const y of [floor + 0.5, neck - 0.55])
        block(k, 'metal', [0.05, 0.07, 0.22], [r + 0.02, y, 0], { color: TONE.darkGrey })
      if (n % 2)
        k.box('paint', [0.07, 0.3, 0.42], [r * 0.985, floor + 1.35, 0.7], {
          rot: [0, -0.41, 0],
          color: TONE.offWhite,
        })
    },
    0.2
  )
  for (const [x, z] of [
    [0.5, 0.3],
    [-0.4, -0.5],
  ])
    k.box('foil', [0.7, 0.24, 0.6], [x, floor - 0.28, z], { color: TONE.silver })
  k.around(4, () => jack(k, r + 0.52, 0, 1.86, [r - 0.02, 1.96, 0], 0.085), legs)

  // The inflatable, with its windows and the plain patches sewn over the ports.
  k.at([0, neck + 0.04, 0], [0, 0, 0], () =>
    quilt(k, drum(2.6, 4.7, 1.62, 1.3), 18, 7, 0.14, { color: i % 2 ? '#a9aaa6' : '#afb0ac' })
  )
  for (const [a, y, dark] of [
    [0.28, 7.55, 0],
    [0.3, 6.1, 1],
    [-0.62, 7.5, 1],
    [-0.65, 6.15, 0],
    [2.5, 6.8, 1],
  ])
    k.at([0, y, 0], [0, a, 0], () => {
      k.box('paint', [0.12, 0.5, 0.5], [2.6, 0, 0], { color: dark ? TONE.darkGrey : TONE.offWhite })
      if (dark) k.box('gloss', [0.02, 0.38, 0.38], [2.665, 0, 0])
    })

  // The roof: a black equipment ring, four whips, a dish, and the array on its mast.
  const top = neck + 4.66
  k.lathe(
    'metal',
    [
      [1.5, top - 0.18],
      [1.46, top + 0.06],
      [1.2, top + 0.12],
      [0.001, top + 0.06],
    ],
    [0, 0, 0],
    { color: '#2a2c30', seg: 40 }
  )
  k.around(6, (n) => {
    const h = 0.16 + 0.2 * chance(i * 9 + n)
    block(k, 'paint', [0.44, h, 0.36], [0.68, top + 0.04 + h / 2, 0], {
      color: n % 2 ? TONE.darkGrey : TONE.offWhite,
    })
  })
  k.around(
    4,
    () => {
      rod(k, 'metal', [1.36, top + 0.05, 0], [1.36, top + 1.9, 0], 0.028, { color: TONE.silver })
      k.cyl('paint', 0.05, 0.05, 0.3, [1.36, top + 2, 0], { seg: 10 })
      rod(k, 'metal', [1.34, top + 0.6, 0], [1.05, top + 0.08, 0], 0.02, { color: TONE.grey })
    },
    0.4
  )
  k.at([-0.5, top + 0.1, 1.05], [0, 0.5, 0], () => {
    k.cyl('metal', 0.07, 0.09, 0.62, [0, 0.3, 0], { color: TONE.darkGrey, seg: 14 })
    k.dish('metal', 0.5, 0.16, [0.05, 0.66, 0], {
      rot: [0, 0, -1.25],
      color: TONE.offWhite,
      back: TONE.darkGrey,
    })
  })
  sail(k, [0.35, top, -0.55], 1.05, 5.4, 1.1)
  if (!wings) return
  k.sides((s) => {
    // Panels held out on an open lattice boom, a little below level.
    k.at([0.15, top + 0.16, s * 0.9], [s * 0.07, 0, 0], () => {
      for (const x of [-0.24, 0.24])
        k.tube('metal', [x, 0, 0], [x, 0, s * 4.5], 0.02, { color: TONE.steel, seg: 6 })
      for (let n = 0; n < 9; n++) {
        const a = n * 0.5
        rod(
          k,
          'metal',
          [n % 2 ? 0.24 : -0.24, 0, s * a],
          [n % 2 ? -0.24 : 0.24, 0, s * (a + 0.5)],
          0.013,
          { color: TONE.steel }
        )
      }
      for (const z of [1.7, 3.6])
        k.panel([1.5, 1.75], [0, 0.05, s * z], {
          rot: [-PI / 2, 0, 0],
          both: true,
          t: 0.03,
          color: '#22283a',
          frame: TONE.offWhite,
        })
    })
  })
}

// The wide open wheels under a node: a drum with treads, a rim and thin spokes.
function cartWheel(k: Kit, x: number, z: number, r: number, w: number) {
  k.at([x, r, z], [PI / 2, 0, 0], () => {
    k.lathe(
      'metal',
      [
        [r * 0.9, -w / 2],
        [r * 0.97, -w / 2],
        [r * 0.97, w / 2],
        [r * 0.9, w / 2],
      ],
      [0, 0, 0],
      { color: TONE.grey, seg: 22 }
    )
    k.lathe(
      'metal',
      [
        [r * 0.93, w / 2],
        [r * 0.93, -w / 2],
      ],
      [0, 0, 0],
      { color: TONE.darkGrey, seg: 22 }
    )
    k.around(14, () =>
      block(k, 'metal', [r * 0.05, w, 0.02], [r * 0.975, 0, 0], { color: TONE.steel })
    )
    const y = z > 0 ? w * 0.3 : -w * 0.3
    k.around(6, () => rod(k, 'metal', [0, y, 0], [r * 0.94, y, 0], 0.014, { color: TONE.steel }))
    k.cyl('metal', 0.09, 0.09, w * 0.5, [0, y * 0.6, 0], { color: TONE.darkGrey, seg: 14 })
  })
}

// The node: white isogrid wall, coned metal lid, wheels to bring it here and legs to stay.
function isogridNode(k: Kit, legs: number, turn: number) {
  const r = 2.12
  const lo = 1.62
  const hi = 4.32
  k.lathe(
    'paint',
    [
      [r * 0.8, lo - 0.2],
      [r, lo - 0.12],
      [r, hi],
    ],
    [0, 0, 0],
    { seg: 36, color: '#bcbebd' }
  )
  // The triangular ribs, as strips standing just proud of the wall.
  const na = 34
  const nh = 7
  const w = 0.016
  const quads: [V3, V3, V3, V3][] = []
  const on = (a: number, y: number): V3 => [Math.cos(a) * (r + 0.018), y, Math.sin(a) * (r + 0.018)]
  const da = (PI * 2) / na
  const dh = (hi - lo) / nh
  for (let j = 0; j <= nh; j++)
    for (let i = 0; i < na; i++) {
      const a = (i + (j % 2) / 2) * da
      const y = lo + j * dh
      quads.push([on(a, y - w), on(a, y + w), on(a + da, y + w), on(a + da, y - w)])
      if (j === nh) continue
      const q = w / r
      quads.push([
        on(a - q, y),
        on(a + da / 2 - q, y + dh),
        on(a + da / 2 + q, y + dh),
        on(a + q, y),
      ])
      quads.push([
        on(a - q, y),
        on(a - da / 2 - q, y + dh),
        on(a - da / 2 + q, y + dh),
        on(a + q, y),
      ])
    }
  patches(k, 'metal', quads, { color: '#3f4246' })
  k.lathe(
    'metal',
    [
      [r * 1.0, hi - 0.02],
      [r * 1.045, hi + 0.02],
      [r * 1.045, hi + 0.14],
      [r * 0.99, hi + 0.2],
      [1.25, hi + 0.78],
      [1.18, hi + 0.84],
      [0.001, hi + 0.84],
    ],
    [0, 0, 0],
    { seg: 36, color: '#b9bcc0' }
  )
  k.around(12, (n) => {
    rod(k, 'metal', [r * 0.985, hi + 0.2, 0], [1.24, hi + 0.79, 0], 0.022, { color: TONE.grey })
    if (n % 3 === 0)
      k.box('metal', [0.5, 0.05, 0.42], [0.84, hi + 0.86, 0], { color: TONE.darkGrey })
  })
  band(k, r, lo - 0.08, 0.12, 0.06, { color: TONE.darkGrey })
  k.around(4, () => jack(k, r + 0.5, 0, 1.7, [r - 0.05, 1.74, 0]), legs)
  k.at([0, 0, 0], [0, turn, 0], () => {
    k.box('metal', [2.6, 0.3, 1.5], [0, 1.24, 0], { color: TONE.darkGrey })
    for (const x of [0.78, -0.78])
      k.sides((s) => {
        cartWheel(k, x, s * 1.02, 0.52, 0.5)
        k.beam('metal', [x, 0.52, s * 0.7], [x * 0.7, 1.24, s * 0.62], 0.14, 0.1, {
          color: TONE.steel,
        })
      })
  })
  // The small array on its three-legged mount.
  for (const a of [0, 2.1, 4.2])
    k.tube('metal', [Math.cos(a) * 0.3, hi + 0.86, Math.sin(a) * 0.3], [0, hi + 1.3, 0], 0.025, {
      seg: 8,
    })
  sail(k, [0, hi + 1.26, 0], 0.95, 3.4, 0.12)
}

// A cream store on four legs, dished at the far end; its tunnel is at x = 0.
function creamStore(k: Kit, long = 3.5) {
  const r = 1.24
  const shell: [number, number][] = [[1.0, 0]]
  shell.push([r * 0.97, 0.06])
  // Shallow hoops, the way the wound shell shows in the renders.
  const n = 3
  for (let i = 0; i <= n * 2; i++)
    shell.push([r - (i % 2) * 0.012, 0.14 + ((long - 0.7) * i) / (n * 2)])
  for (const a of steps(4, 0.12, 1))
    shell.push([
      Math.max(r * Math.cos((a * PI) / 2), 0.001),
      long - 0.56 + 0.56 * Math.sin((a * PI) / 2),
    ])
  k.at([0, AXIS, 0], [0, 0, 0], () => {
    k.lathe('paint', shell, [0, 0, 0], { rot: LAID, color: '#aca183', seg: 32 })
    for (const x of [0.12, long - 0.56])
      band(k, r - 0.01, x, 0.07, 0.03, { rot: LAID, color: '#a39c86', seg: 36 })
    // The grey cradle it hangs in.
    k.at([long / 2 - 0.1, 0, 0], [0, 0, 0], () =>
      k.sides((s) => {
        k.box('paint', [long - 0.5, 0.12, 0.08], [0, -0.62, s * 1.13], { color: TONE.grey })
        k.beam('paint', [0, -0.66, s * 1.14], [0, -1.22, s * 0.55], long - 0.7, 0.05, {
          color: '#a8a9a7',
        })
      })
    )
    k.box('paint', [long - 0.7, 0.05, 1.16], [long / 2 - 0.1, -1.25, 0], { color: '#a8a9a7' })
  })
  for (const x of [0.32, long - 0.5])
    k.sides((s) => jack(k, x, s * 1.42, AXIS - 0.62, [x, AXIS - 0.62, s * 1.12], 0.065))
}

// The metal drum every horizontal module is made of: white panels between dark frames.
function ringHull(k: Kit, r: number, from: number, to: number, bays: number, tone = '#bfc1bf') {
  const pitch = (to - from) / bays
  k.lathe(
    'metal',
    [
      [r - 0.05, from],
      [r - 0.05, to],
    ],
    [0, 0, 0],
    { rot: LAID, color: TONE.darkGrey, seg: 36 }
  )
  for (let i = 0; i < bays; i++) {
    const a = from + i * pitch + 0.09
    const b = from + (i + 1) * pitch - 0.09
    k.lathe(
      'paint',
      [
        [r - 0.06, a],
        [r, a + 0.015],
        [r, b - 0.015],
        [r - 0.06, b],
      ],
      [0, 0, 0],
      { rot: LAID, color: shade(tone, 0.94 + 0.08 * chance(i + from * 3)), seg: 36 }
    )
    // Panel joints along the hull, with their turnbuckles.
    for (let n = 0; n < 6; n++) {
      const q = 0.35 + (n / 6) * PI * 2
      k.at([(a + b) / 2, 0, 0], [q, 0, 0], () => {
        block(k, 'metal', [b - a, 0.018, 0.03], [0, r + 0.004, 0], { color: TONE.grey })
        for (const x of [-0.28, 0.28])
          block(k, 'metal', [0.17, 0.05, 0.09], [x * (b - a), r + 0.012, 0], {
            color: TONE.darkGrey,
          })
      })
    }
  }
  for (let i = 0; i <= bays; i++) {
    const x = from + i * pitch
    k.lathe(
      'metal',
      [
        [r - 0.05, x - 0.075],
        [r + 0.035, x - 0.055],
        [r + 0.035, x + 0.055],
        [r - 0.05, x + 0.075],
      ],
      [0, 0, 0],
      { rot: LAID, color: '#3a3d42', seg: 36 }
    )
  }
}

// The inflatable that lies down, between two metal end sections. Tunnel at x = 0.
function laidHab(k: Kit) {
  const r = 1.72
  const [a, b, c] = [1.5, 8.1, 9.7]
  k.at([0, AXIS, 0], [0, 0, 0], () => {
    ringHull(k, r, 0.1, a, 1)
    ringHull(k, r, b, c, 1)
    k.lathe(
      'metal',
      [
        [1.05, 0.02],
        [r - 0.02, 0.05],
      ],
      [0, 0, 0],
      { rot: LAID, color: TONE.steel }
    )
    k.at([a - 0.02, 0, 0], [0, 0, 0], () =>
      k.at([0, 0, 0], LAID, () =>
        quilt(k, drum(2.36, b - a + 0.04, 1.66, 1.66, 4.6), 14, 8, 0.15, {
          color: '#adaeaa',
          soft: [0.25, 0.5],
          web: '#7a7b77',
          rows: [0, 0.14, 0.5, 0.86],
        })
      )
    )
    k.at([c, 0, 0], FORE, () => hullEnd(k, r))
    k.at([c - 0.75, r + 0.02, 0], [0, 0, 0], () => {
      k.box('metal', [0.7, 0.1, 0.7], [0, 0.03, 0], { color: TONE.darkGrey })
      k.box('foil', [0.44, 0.3, 0.34], [0.05, 0.2, 0.42], { color: TONE.silver })
    })
    k.sides((s) => {
      for (const y of [0.5, -0.5])
        k.box('metal', [1.1, 0.05, 0.05], [0.8, y, s * (r - 0.02) * 0.965], {
          color: TONE.darkGrey,
        })
    })
  })
  for (const x of [0.8, (b + c) / 2])
    k.sides((s) => jack(k, x, s * 1.95, 1.95, [x, 2.1, s * 1.48], 0.08))
}

function airlock(k: Kit) {
  const r = 1.5
  const long = 2.7
  k.at([0, AXIS, 0], [0, 0, 0], () => {
    ringHull(k, r, 0.1, long, 2)
    k.lathe(
      'metal',
      [
        [1.0, 0.03],
        [r - 0.02, 0.05],
      ],
      [0, 0, 0],
      { rot: LAID, color: TONE.steel }
    )
    k.at([long, 0, 0], FORE, () => hullEnd(k, r))
    k.at([1.2, r + 0.05, 0], [0, 0, 0], () => {
      k.box('foil', [0.8, 0.4, 0.6], [0, 0.2, -0.45], { color: TONE.silver, chamfer: 0.05 })
      k.box('paint', [0.6, 0.46, 0.5], [0.1, 0.24, 0.4])
    })
    k.box('glow', [0.03, 0.05, 0.5], [long + 0.09, r * 0.86, 0])
  })
  for (const x of [0.5, long - 0.3])
    k.sides((s) => jack(k, x, s * 1.62, 1.9, [x, 2.05, s * 1.2], 0.075))
  k.at([long, 0, 0], FORE, () => {
    k.at([0, 0, 0.1], [0, 0, 0], () => stair(k, 1.0, 1.98))
    k.sides((s) => {
      k.path(
        'paint',
        [
          [s * 0.54, 2.0, 0.42],
          [s * 0.55, 2.9, 0.46],
          [s * 0.55, 1.75, 0.82],
          [s * 0.56, 0.5, 1.14],
        ],
        0.02,
        { color: TONE.yellow, seg: 24, tight: 0.1 }
      )
    })
    k.beam('metal', [0, 2.0, 0.0], [0, 2.2, -0.35], 0.5, 0.06, { color: TONE.grey })
  })
}

export function moonBase(k: Kit) {
  // Shifted so that the cluster, surface panels included, is centred.
  k.at([-1.6, 0, 0.8], [0, 0, 0], () => campCore(k))
}

function campCore(k: Kit) {
  const node1: V3 = [0.4, 0, 4.7]
  const node2: V3 = [0, 0, -4.5]
  const habs: V3[] = [
    [-1.4, 0, 9.9],
    [-2.6, 0, 0.1],
    [-4.8, 0, -7.0],
  ]
  k.at(habs[0], [0, 0, 0], () => uprightHab(k, 0, 0.35))
  k.at(habs[1], [0, 0, 0], () => uprightHab(k, 1, 0.1, false))
  k.at(habs[2], [0, 0, 0], () => uprightHab(k, 2, 0.55))
  k.at(node1, [0, 0, 0], () => isogridNode(k, 0.62, 0.3))
  k.at(node2, [0, 0, 0], () => isogridNode(k, 0.9, -0.2))

  // A soft tunnel from the skin of one module to the skin of the next.
  const join = (a: V3, ra: number, b: V3, rb: number, r = 1.0) => {
    const d = Math.hypot(b[0] - a[0], b[2] - a[2])
    k.at([a[0], AXIS, a[2]], [0, toward(b[0] - a[0], b[2] - a[2]), 0], () =>
      k.at([ra, 0, 0], [0, 0, 0], () => collar(k, d - ra - rb, r))
    )
  }
  const rn = 2.06
  const rh = 1.7
  join(habs[0], rh, node1, rn)
  join(node1, rn, habs[1], rh)
  join(habs[1], rh, node2, rn)
  join(node2, rn, habs[2], rh)

  // A module docked by its end: the tunnel, then whatever it is, along (dx, dz).
  const dock = (from: V3, skinR: number, dx: number, dz: number, gap: number, fn: () => void) =>
    k.at(from, [0, toward(dx, dz), 0], () => {
      k.at([skinR, AXIS, 0], [0, 0, 0], () => collar(k, gap + 0.06, 1.0))
      k.at([skinR + gap, 0, 0], [0, 0, 0], fn)
    })
  dock(node2, rn, 0.24, -0.97, 0.85, () => laidHab(k))
  dock(node1, rn, 0.99, 0.12, 0.8, () => airlock(k))
  dock(node2, rn, 0.93, 0.36, 0.8, () => creamStore(k))
  dock(habs[0], rh, 0.94, 0.34, 0.9, () => creamStore(k))
  dock(habs[1], rh, -0.97, 0.24, 0.9, () => creamStore(k, 3.9))
  // One port left open for the next module.
  k.at(habs[2], [0, toward(-0.9, -0.44), 0], () => {
    k.at([rh, AXIS, 0], [0, 0, 0], () => collar(k, 0.9, 1.05))
    k.cyl('paint', 0.98, 0.98, 0.03, [rh + 0.78, AXIS, 0], {
      rot: LAID,
      color: TONE.black,
      seg: 36,
    })
  })

  // Power: a junction box on feet, yellow cables to the modules, panels laid on the ground.
  k.at([10.2, 0, -9.4], [0, 0.5, 0], () => {
    k.box('paint', [0.7, 1.1, 0.55], [0, 0.72, 0])
    k.box('metal', [0.5, 0.5, 0.03], [0, 0.85, 0.285], { color: TONE.grey })
    k.box('paint', [0.76, 0.06, 0.6], [0, 1.3, 0], { color: TONE.offWhite })
    k.sides((s) => k.box('metal', [0.9, 0.18, 0.1], [0, 0.09, s * 0.24], { color: TONE.darkGrey }))
  })
  const cable = (pts: [number, number][], y0 = 0.05, y1 = 0.05) =>
    k.path(
      'rubber',
      pts.map(([x, z], i): V3 => [x, i === 0 ? y0 : i === pts.length - 1 ? y1 : 0.05, z]),
      0.05,
      { color: '#c0901c', seg: pts.length * 6, tight: 0.5 }
    )
  cable(
    [
      [10.1, -9.1],
      [9.2, -7.6],
      [7.9, -6.6],
      [6.3, -5.9],
      [4.2, -6.2],
      [2.6, -5.6],
      [1.2, -5.2],
    ],
    0.3,
    1.46
  )
  cable(
    [
      [10.4, -9.0],
      [10.6, -6.2],
      [9.5, -2.8],
      [7.2, -0.9],
      [4.4, 0.6],
      [1.8, 1.4],
      [-1.05, 0.5],
    ],
    0.3,
    1.72
  )
  cable(
    [
      [10.0, -9.7],
      [9.4, -11.6],
      [9.8, -13.2],
      [9.1, -14.4],
    ],
    0.3,
    0.12
  )
  k.at([8.6, 0, -15.0], [0, 0.9, 0], () => strip(k))
  k.at([11.2, 0, 6.6], [0, 1.2, 0], () => strip(k))
  k.at([12.4, 0, 8.4], [0, 1.1, 0], () => strip(k))
  cable(
    [
      [11.2, 6.6],
      [9.2, 7.6],
      [7.0, 8.4],
      [4.4, 8.2],
      [1.8, 8.6],
      [-0.4, 9.3],
    ],
    0.12,
    1.34
  )
}

// A long flat panel lying on the ground at the end of a cable, as the renders show.
function strip(k: Kit) {
  k.box('paint', [2.6, 0.09, 0.62], [0, 0.14, 0], { color: TONE.offWhite })
  k.box('metal', [2.4, 0.012, 0.5], [0, 0.192, 0], { color: TONE.silver })
  for (const x of [-1.05, 0, 1.05])
    k.box('metal', [0.1, 0.1, 0.72], [x, 0.05, 0], { color: TONE.grey })
}

// Thales Alenia Space's Multi-Purpose Habitat, the Italian Space Agency's module for the
// Moon Base, standing on the surface. NASA's picture shows it whole; no dimensions are
// published, so the hull is taken as 3.4 m across and 6.5 m long and every other part is
// measured against it: wheels 1.2 m, side panels 4 m, and an array 2.7 hulls high whose
// top stands 15 m above the ground.
export function mph(k: Kit) {
  const r = 1.7
  const y = 2.72
  const front = 3.25
  k.at([0, y, 0], [0, 0, 0], () => {
    ringHull(k, r, -front, front, 5, '#cfd1cf')
    k.at([front, 0, 0], FORE, () => hullEnd(k, r))
    // The far end is a plain dished cap with the docking ring on it.
    k.lathe(
      'paint',
      [
        [0.001, -front - 0.5],
        [1.1, -front - 0.46],
        [1.5, -front - 0.26],
        [r - 0.03, -front],
      ],
      [0, 0, 0],
      { rot: LAID, color: '#b5b7b6', seg: 44 }
    )
    band(k, 0.98, -front - 0.5, 0.24, 0.1, { rot: LAID, color: TONE.steel })
    k.cyl('metal', 0.98, 0.98, 0.02, [-front - 0.52, 0, 0], {
      rot: LAID,
      color: '#6f7276',
      seg: 36,
    })
    k.at([-front - 0.53, 0, 0], [0, -PI / 2, 0], () => {
      k.cyl('paint', 0.62, 0.66, 0.06, [0, 0, 0.02], {
        rot: [PI / 2, 0, 0],
        color: '#b5b7b6',
        seg: 36,
      })
      k.cyl('metal', 0.13, 0.13, 0.05, [0, 0, 0.06], {
        rot: [PI / 2, 0, 0],
        color: TONE.steel,
        seg: 20,
      })
      for (let i = 0; i < 6; i++)
        k.at([0, 0, 0], [0, 0, (i / 6) * PI * 2], () => {
          k.box('metal', [0.42, 0.05, 0.03], [0.36, 0, 0.055], { color: TONE.grey })
          block(k, 'metal', [0.14, 0.12, 0.08], [0.82, 0, 0.03], { color: TONE.darkGrey })
        })
    })
    // Black cables looped across the door cone.
    k.at([front + 0.12, 0, 0], FORE, () => {
      k.path(
        'rubber',
        [
          [-1.18, 0.62, 0],
          [-0.7, 0.72, 0.14],
          [0.1, 0.35, 0.2],
          [0.62, 0.62, 0.16],
          [1.12, 0.42, 0],
        ],
        0.02
      )
      k.path(
        'rubber',
        [
          [-0.2, -0.62, 0.12],
          [0.35, -0.55, 0.2],
          [0.9, -0.2, 0.1],
          [1.2, -0.3, 0],
        ],
        0.018
      )
    })
  })

  // Eight wheels on stub axles from a belly beam: deep drums, treads, thin wire spokes.
  const wr = 0.61
  const wz = 1.62
  k.sides((s) => {
    k.box('paint', [5.9, 0.34, 0.24], [-0.1, 1.24, s * 0.98], { color: '#c4c6c4' })
    for (const x of [-2.55, -1.12, 0.31, 1.74]) {
      k.at([x, 0, s * wz], [0, 0, 0], () => mphWheel(k, s, wr, 0.66))
      k.plate(
        'paint',
        [
          [-0.34, 1.52],
          [-0.17, 0.5],
          [0.17, 0.5],
          [0.34, 1.52],
        ],
        0.13,
        [x, 0, s * 1.16],
        { color: '#c4c6c4' }
      )
    }
  })
  k.box('foil', [5.4, 0.3, 1.5], [-0.2, 1.06, 0], { color: TONE.blackFoil })
  k.box('metal', [1.5, 0.34, 0.9], [0.6, 0.86, 0], { color: TONE.grey })
  k.path(
    'rubber',
    [
      [1.6, 0.95, 0.3],
      [0.9, 0.62, 0.5],
      [0, 0.66, 0.42],
      [-1.2, 0.88, 0.5],
    ],
    0.035
  )

  // White screw jacks at the four corners.
  for (const x of [front - 0.12, -front + 0.2])
    k.sides((s) => {
      const z = s * 1.78
      k.cyl('paint', 0.115, 0.115, 1.42, [x, 1.14, z], { seg: 20 })
      k.cyl('metal', 0.075, 0.075, 0.5, [x, 0.3, z], { color: TONE.silver, seg: 16 })
      k.lathe(
        'paint',
        [
          [0.24, 0],
          [0.24, 0.03],
          [0.1, 0.09],
          [0.08, 0.16],
        ],
        [x, 0, z],
        { seg: 20 }
      )
      k.box('metal', [0.34, 0.26, 0.34], [x, 1.94, z], { color: TONE.steel })
      k.cyl('metal', 0.1, 0.13, 0.14, [x, 2.13, z], { color: TONE.silver, seg: 16 })
      k.beam('metal', [x, 1.94, z], [x, 2.02, s * 1.42], 0.24, 0.16, { color: TONE.steel })
      k.beam('metal', [x, 1.3, z], [x, 1.42, s * 1.02], 0.14, 0.1, { color: TONE.steel })
    })

  k.at([front + 0.04, 0, 0], FORE, () => {
    k.at([0.28, 0, 0], [0, 0, 0], () => stair(k, 1.02, 1.12))
    k.box('paint', [0.36, 0.42, 0.34], [0.98, 1.02, 0.12], { color: TONE.darkGrey })
    k.box('paint', [0.03, 0.4, 0.05], [0.78, 1.02, 0.3], { color: TONE.red })
  })

  // On top: two white cubes on turned mounts, the foil-wrapped avionics bay with its dark
  // screen, and a black frame carrying the panel hinges.
  const top = y + r
  for (const x of [2.55, 1.62])
    k.at([x, top, 0.42], [0, 0.16, 0], () => {
      k.cyl('metal', 0.24, 0.26, 0.3, [0, 0.04, -0.4], { color: TONE.silver })
      k.cyl('metal', 0.18, 0.2, 0.26, [0, 0.02, 0.24], { color: TONE.steel })
      k.at([0, 0.52, 0.1], [0.14, 0, 0.1], () => {
        k.box('paint', [0.66, 0.68, 0.7], [0, 0, 0], { chamfer: 0.02 })
        k.box('metal', [0.6, 0.012, 0.64], [0, 0.345, 0], { color: TONE.offWhite })
        k.box('gloss', [0.012, 0.3, 0.36], [0.335, 0.06, 0])
      })
    })
  k.box('metal', [3.4, 0.1, 1.5], [-0.6, top - 0.04, 0], { color: '#24262a' })
  for (let i = 0; i < 9; i++)
    k.sides((s) =>
      k.box(
        'metal',
        [0.16, 0.16 + 0.18 * chance(i), 0.18],
        [0.95 - i * 0.4, top + 0.02, s * (0.55 + 0.3 * chance(i + 20))],
        {
          color: i % 2 ? TONE.darkGrey : TONE.black,
        }
      )
    )
  k.plate(
    'foil',
    [
      [-0.95, 0],
      [0.95, 0],
      [0.72, 0.62],
      [-0.72, 0.62],
    ],
    0.95,
    [-0.85, top + 0.02, 0],
    { color: TONE.silver, bevel: 0.03 }
  )
  k.box('paint', [1.3, 0.03, 0.9], [-0.85, top + 0.655, 0])
  k.at([0.02, top + 0.32, 0], [0, 0, 0.36], () => {
    k.box('paint', [0.05, 0.62, 0.74], [0, 0, 0])
    k.box('gloss', [0.02, 0.5, 0.56], [0.025, 0, 0])
  })
  k.box('foil', [0.6, 0.34, 0.5], [0.62, top + 0.17, -0.45], { color: TONE.silver, chamfer: 0.04 })
  k.box('paint', [0.05, 0.3, 0.3], [0.95, top + 0.26, -0.45], { color: TONE.black })
  k.cyl('paint', 0.05, 0.05, 0.3, [0.05, top + 0.66, -0.4], { rot: [0.6, 0, 0], seg: 12 })

  // Two foil-wrapped boxes hung on the hull's shoulder, one side only.
  k.at([0, y, 0], [0.2, 0, 0], () => {
    for (const x of [-0.55, -1.62]) {
      k.box('foil', [0.98, 1.16, 0.62], [x, 0.18, -r - 0.34], { color: '#e3e4e4', chamfer: 0.07 })
      k.box('paint', [0.9, 1.05, 0.05], [x, 0.18, -r - 0.65], { color: TONE.white })
      for (const h of [-0.24, 0.6])
        k.box('metal', [0.5, 0.08, 0.2], [x, h, -r - 0.02], { color: TONE.darkGrey })
    }
  })

  // The side panels: close to level, outer end raised, hinged on a dark tube.
  k.sides((s) => {
    k.tube('metal', [-1.7, y + 1.42, s * 1.15], [0.7, y + 1.42, s * 1.15], 0.07, {
      color: TONE.darkGrey,
    })
    for (const x of [-1.5, 0.5])
      k.beam('metal', [x, y + 1.42, s * 1.15], [x, y + 1.3, s * 0.9], 0.12, 0.09, {
        color: TONE.steel,
      })
    k.at([-0.5, y + 1.44, s * 1.2], [-s * 0.13, 0, 0], () => {
      for (const i of [0, 1, 2])
        k.panel([2.05, 1.32], [0, 0, s * (0.72 + i * 1.36)], {
          rot: [-PI / 2, 0, 0],
          both: true,
          t: 0.03,
          color: '#2a3148',
          frame: TONE.offWhite,
          margin: 0.03,
        })
      for (const x of [-0.7, 0.7])
        k.beam('metal', [x, -0.04, 0], [x, -0.04, s * 4.05], 0.05, 0.04, { color: TONE.silver })
      k.sides((e) =>
        k.box('metal', [0.2, 0.05, 0.06], [e * 0.6, 0.01, s * 4.13], { color: TONE.silver })
      )
    })
  })

  sail(k, [-0.85, top + 0.64, 0], 1.32, 9.1, 1.2)
}

function mphWheel(k: Kit, s: number, r: number, w: number) {
  k.at([0, r, 0], [PI / 2, 0, 0], () => {
    const rim = r - 0.02
    k.lathe(
      'paint',
      [
        [rim - 0.07, -w / 2],
        [rim - 0.004, -w / 2],
        [rim, -w / 2 + 0.05],
        [rim, w / 2 - 0.05],
        [rim - 0.004, w / 2],
        [rim - 0.07, w / 2],
      ],
      [0, 0, 0],
      { color: '#7b7d80', seg: 40 }
    )
    k.lathe(
      'paint',
      [
        [rim - 0.07, w / 2],
        [rim - 0.03, w / 2 - 0.06],
        [rim - 0.03, -w / 2 + 0.06],
        [rim - 0.07, -w / 2],
      ],
      [0, 0, 0],
      { color: '#6a6c6f', seg: 40 }
    )
    for (const e of [1, -1])
      k.torus('paint', rim - 0.05, 0.028, [0, (e * w) / 2, 0], {
        rot: [PI / 2, 0, 0],
        color: '#a2a4a6',
        seg: 32,
      })
    k.around(24, () =>
      block(k, 'paint', [0.032, w * 0.92, 0.02], [r - 0.016, 0, 0], { color: '#97999b' })
    )
    // Fine spokes to a small hub, in a cone, so the wheel looks open.
    const y = s * w * 0.32
    k.around(12, () =>
      rod(k, 'metal', [0.05, y - s * 0.12, 0], [rim - 0.05, y, 0], 0.008, { color: TONE.silver })
    )
    k.cyl('metal', 0.11, 0.13, w * 0.72, [0, -s * w * 0.12, 0], { color: TONE.darkGrey, seg: 20 })
    k.cyl('metal', 0.06, 0.06, 0.06, [0, y - s * 0.03, 0], { color: TONE.steel, seg: 14 })
  })
  rod(k, 'metal', [0, r, -s * w * 0.3], [0, r, -s * 0.5], 0.07, { color: TONE.steel })
}

// Sierra Space's LIFE, at the size of the full-scale shells it has burst on the ground:
// 27 ft (8.2 m) across and 20.5 ft (6.25 m) tall, three floors, woven Vectran straps in a
// basket weave, with the square plate where a window goes. Sierra has not published how
// it would stand on the Moon, so the legs, the lock and the stair are this scene's own,
// after the upright modules NASA draws.
export function life(k: Kit) {
  const floor = 2.35
  const tall = 6.25
  const R = 4
  const lock = 1.5
  // The rigid lock under the shell: a ribbed drum with the door on its front.
  k.lathe(
    'paint',
    [
      [lock * 0.72, 0.62],
      [lock * 1.04, 0.74],
      [lock, 0.8],
      [lock, floor - 0.16],
      [lock * 1.24, floor - 0.06],
      [lock * 1.26, floor + 0.12],
      [lock * 0.7, floor + 0.14],
    ],
    [0, 0, 0],
    { seg: 44, color: '#c6c8c7' }
  )
  band(k, lock * 1.04, 0.72, 0.09, 0.05, { color: TONE.darkGrey })
  band(k, lock * 1.26, floor + 0.04, 0.12, 0.05, { color: TONE.steel })
  k.cyl('foil', lock * 0.9, lock * 0.66, 0.16, [0, 0.58, 0], { color: TONE.blackFoil, seg: 40 })
  k.around(12, () =>
    block(k, 'metal', [0.04, floor - 1, 0.05], [lock + 0.014, (floor + 0.7) / 2, 0], {
      color: TONE.grey,
    })
  )
  k.at([lock + 0.04, 0, 0], FORE, () => {
    k.at([0, 1.52, 0], [0, 0, 0], () => hatch(k, 0.92, 1.36))
    k.at([0, 0, 0.1], [0, 0, 0], () => stair(k, 0.96, 0.76))
  })
  // Six legs from the ring the shell is strapped to.
  k.around(6, () => jack(k, 3.5, 0, 2.08, [lock * 1.2, floor - 0.04, 0], 0.1), PI / 6)
  k.around(
    6,
    () =>
      k.beam('metal', [lock * 1.2, floor, 0], [2.7, floor + 0.34, 0], 0.16, 0.1, {
        color: TONE.steel,
      }),
    PI / 6
  )

  // The shell itself.
  k.at([0, floor + 0.08, 0], [0, 0, 0], () =>
    quilt(k, drum(R, tall, lock * 1.2, 1.35, 3), 24, 9, 0.1, {
      color: '#cbc7b9',
      web: '#9a9483',
      strap: 0.035,
    })
  )
  // Window plates, two on each of the upper floors, and the plain covers over the rest.
  for (const [a, y, open] of [
    [0.36, 7.0, 1],
    [-0.36, 7.0, 1],
    [0.36, 4.85, 1],
    [-0.36, 4.85, 0],
    [2.3, 5.9, 0],
    [-2.3, 5.9, 0],
  ])
    k.at([0, y, 0], [0, a, 0], () =>
      k.at([R + 0.06, 0, 0], FORE, () => {
        k.plate('metal', roundRect(1.22, 1.22, 0.16), 0.08, [0, 0, 0], { color: TONE.silver })
        if (!open) {
          k.plate('paint', roundRect(0.98, 0.98, 0.1), 0.05, [0, 0, 0.05])
          return
        }
        k.plate('metal', roundRect(0.92, 0.92, 0.2), 0.05, [0, 0, 0.05], { color: TONE.darkGrey })
        k.plate('gloss', roundRect(0.74, 0.74, 0.16), 0.04, [0, 0, 0.07], { color: '#11161d' })
      })
    )

  // The top bulkhead: the docking ring it flew on, its cover, and the masts round it.
  const top = floor + 0.08 + tall
  k.lathe(
    'metal',
    [
      [1.62, top - 0.24],
      [1.6, top + 0.04],
      [1.28, top + 0.16],
      [1.24, top + 0.36],
      [1.06, top + 0.4],
      [1.02, top + 0.28],
      [0.001, top + 0.34],
    ],
    [0, 0, 0],
    { color: '#8b8f92', seg: 44 }
  )
  k.around(12, () =>
    block(k, 'metal', [0.12, 0.09, 0.1], [1.42, top + 0.14, 0], { color: TONE.darkGrey })
  )
  k.around(
    3,
    () => {
      rod(k, 'metal', [1.46, top, 0], [1.46, top + 1.5, 0], 0.026, { color: TONE.silver })
      k.cyl('paint', 0.05, 0.05, 0.24, [1.46, top + 1.58, 0], { seg: 10 })
    },
    0.5
  )
  k.at([-0.5, top + 0.3, 0.5], [0, -0.9, 0], () => {
    k.cyl('metal', 0.06, 0.08, 0.5, [0, 0.25, 0], { color: TONE.darkGrey, seg: 14 })
    k.dish('metal', 0.44, 0.14, [0.05, 0.54, 0], {
      rot: [0, 0, -1.2],
      color: TONE.offWhite,
      back: TONE.darkGrey,
    })
  })
  // The ladder up the back, held off the fabric.
  k.at([0, 0, 0], [0, PI, 0], () => {
    const x = R + 0.34
    k.sides((s) => {
      k.path(
        'metal',
        [
          [x - 0.1, 0.9, s * 0.2],
          [x, 2.9, s * 0.2],
          [x, 7.2, s * 0.2],
          [x - 0.9, 8.6, s * 0.2],
          [1.6, top + 0.12, s * 0.2],
        ],
        0.022,
        { color: TONE.steel, seg: 30 }
      )
    })
    for (let y = 1.2; y < 7.2; y += 0.34)
      rod(
        k,
        'metal',
        [x - (y < 2.9 ? (2.9 - y) * 0.05 : 0), y, -0.2],
        [x - (y < 2.9 ? (2.9 - y) * 0.05 : 0), y, 0.2],
        0.014,
        {
          color: TONE.steel,
        }
      )
  })
  // Power comes in on a cable, as it does to the modules next door.
  k.path(
    'rubber',
    [
      [-1.3, 1.5, 0.7],
      [-1.9, 0.5, 1.2],
      [-2.6, 0.05, 2.1],
      [-3.6, 0.05, 2.9],
      [-4.6, 0.05, 2.7],
    ],
    0.045,
    { color: '#c0901c', seg: 30, tight: 0.5 }
  )
}

// Blue Alchemist, Blue Origin's solar-cell factory that drives. Blue Origin's own render:
// a tall white body on jointed legs with wheels, split up the back by a slot where the
// gold reactor column hangs; a thin mast twice the body's height with two yellow stays;
// and, coming out from under the slot, a long upright fence of dark blue panels standing
// on the ground. No size is published: the body is taken as 6 m long and the rest is
// measured against it. How it takes up soil is not shown, so nothing here claims to.
export function blueAlchemist(k: Kit) {
  const x0 = 3.0 // back wall
  const x1 = 8.8 // front wall
  const mid = (x0 + x1) / 2
  const len = x1 - x0
  const lo = 3.35
  const hi = 6.2

  // Two side bodies with the slot between them, closed in front.
  k.sides((s) => {
    const z = s * 1.24
    k.box('paint', [len, hi - lo, 1.16], [mid, (lo + hi) / 2, z], {
      color: s < 0 ? TONE.white : '#8f9194',
      chamfer: 0.05,
    })
    // Radiator slats over the outside and the back of each.
    for (let i = 0; i < 9; i++) {
      const y = lo + 0.2 + i * 0.305
      k.at([mid, y, s * 1.83], [s * 0.16, 0, 0], () =>
        k.box('paint', [len - 0.24, 0.27, 0.025], [0, 0, 0], {
          color: i % 3 ? '#cfd1d0' : TONE.offWhite,
          chamfer: 0.006,
        })
      )
      k.at([x0 - 0.02, y, z], [0, 0, 0.14], () =>
        k.box('paint', [0.025, 0.27, 1.0], [0, 0, 0], {
          color: s < 0 ? TONE.white : '#7d8084',
          chamfer: 0.006,
        })
      )
      k.at([x1 + 0.02, y, z], [0, 0, -0.14], () =>
        k.box('paint', [0.025, 0.27, 1.0], [0, 0, 0], {
          color: i % 2 ? TONE.white : TONE.offWhite,
          chamfer: 0.006,
        })
      )
    }
    for (const x of [x0 + 0.03, mid - 1, mid + 1, x1 - 0.03])
      k.box('metal', [0.07, hi - lo + 0.04, 0.06], [x, (lo + hi) / 2, s * 1.86], {
        color: TONE.steel,
      })
  })
  k.box('paint', [0.5, hi - lo - 0.3, 1.36], [x1 - 0.32, (lo + hi) / 2, 0], {
    color: TONE.offWhite,
  })
  for (const y of [4.1, 4.9, 5.6])
    k.box('paint', [0.06, 0.56, 1.1], [x1 - 0.05, y, 0], { color: TONE.white })
  k.box('metal', [len + 0.1, 0.12, 3.7], [mid, hi + 0.03, 0], { color: TONE.offWhite })
  k.box('metal', [len - 0.2, 0.05, 3.3], [mid, hi + 0.11, 0], { color: TONE.grey })
  k.box('metal', [len + 0.06, 0.26, 3.6], [mid, lo - 0.1, 0], { color: TONE.darkGrey })
  for (const x of [x0 + 0.4, mid, x1 - 0.4])
    k.box('metal', [0.16, 0.34, 3.2], [x, lo - 0.36, 0], { color: TONE.steel })
  k.sides((s) => k.box('metal', [len, 0.3, 0.16], [mid, lo - 0.36, s * 1.4], { color: TONE.steel }))

  // Inside the slot: gold-lined walls, the furnace column, the white caster under it.
  k.box('foil', [0.04, hi - lo - 0.2, 1.3], [x0 + 2.2, (lo + hi) / 2, 0], { color: TONE.copper })
  k.sides((s) => {
    k.box('foil', [2.2, hi - lo - 0.2, 0.03], [x0 + 1.1, (lo + hi) / 2, s * 0.65], {
      color: TONE.gold,
    })
    for (const y of [3.9, 4.7, 5.5])
      k.box('metal', [2.0, 0.05, 0.05], [x0 + 1.05, y, s * 0.62], { color: TONE.steel })
    k.beam('paint', [x0 + 0.05, lo - 0.1, s * 0.62], [x0 + 0.05, hi - 0.1, s * 0.62], 0.07, 0.07, {
      color: '#9a7a1c',
    })
  })
  const cx = x0 + 0.55
  k.cyl('metal', 0.3, 0.3, 0.16, [cx, 6.05, 0], { color: TONE.offWhite })
  k.lathe(
    'foil',
    [
      [0.18, 4.86],
      [0.26, 4.96],
      [0.26, 5.72],
      [0.2, 5.98],
    ],
    [cx, 0, 0],
    { color: TONE.gold }
  )
  for (const y of [5.05, 5.25, 5.45, 5.65])
    band(k, 0.26, y, 0.05, 0.03, { color: TONE.copper, seg: 24 }, [cx, 0, 0])
  for (let i = 0; i < 4; i++) {
    const a = PI / 4 + (i * PI) / 2
    rod(
      k,
      'metal',
      [cx + Math.cos(a) * 0.36, 4.8, Math.sin(a) * 0.36],
      [cx + Math.cos(a) * 0.36, 6.0, Math.sin(a) * 0.36],
      0.025,
      { color: TONE.steel }
    )
  }
  k.box('metal', [0.62, 0.1, 0.62], [cx, 4.8, 0], { color: TONE.grey })
  for (let i = 0; i < 6; i++) {
    const w = 0.44 - (i % 2) * 0.05
    k.cyl('paint', w / 2, w / 2, 0.29, [cx, 4.6 - i * 0.31, 0], {
      color: i % 2 ? TONE.offWhite : TONE.white,
      seg: 28,
    })
    k.cyl('metal', w / 2 + 0.03, w / 2 + 0.03, 0.03, [cx, 4.45 - i * 0.31, 0], {
      color: TONE.darkGrey,
      seg: 28,
    })
  }
  k.box('paint', [0.7, 0.34, 0.42], [cx, 2.72, 0], { color: TONE.darkGrey })

  // Two struts down the middle to the shoe that guides each new panel into line.
  for (const x of [x0 + 0.9, x0 + 1.5])
    k.sides((s) =>
      k.tube('paint', [x, lo - 0.2, -0.62 + s * 0.12], [x, 0.24, -0.62 + s * 0.12], 0.06, {
        color: TONE.offWhite,
      })
    )
  k.box('metal', [1.7, 0.16, 0.5], [x0 + 1.1, 0.16, -0.62], { color: TONE.steel })
  k.sides((s) =>
    k.box('metal', [2.6, 0.3, 0.05], [x0 - 0.5, 0.24, s * 0.16], { color: TONE.silver })
  )
  k.beam('metal', [x0 + 0.6, 0.24, -0.4], [x0 + 0.6, 0.3, -0.12], 0.3, 0.1, { color: TONE.steel })

  // Four jointed legs, white thighs, blue drive units, dark wheels.
  k.sides((s) => {
    for (const [x, lean] of [
      [x0 + 0.5, -0.9],
      [x1 - 0.5, 0.9],
    ]) {
      const hip: V3 = [x, lo - 0.3, s * 1.62]
      const knee: V3 = [x + lean * 0.55, 2.2, s * 2.75]
      const ankle: V3 = [x + lean * 0.9, 1.14, s * 3.05]
      k.cyl('metal', 0.24, 0.24, 0.42, hip, { rot: [0, 0, PI / 2], color: TONE.darkGrey })
      k.beam('paint', hip, knee, 0.42, 0.3)
      k.beam(
        'paint',
        [hip[0], hip[1] - 0.26, hip[2] + s * 0.1],
        [knee[0], knee[1] - 0.16, knee[2]],
        0.12,
        0.12,
        { color: TONE.grey }
      )
      k.cyl('metal', 0.19, 0.19, 0.48, knee, { rot: [0, 0, PI / 2], color: TONE.darkGrey })
      k.beam('paint', knee, ankle, 0.34, 0.24)
      k.cyl('paint', 0.16, 0.18, 0.44, [ankle[0], 1.12, ankle[2]], { color: '#2a3c86' })
      k.box('metal', [0.24, 0.34, 0.14], [ankle[0], 0.8, ankle[2] + s * 0.2], {
        color: TONE.darkGrey,
      })
      k.box('metal', [0.16, 0.7, 0.08], [ankle[0], 0.68, ankle[2] - s * 0.24], {
        color: TONE.steel,
      })
      k.box('metal', [0.16, 0.1, 0.5], [ankle[0], 1.0, ankle[2]], { color: TONE.steel })
      k.wheel(ankle[0], ankle[2], 0.52, 0.36, {
        spokes: 8,
        color: '#5d6064',
        spoke: TONE.grey,
        grousers: 24,
        grouserH: 0.035,
      })
      k.path(
        'rubber',
        [
          [x, lo - 0.2, s * 1.7],
          [x + lean * 0.3, 2.62, s * 2.3],
          [knee[0] - lean * 0.2, 2.3, knee[2]],
          [ankle[0] - lean * 0.2, 1.3, ankle[2]],
        ],
        0.024
      )
    }
  })

  // The mast at the back corner, its winch, and the stays down to the far side.
  const m: V3 = [x0 + 0.25, hi + 0.1, -1.7]
  const top = 16.2
  k.cyl('paint', 0.05, 0.085, top - m[1], [m[0], (top + m[1]) / 2, m[2]], { seg: 16 })
  k.cyl('metal', 0.14, 0.17, 0.36, [m[0], m[1] + 0.16, m[2]], { color: TONE.steel })
  for (const y of [8.2, 10.4, 12.6, 14.6])
    k.cyl('metal', 0.1, 0.1, 0.07, [m[0], y, m[2]], { color: TONE.silver, seg: 14 })
  k.box('paint', [0.16, 1.3, 0.16], [m[0], top - 0.9, m[2] + 0.13], { color: TONE.grey })
  k.cyl('metal', 0.15, 0.15, 0.07, [m[0], top - 0.05, m[2] + 0.12], {
    rot: [0, 0, PI / 2],
    color: TONE.steel,
    seg: 20,
  })
  k.sides((s) =>
    k.tube(
      'paint',
      [m[0] + s * 0.05, top - 0.04, m[2] + 0.2],
      [m[0] + 0.1 + s * 0.22, hi + 0.16, 1.45],
      0.02,
      { color: TONE.yellow, seg: 8 }
    )
  )
  k.box('metal', [0.7, 0.3, 0.42], [m[0] + 0.15, hi + 0.24, 1.45], { color: TONE.darkGrey })
  k.cyl('metal', 0.14, 0.14, 0.5, [m[0] + 0.15, hi + 0.42, 1.45], {
    rot: [0, 0, PI / 2],
    color: TONE.steel,
  })
  k.box('paint', [0.8, 0.4, 0.9], [mid + 1.4, hi + 0.3, -0.8], { color: TONE.offWhite })
  k.box('foil', [1.3, 0.3, 0.8], [mid + 0.2, hi + 0.26, 0.9], { color: TONE.silver, chamfer: 0.05 })
  k.dish('metal', 0.34, 0.1, [x1 - 0.7, hi + 0.62, 1.1], {
    rot: [0.3, 0, -1.1],
    color: TONE.offWhite,
  })
  k.cyl('metal', 0.05, 0.07, 0.5, [x1 - 0.76, hi + 0.36, 1.1], { color: TONE.darkGrey, seg: 12 })

  // The fence. Panels a metre wide and 2.4 m tall, each ruled across by its cell strings.
  const w = 1.02
  const h = 2.4
  const n = 12
  for (let i = 0; i < n; i++) {
    const x = x0 - 0.35 - w / 2 - i * w
    k.box('paint', [w - 0.012, h, 0.1], [x, h / 2 - 0.02, 0], { color: '#a9abad', chamfer: 0.008 })
    k.sides((s) => {
      k.at([x, h / 2, s * 0.052], [0, s > 0 ? 0 : PI, 0], () => {
        const c = shade('#1a2064', 0.86 + 0.3 * chance(i + (s > 0 ? 0 : 40)))
        const e = w / 2 - 0.018
        k.trapezoid(
          'cells',
          [-e, h / 2 - 0.03],
          [e, h / 2 - 0.03],
          [e, -h / 2 + 0.02],
          [-e, -h / 2 + 0.02],
          0,
          { color: c, dust: 0.5 }
        )
        const lines: [V3, V3, V3, V3][] = []
        for (let j = 1; j < 22; j++) {
          const y = -h / 2 + (j * h) / 22
          lines.push([
            [-e, y - 0.005, 0.003],
            [e, y - 0.005, 0.003],
            [e, y + 0.005, 0.003],
            [-e, y + 0.005, 0.003],
          ])
        }
        patches(k, 'metal', lines, { color: '#7f86a8', dust: 0.3 })
      })
    })
  }
  k.box('paint', [0.09, h + 0.04, 0.14], [x0 - 0.35 - n * w - 0.045, h / 2, 0], {
    color: '#b4b6b8',
  })
}

// Sierra Space's carbothermal oxygen plant, as NASA photographed its parts at Johnson in
// 2025: a big oval mirror, black behind, on a geared aluminium yoke that stands on a flat
// metal table; a black box beam from the mirror's head to a second mirror that turns the
// sunlight straight down into a round port in the table. The reactor hangs under the port
// with its copper gas lines. No sizes are published, and the feed and gas gear at the two
// ends is the plainest arrangement of what NASA lists: a hopper, an auger, bottles, lines.
export function carbothermal(k: Kit) {
  const top = 1.62 // the table's upper face
  const port: V3 = [0.75, top, 0]

  // The skid: aluminium extrusion, feet, a deck plate at each end.
  k.sides((s) => {
    k.box('metal', [7.9, 0.16, 0.16], [0, 0.32, s * 0.98], { color: TONE.aluminium })
    for (const x of [-3.7, -1.9, 0, 1.9, 3.7]) {
      k.cyl('metal', 0.045, 0.045, 0.24, [x, 0.16, s * 0.98], { color: TONE.silver, seg: 12 })
      k.lathe(
        'metal',
        [
          [0.17, 0],
          [0.17, 0.02],
          [0.06, 0.07],
        ],
        [x, 0, s * 0.98],
        { color: TONE.steel, seg: 18 }
      )
    }
    for (const x of [-2.1, -0.4, 1.9]) {
      k.box('metal', [0.12, top - 0.52, 0.12], [x, (top + 0.24) / 2, s * 0.92], {
        color: TONE.aluminium,
      })
      k.box('metal', [0.22, 0.03, 0.22], [x, top - 0.18, s * 0.92], { color: TONE.steel })
    }
    k.beam('metal', [-2.05, 0.42, s * 0.92], [-0.45, top - 0.24, s * 0.92], 0.07, 0.07, {
      color: TONE.steel,
    })
    k.beam('metal', [1.85, 0.42, s * 0.92], [-0.35, top - 0.24, s * 0.92], 0.07, 0.07, {
      color: TONE.steel,
    })
  })
  for (const x of [-3.8, -2.2, -0.4, 1.0, 2.1, 3.8])
    k.box('metal', [0.12, 0.12, 1.86], [x, 0.32, 0], { color: TONE.aluminium })
  k.box('metal', [1.7, 0.03, 1.94], [-3.02, 0.415, 0], { color: '#8b8e92' })
  k.box('metal', [1.74, 0.03, 1.94], [2.98, 0.415, 0], { color: '#8b8e92' })

  // The table: a thick slab, ribbed under, with the port let into it.
  k.box('metal', [4.4, 0.16, 2.1], [-0.1, top - 0.08, 0], { color: '#b4b7ba', chamfer: 0.015 })
  k.box('metal', [4.0, 0.12, 1.7], [-0.1, top - 0.2, 0], { color: '#6d7074' })
  for (let i = 0; i < 9; i++)
    k.sides((s) =>
      block(k, 'metal', [0.05, 0.012, 0.05], [-2.1 + i * 0.5, top + 0.004, s * 0.95], {
        color: TONE.darkGrey,
      })
    )
  k.lathe(
    'metal',
    [
      [0.62, 0],
      [0.62, 0.05],
      [0.56, 0.07],
      [0.43, 0.07],
      [0.36, 0.03],
      [0.3, -0.06],
      [0.26, -0.06],
    ],
    port,
    { color: '#c2c5c8', seg: 48 }
  )
  k.cyl('gloss', 0.27, 0.27, 0.01, [port[0], top + 0.008, 0], { color: '#050506', seg: 36 })
  k.lathe(
    'foil',
    [
      [0.26, 0.015],
      [0.2, 0.02],
    ],
    port,
    { color: '#d6702a', seg: 36 }
  )
  k.at(port, [0, 0, 0], () =>
    k.around(10, () => {
      k.box('metal', [0.17, 0.022, 0.03], [0.5, 0.078, 0], { color: TONE.steel })
      k.cyl('metal', 0.02, 0.02, 0.035, [0.585, 0.07, 0.07], { color: TONE.darkGrey, seg: 6 })
    })
  )

  // The mirror. Its middle, the way it faces, and the head it throws the light to.
  const c: V3 = [-1.42, top + 1.82, 0]
  const head: V3 = [port[0], top + 4.15, 0]
  const out = Math.atan2(head[1] - c[1], head[0] - c[0])
  k.at(c, [0, 0, out / 2], () => {
    // Local +X is the way the mirror faces; long axis up.
    const oval = (a: number, b: number): [number, number][] =>
      steps(47, 0, 1).map((t) => [
        Math.cos(t * PI * 2 * (47 / 48)) * b,
        Math.sin(t * PI * 2 * (47 / 48)) * a,
      ])
    k.at([0, 0, 0], FORE, () => {
      k.plate('paint', oval(1.5, 1.06), 0.1, [0, 0, -0.07], { color: '#141518', bevel: 0.03 })
      k.plate('metal', oval(1.5, 1.06), 0.02, [0, 0, 0], { color: TONE.silver, bevel: 0.004 })
      // The glass is a solid pane standing proud of the plate: a bare skin this close to
      // another surface flickers against it from across the base. A mirror is the color of
      // what it faces, and here that is mostly black sky.
      k.plate('gloss', oval(1.46, 1.02), 0.05, [0, 0, 0.03], {
        color: '#1c2731',
        dust: 0,
        bevel: 0.01,
      })
      // Behind: a rib frame down to the trunnions.
      k.box('metal', [0.24, 2.3, 0.12], [0, -0.05, -0.17], { color: TONE.darkGrey })
      for (const y of [-0.75, 0, 0.75])
        k.box('paint', [1.5 - Math.abs(y) * 0.5, 0.1, 0.08], [0, y, -0.15], { color: TONE.black })
    })
  })

  // The yoke under it: two cheeks with a round boss, a toothed quadrant, a motor.
  const foot = -1.62
  const boss: V3 = [foot + 0.1, top + 0.5, 0]
  k.box('metal', [0.72, 0.05, 1.1], [foot, top + 0.025, 0], { color: TONE.silver })
  k.sides((s) => {
    k.plate(
      'metal',
      [
        [-0.32, 0],
        [0.3, 0],
        [0.34, 0.06],
        [0.24, 0.62],
        [0.12, 0.72],
        [-0.06, 0.72],
        [-0.18, 0.62],
      ],
      0.09,
      [foot + 0.05, top + 0.04, s * 0.36],
      {
        color: TONE.aluminium,
        holes: [
          [
            [-0.12, 0.1],
            [0.14, 0.1],
            [0.08, 0.28],
            [-0.09, 0.28],
          ],
        ],
      }
    )
    k.cyl('metal', 0.23, 0.23, 0.13, [boss[0], boss[1], s * 0.36], {
      rot: [PI / 2, 0, 0],
      color: TONE.silver,
      seg: 32,
    })
    k.cyl('metal', 0.13, 0.13, 0.17, [boss[0], boss[1], s * 0.38], {
      rot: [PI / 2, 0, 0],
      color: TONE.darkGrey,
      seg: 24,
    })
    k.beam('metal', [boss[0], boss[1], s * 0.2], [c[0] - 0.12, c[1] - 0.72, s * 0.14], 0.2, 0.1, {
      color: TONE.aluminium,
    })
    for (let i = 0; i < 4; i++)
      k.cyl('metal', 0.02, 0.02, 0.03, [foot - 0.28 + i * 0.19, top + 0.06, s * 0.48], {
        color: TONE.darkGrey,
        seg: 6,
      })
  })
  k.cyl('metal', 0.09, 0.09, 0.8, boss, { rot: [PI / 2, 0, 0], color: TONE.steel })
  quadrant(k, [boss[0], boss[1], 0.1], 0.5, 0.05, -2.6, -0.5, TONE.silver)
  k.cyl('metal', 0.1, 0.1, 0.4, [foot - 0.42, top + 0.2, 0.22], {
    rot: [PI / 2, 0, 0],
    color: TONE.darkGrey,
  })
  k.box('metal', [0.26, 0.2, 0.2], [foot - 0.42, top + 0.12, -0.1], { color: TONE.steel })

  // The black beam from the mirror's head, and the small mirror that turns the light down.
  const crown: V3 = [c[0] - Math.sin(out / 2) * 1.52, c[1] + Math.cos(out / 2) * 1.52, 0]
  const back: V3 = [crown[0] - 0.12, crown[1] + 0.12, 0]
  k.sides((s) =>
    k.box('metal', [0.34, 0.34, 0.05], [crown[0], crown[1] + 0.02, s * 0.2], { color: TONE.silver })
  )
  quadrant(k, [back[0] - 0.02, back[1] + 0.08, -0.3], 0.36, 0.05, 0.4, 3.4, '#2b2d31')
  k.cyl('metal', 0.08, 0.08, 0.7, [back[0], back[1] + 0.06, -0.06], {
    rot: [PI / 2, 0, 0],
    color: TONE.darkGrey,
  })
  const far: V3 = [head[0] - 0.1, head[1] + 0.34, 0]
  k.beam('paint', [back[0], back[1] + 0.06, 0], far, 0.3, 0.26, { color: '#17181b' })
  k.beam(
    'metal',
    [back[0] + 0.1, back[1] + 0.24, 0],
    [back[0] + 0.7, back[1] + 0.24, 0],
    0.2,
    0.03,
    { color: TONE.silver }
  )
  k.cyl('metal', 0.1, 0.1, 0.44, far, { rot: [PI / 2, 0, 0], color: TONE.steel })
  // It faces half way between where the light comes from and straight down.
  k.at(head, [0, 0, Math.atan2(-1 - Math.sin(out), -Math.cos(out))], () => {
    k.cyl('paint', 0.42, 0.42, 0.06, [-0.03, 0, 0], { rot: LAID, color: '#141518', seg: 40 })
    k.cyl('gloss', 0.395, 0.395, 0.012, [0.008, 0, 0], {
      rot: LAID,
      color: '#9fc0e0',
      dust: 0,
      seg: 40,
    })
    k.box('metal', [0.2, 0.2, 0.3], [-0.16, 0, 0], { color: TONE.steel })
  })
  k.path(
    'rubber',
    [
      [back[0], back[1], 0.16],
      [back[0] - 0.42, back[1] - 0.5, 0.24],
      [c[0] - 0.5, c[1] - 0.4, 0.22],
      [foot - 0.36, top + 0.7, 0.24],
      [foot - 0.5, top + 0.02, 0.4],
      [foot - 0.7, top - 0.3, 0.6],
    ],
    0.02
  )

  // The reactor, hung under the port: flanged steel vessel, ring main, coiled copper.
  const [rx] = port
  k.lathe(
    'metal',
    [
      [0.14, 0.44],
      [0.3, 0.5],
      [0.42, 0.62],
      [0.42, 0.98],
      [0.5, 0.99],
      [0.5, 1.05],
      [0.43, 1.06],
      [0.43, 1.3],
      [0.52, 1.31],
      [0.52, 1.4],
    ],
    [rx, 0, 0],
    { color: '#9ea2a6', seg: 44 }
  )
  k.at([rx, 0, 0], [0, 0, 0], () => {
    k.around(12, () => {
      k.cyl('metal', 0.022, 0.022, 0.12, [0.465, 1.02, 0], { color: TONE.darkGrey, seg: 6 })
      k.cyl('metal', 0.022, 0.022, 0.1, [0.48, 1.33, 0], { color: TONE.darkGrey, seg: 6 })
    })
    for (const y of [0.68, 0.76, 0.84, 0.92])
      k.torus('metal', 0.44, 0.018, [0, y, 0], { rot: [PI / 2, 0, 0], color: TONE.copper, seg: 32 })
    k.torus('metal', 0.6, 0.02, [0, 1.18, 0], { rot: [PI / 2, 0, 0], color: TONE.copper, seg: 36 })
    k.around(5, () =>
      k.tube('metal', [0.6, 1.18, 0], [0.42, 1.18, 0], 0.016, { color: TONE.copper, seg: 8 })
    )
  })
  k.cyl('metal', 0.1, 0.1, 0.2, [rx, 0.44, 0], { color: TONE.darkGrey })
  k.box('metal', [0.5, 0.1, 0.4], [rx + 0.1, 0.4, 0], { color: TONE.steel })

  // Feed end: a hopper on a frame, a screw rising from its foot to the reactor's neck.
  const hx = 3.05
  hopper(k, [hx, 0, 0], 0.74, 0.17, 2.02, 1.66, 0.98)
  for (const [x, z] of [
    [0.62, 0.62],
    [-0.62, 0.62],
    [0.62, -0.62],
    [-0.62, -0.62],
  ]) {
    k.tube('metal', [hx + x * 1.1, 1.72, z * 1.1], [hx + x * 1.1, 0.42, z * 1.1], 0.04, {
      color: TONE.aluminium,
      seg: 10,
    })
    k.box('metal', [0.16, 0.03, 0.16], [hx + x * 1.1, 0.44, z * 1.1], { color: TONE.steel })
  }
  k.tube('metal', [hx + 0.35, 0.72, 0], [rx + 0.36, 1.2, 0], 0.13, { color: TONE.silver, seg: 24 })
  k.cyl('metal', 0.17, 0.17, 0.3, [hx, 0.92, 0], { color: TONE.steel })
  k.tube('metal', [hx + 0.35, 0.72, 0], [hx + 0.72, 0.65, 0], 0.11, {
    color: TONE.darkGrey,
    seg: 18,
  })
  for (const t of [0.12, 0.5, 0.9]) {
    const a: V3 = [hx + 0.35 + (rx - hx) * t, 0.72 + 0.48 * t, 0]
    k.tube('metal', a, [a[0] - 0.05, a[1] + 0.01, 0], 0.17, { color: TONE.grey, seg: 20 })
  }

  // Gas end: a rack of bottles, valves and gauges, the electronics, and a radiator.
  const gx = -3.02
  for (const [i, z] of [-0.66, -0.22, 0.22, 0.66].entries()) {
    const tone = ['#c9cbca', '#8c9094', '#c9cbca', '#6b7a5e'][i]
    k.lathe(
      'paint',
      [
        [0.15, 0.43],
        [0.18, 0.47],
        [0.18, 1.5],
        [0.12, 1.66],
        [0.05, 1.72],
        [0.05, 1.8],
      ],
      [gx - 0.42, 0, z],
      { color: tone, seg: 28 }
    )
    k.cyl('metal', 0.05, 0.05, 0.12, [gx - 0.42, 1.84, z], { color: TONE.gold, seg: 12 })
    k.path(
      'metal',
      [
        [gx - 0.42, 1.9, z],
        [gx - 0.3, 1.98, z],
        [gx - 0.08, 1.86, z * 0.8],
        [gx - 0.02, 1.5, z * 0.7],
      ],
      0.012,
      { color: TONE.copper, seg: 12 }
    )
  }
  for (const y of [0.8, 1.35])
    k.box('metal', [0.06, 0.07, 1.9], [gx - 0.2, y, 0], { color: TONE.steel })
  k.sides((s) =>
    k.box('metal', [0.07, 1.3, 0.07], [gx - 0.2, 1.05, s * 0.95], { color: TONE.aluminium })
  )
  k.box('paint', [0.5, 0.96, 1.5], [gx + 0.32, 0.92, 0], { color: TONE.offWhite })
  k.box('metal', [0.03, 0.34, 1.3], [gx + 0.02, 1.2, 0], { color: TONE.grey })
  for (const z of [-0.42, -0.14, 0.14, 0.42])
    k.cyl('gloss', 0.055, 0.055, 0.03, [gx - 0.01, 1.24, z], {
      rot: LAID,
      color: TONE.offWhite,
      seg: 18,
    })
  k.sides((s) => {
    k.path(
      'metal',
      [
        [gx + 0.5, 1.1, s * 0.5],
        [-1.9, 1.1, s * 0.7],
        [-0.9, 1.14, s * 0.62],
        [rx - 0.7, 1.18, s * 0.42],
        [rx - 0.42, 1.18, s * 0.42],
      ],
      0.018,
      { color: TONE.copper, seg: 26 }
    )
    k.path(
      'metal',
      [
        [gx + 0.5, 0.8, s * 0.3],
        [-1.6, 0.74, s * 0.36],
        [-0.5, 0.72, s * 0.3],
        [rx - 0.42, 0.72, s * 0.12],
      ],
      0.022,
      { color: TONE.steel, seg: 22 }
    )
  })
  k.at([gx + 0.33, 1.42, 0], [0, 0, 0], () => {
    for (let i = 0; i < 9; i++)
      block(k, 'metal', [0.42, 0.22, 0.02], [0, 0.1, -0.6 + i * 0.15], { color: TONE.aluminium })
  })
}

// A gear quadrant standing in the x-y plane: plate, rim and teeth between two angles.
function quadrant(k: Kit, at: V3, r: number, t: number, from: number, to: number, color: string) {
  k.at(at, [0, 0, 0], () => {
    const rim = steps(16, from, to).map((a): [number, number] => [Math.cos(a) * r, Math.sin(a) * r])
    k.plate('metal', [[0, 0], ...rim], t, [0, 0, 0], { color, bevel: 0.004 })
    const n = Math.round(((to - from) * r) / 0.045)
    for (const a of steps(n, from, to))
      block(
        k,
        'metal',
        [0.03, 0.02, t],
        [Math.cos(a) * (r + 0.012), Math.sin(a) * (r + 0.012), 0],
        { rot: [0, 0, a], color }
      )
  })
}

// A square hopper: open rim, straight lip, four sloped sides, and the soil in it.
function hopper(
  k: Kit,
  at: V3,
  a: number,
  b: number,
  top: number,
  bend: number,
  low: number,
  tone = '#b9bcc0'
) {
  k.at(at, [0, 0, 0], () => {
    const t = 0.03
    const side = (
      w0: number,
      y0: number,
      w1: number,
      y1: number,
      inside: boolean,
      color: string
    ) => {
      const q: [V3, V3, V3, V3][] = []
      const turn = (p: V3, i: number): V3 =>
        i === 0
          ? p
          : i === 1
          ? [p[2], p[1], -p[0]]
          : i === 2
          ? [-p[0], p[1], -p[2]]
          : [-p[2], p[1], p[0]]
      for (let i = 0; i < 4; i++) {
        const c: V3[] = [
          [-w0, y0, w0],
          [w0, y0, w0],
          [w1, y1, w1],
          [-w1, y1, w1],
        ]
        const f = c.map((p) => turn(p, i)) as [V3, V3, V3, V3]
        q.push(inside ? [f[3], f[2], f[1], f[0]] : f)
      }
      patches(k, 'metal', q, { color })
    }
    side(b, low, a, bend, false, tone)
    side(a, bend, a, top, false, shade(tone, 0.93))
    side(b - t, low, a - t, bend, true, '#7d8084')
    side(a - t, bend, a - t, top, true, '#7d8084')
    k.sides((s) => {
      k.box('metal', [a * 2 + 0.08, 0.06, 0.07], [0, top, s * a], { color: TONE.steel })
      k.box('metal', [0.07, 0.06, a * 2 + 0.08], [s * a, top, 0], { color: TONE.steel })
      for (const e of [1, -1])
        rod(k, 'metal', [e * a, bend, s * a], [e * b, low, s * b], 0.018, { color: TONE.steel })
    })
    const y = bend + (top - bend) * 0.35
    skin(
      k,
      'soil',
      (u, v) => [
        (u - 0.5) * 2 * (a - t),
        y + 0.16 * a * Math.sin(u * PI) * Math.sin(v * PI) + 0.02 * Math.sin(u * 23 + v * 17),
        (v - 0.5) * 2 * (a - t),
      ],
      steps(8),
      steps(8),
      { color: '#5b5650' }
    )
  })
}

// LINA, AI SpaceFactory's shelter for NASA's REACT study: a vault printed from regolith
// bound with a polymer. Its picture shows a wide pointed mouth about two astronauts high,
// flat flanks stiffened with cross ribs at the entrance, and a taller ribbed hump behind
// that runs down to the ground; a lattice arm reaches over the crown. Lengths are scaled
// from the astronauts. What the arm stands on is out of the picture, so its foot is plain.
export function lina(k: Kit) {
  // Shifted so that the shelter and its printer are centred together.
  k.at([0, 0, -2.2], [0, 0, 0], () => linaShelter(k))
}

function linaShelter(k: Kit) {
  const front = 5.6
  const step = 2.75 // where the hump begins to rise behind the entrance
  const peak = 0.1
  const tail = -5.5
  const door = 3.65
  const crest = 5.1
  // How pointed the arch is: a sharp mouth, a rounder hump.
  const point = (x: number) =>
    1.62 + 0.5 * THREE.MathUtils.smoothstep((step - x) / (step - peak), 0, 1)
  const p = 1.62
  const height = (x: number) => {
    if (x >= step) return door
    if (x >= peak) {
      return door + (crest - door) * THREE.MathUtils.smoothstep((step - x) / (step - peak), 0, 1)
    }
    return crest * Math.pow(Math.max(1 - Math.pow((peak - x) / (peak - tail), 2.1), 0), 0.78)
  }
  const half = (x: number) => {
    if (x >= peak)
      return (
        3.35 + 0.42 * Math.sin((THREE.MathUtils.clamp((front - x) / (front - peak), 0, 1) * PI) / 2)
      )
    return 0.5 + 3.27 * Math.pow(Math.max(1 - Math.pow((peak - x) / (peak - tail), 2.3), 0), 0.62)
  }
  // The ends of a course at height y: found by walking out from the peak.
  const reach = (y: number, dir: 1 | -1) => {
    let a = peak
    let b = dir > 0 ? step : tail
    if (dir > 0 && y <= door) return front
    for (let i = 0; i < 30; i++) {
      const m = (a + b) / 2
      if (height(m) > y) a = m
      else b = m
    }
    return a
  }
  // Every course is one closed or open loop at its own height, as a printer lays it.
  const course = 0.115
  const wall = (y: number, u: number): V3 => {
    const back = reach(y, -1)
    const fore = reach(y, 1)
    const s = Math.min(Math.abs(u), 1)
    const x = back + ((fore - back) * (1 - Math.cos(PI * s))) / 2
    const q = y / course
    const w = q - Math.floor(q)
    const out = 0.024 * Math.pow(Math.max(4 * w * (1 - w), 0), 0.5) + 0.01 * chance(Math.floor(q))
    const z = half(x) * Math.pow(Math.max(1 - y / Math.max(height(x), 1e-3), 0), 1 / point(x))
    return [
      x - (x < peak ? out * (1 - s) : 0),
      y + 0.004,
      Math.sign(u) * (z + out * Math.min(1, z * 4)),
    ]
  }
  const us = steps(56, -1, 1)
  const rows = (from: number, to: number) => {
    const out: number[] = []
    for (let j = Math.round(from / course); j < Math.round(to / course); j++)
      for (const q of [0.02, 0.5]) out.push((j + q) * course)
    return out.filter((y) => y >= from && y < to - 0.004).concat(to - 0.004)
  }
  const tone = '#67656a'
  // skin() wants (u, v) as (round, up); the courses run round.
  skin(k, 'soil', (u, y) => wall(Math.max(y, 0), u), us, rows(0, door), { color: tone, flip: true })
  skin(
    k,
    'soil',
    (u, y) => wall(Math.min(Math.max(y, door + 0.002), crest - 0.003), u),
    us,
    [door + 0.002, ...rows(door, crest)],
    { color: tone, flip: true }
  )

  // Caps along the ridge, where the last course closes.
  k.box('soil', [front - step + 0.5, 0.05, 0.3], [(front + step) / 2 - 0.25, door - 0.005, 0], {
    color: tone,
  })
  k.sphere('soil', 0.4, [peak, crest - 0.035, 0], { color: tone, scale: [1, 0.13, 0.55], seg: 16 })

  // The lining, and the thick lip of the mouth.
  const thick = 0.24
  const arch = (x: number, s: number, inset: number): V3 => {
    const h = height(Math.max(x, step)) - inset
    const w = half(x) - inset * 1.25
    return [x, h * (1 - Math.pow(Math.abs(s), p)), w * s]
  }
  const across = steps(28, -1, 1)
  skin(k, 'soil', (x, s) => arch(x, s, thick), steps(5, -2.6, front), across, {
    color: '#5a585a',
    flip: true,
  })
  skin(k, 'soil', (q, s) => arch(front + 0.02, s, q), [-0.05, thick], across, { color: '#6c6a6b' })
  skin(
    k,
    'soil',
    (q, s) => {
      const a = arch(-2.6, s, thick)
      return [-2.6, a[1] * q, a[2]]
    },
    [0, 1],
    across,
    { color: '#403f41', flip: true }
  )

  // Cross ribs on both flanks of the entrance: two bays high, two long, one diagonal each.
  const on = (x: number, y: number, z: number): V3 => {
    const w = half(x) * Math.pow(Math.max(1 - y / door, 0), 1 / p)
    return [x, y, z * (w + 0.07)]
  }
  k.sides((s) => {
    const levels = [0.08, 1.72, 3.2]
    const posts = [front - 0.06, 4.2, 2.86]
    const rib = (a: [number, number], b: [number, number], w: number, t: number) => {
      const n = Math.abs(a[1] - b[1]) > 0.3 ? 3 : 1
      for (let i = 0; i < n; i++) {
        const q = (j: number): V3 =>
          on(a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n, s)
        k.beam('soil', q(i), q(i + 1), w, t, { color: '#7d7b7c' })
      }
    }
    for (const y of levels) rib([posts[0], y], [posts[2], y], 0.2, 0.09)
    for (const x of posts)
      for (const i of [0, 1]) rib([x, levels[i]], [x, levels[i + 1]], 0.09, 0.2)
    for (const i of [0, 1])
      for (const j of [0, 1]) rib([posts[i], levels[j + 1]], [posts[i + 1], levels[j]], 0.08, 0.16)
  })
  // Purlins over the crown, where the arm rides.
  for (const x of [front - 0.06, 4.2, 2.86])
    for (let i = 0; i < 8; i++) {
      const at = (q: number): V3 => {
        const y0 = arch(x, -0.29 + 0.58 * q, 0)
        return [y0[0], y0[1] + 0.06, y0[2]]
      }
      k.beam('soil', at(i / 8), at((i + 1) / 8), 0.09, 0.14, { color: '#7d7b7c' })
    }

  // The same arches stand proud inside.
  for (const x of [4.2, 2.86, 1.5, 0.1])
    for (let i = 0; i < 14; i++) {
      const at = (q: number) => arch(x, -0.97 + 1.94 * q, thick + 0.03)
      k.beam('soil', at(i / 14), at((i + 1) / 14), 0.16, 0.1, { color: '#6c6a6b' })
    }

  // The printer: turntable on four feet, lattice boom out and down to the nozzle.
  const post: V3 = [4.1, 0, 7.1]
  const knee: V3 = [4.15, 6.6, 3.7]
  const tip: V3 = [4.05, door + 0.75, 0.45]
  k.at(post, [0, 0, 0], () => {
    k.around(
      4,
      () => {
        k.beam('paint', [0.3, 0.55, 0], [1.25, 0.32, 0], 0.18, 0.16, { color: TONE.offWhite })
        k.tube('metal', [1.25, 0.42, 0], [1.25, 0.05, 0], 0.045, { color: TONE.silver, seg: 10 })
        k.lathe(
          'metal',
          [
            [0.22, 0],
            [0.22, 0.03],
            [0.06, 0.08],
          ],
          [1.25, 0, 0],
          { color: TONE.steel, seg: 20 }
        )
      },
      PI / 4
    )
    k.box('paint', [1.0, 0.5, 1.0], [0, 0.62, 0])
    k.box('foil', [0.7, 0.34, 0.16], [0, 0.66, 0.56], { color: TONE.silver })
    k.cyl('metal', 0.4, 0.44, 0.16, [0, 0.95, 0], { color: TONE.steel, seg: 32 })
    k.cyl('paint', 0.3, 0.34, 0.5, [0, 1.25, 0], { seg: 28 })
    // A tote of feedstock and the hose that carries it up the boom.
    k.cyl('paint', 0.36, 0.36, 0.7, [0.1, 1.05, 0.82], { color: TONE.offWhite, seg: 28 })
    k.lathe(
      'metal',
      [
        [0.36, 0],
        [0.1, 0.24],
      ],
      [0.1, 1.4, 0.82],
      { color: TONE.steel, seg: 28 }
    )
    k.box('metal', [0.6, 0.08, 0.6], [0.1, 0.68, 0.82], { color: TONE.darkGrey })
  })
  lattice(k, [post[0], 1.45, post[2]], [post[0], 6.5, post[2]], 0.3, 7)
  lattice(k, [post[0], 6.55, post[2] + 0.5], knee, 0.34, 6)
  lattice(k, knee, tip, 0.26, 6)
  k.cyl('metal', 0.16, 0.16, 0.62, knee, { rot: [0, 0, PI / 2], color: TONE.darkGrey })
  k.box('metal', [0.6, 0.4, 0.5], [post[0], 6.55, post[2]], { color: TONE.steel })
  k.box('paint', [0.5, 0.44, 0.4], [post[0], 6.5, post[2] + 0.66], { color: TONE.darkGrey })
  k.at(tip, [0, 0, 0], () => {
    k.box('metal', [0.42, 0.36, 0.42], [0, 0.0, -0.05], { color: TONE.steel })
    k.cyl('paint', 0.13, 0.13, 0.3, [0, -0.28, -0.1], { color: TONE.offWhite, seg: 20 })
    k.cyl('metal', 0.1, 0.035, 0.22, [0, -0.52, -0.1], { color: TONE.copper, seg: 18 })
    k.cyl('metal', 0.09, 0.09, 0.3, [0.3, 0.02, -0.05], {
      rot: [0, 0, PI / 2],
      color: TONE.darkGrey,
      seg: 18,
    })
  })
  k.path(
    'rubber',
    [
      [post[0] + 0.1, 1.66, post[2] + 0.82],
      [post[0] + 0.3, 3.4, post[2] + 0.42],
      [post[0] + 0.26, 6.2, post[2] + 0.3],
      [knee[0] + 0.24, knee[1] - 0.1, knee[2] + 0.3],
      [tip[0] + 0.3, tip[1] + 0.9, tip[2] + 0.7],
      [tip[0] + 0.05, tip[1] + 0.2, tip[2]],
    ],
    0.045,
    { color: '#4a4c50', seg: 44 }
  )
}

// A three-chord lattice boom between two points.
function lattice(k: Kit, a: V3, b: V3, r: number, bays: number, tone: string = TONE.silver) {
  const A = new THREE.Vector3(...a)
  const axis = new THREE.Vector3(...b).sub(A)
  const len = axis.length()
  const side =
    new THREE.Vector3(1, 0, 0).cross(axis).lengthSq() > 1e-6
      ? new THREE.Vector3(1, 0, 0)
      : new THREE.Vector3(0, 0, 1)
  const n1 = side.clone().cross(axis).normalize()
  const n2 = axis.clone().cross(n1).normalize()
  const at = (t: number, c: number): V3 => {
    const g = PI / 2 + (c / 3) * PI * 2
    // The boom narrows to a pin at each end.
    const w = r * Math.min(1, 0.35 + 4 * Math.min(t, 1 - t))
    return A.clone()
      .addScaledVector(axis, t)
      .addScaledVector(n1, Math.sin(g) * w)
      .addScaledVector(n2, Math.cos(g) * w)
      .toArray() as V3
  }
  const chord = Math.max(0.018, len * 0.006)
  for (let c = 0; c < 3; c++)
    for (let i = 0; i < bays; i++) {
      const [p, q] = [i / bays, (i + 1) / bays]
      k.tube('metal', at(p, c), at(q, c), chord, { color: tone, seg: 8 })
      rod(k, 'metal', at(q, c), at(q, (c + 1) % 3), chord * 0.55, { color: tone })
      rod(k, 'metal', at(i % 2 ? p : q, c), at(i % 2 ? q : p, (c + 1) % 3), chord * 0.5, {
        color: tone,
      })
    }
}

// ICON's Project Olympus printing with Laser Vitreous Multi-material Transformation: the
// soil is melted where it lies and freezes into ceramic, tile by tile. Built from NASA
// and ICON's 2022 render: a rounded white rover braced on four spidery legs, a jointed
// arm of dark honeycomb tubes with ball joints and bowed rods at each end, a white laser
// head at its foot, and the growing pad of dark hexagons. No sizes are published; these
// are scaled from the astronaut standing in the render.
export function olympus(k: Kit) {
  const cx = 4.7
  // Body: a rounded white shell on a dark frame.
  k.at([cx, 1.22, 0], [0, 0, 0], () => {
    const body = roundRect(2.3, 1.05, 0.4, 6)
    k.plate('paint', body, 1.34, [0, 0, 0], { bevel: 0.14 })
    k.box('metal', [2.0, 0.2, 1.1], [0, -0.58, 0], { color: TONE.darkGrey })
    k.sides((s) => {
      k.box('paint', [0.9, 0.46, 0.03], [-0.35, 0.05, s * 0.675], { color: TONE.offWhite })
      k.box('metal', [0.5, 0.24, 0.03], [0.58, 0.12, s * 0.675], { color: TONE.grey })
      for (const x of [-0.7, 0])
        k.box('metal', [0.05, 0.5, 0.04], [x, 0.05, s * 0.685], { color: TONE.steel })
    })
    k.at([1.15, 0.06, 0], FORE, () => {
      k.cyl('metal', 0.18, 0.18, 0.05, [0, 0, 0.02], {
        rot: [PI / 2, 0, 0],
        color: TONE.steel,
        seg: 28,
      })
      k.cyl('gloss', 0.14, 0.14, 0.03, [0, 0, 0.045], { rot: [PI / 2, 0, 0], seg: 28 })
      k.cyl('gloss', 0.05, 0.05, 0.03, [0, 0.28, 0.02], { rot: [PI / 2, 0, 0], seg: 18 })
    })
    k.box('metal', [1.3, 0.05, 0.8], [0, 0.53, 0], { color: TONE.grey })
    k.box('foil', [0.5, 0.2, 0.6], [0.7, 0.64, 0], { color: TONE.silver, chamfer: 0.04 })
  })

  // Four wide wheels on short swing arms.
  for (const x of [cx + 0.92, cx - 0.92])
    k.sides((s) => {
      k.wheel(x, s * 1.34, 0.56, 0.62, {
        spokes: 9,
        grousers: 22,
        grouserH: 0.03,
        color: '#4a4d51',
        spoke: TONE.steel,
        finish: 'paint',
      })
      k.beam('paint', [x * 0.4 + cx * 0.6, 0.86, s * 0.6], [x, 0.62, s * 0.98], 0.24, 0.16)
      k.cyl('metal', 0.16, 0.16, 0.24, [x, 0.56, s * 1.0], {
        rot: [PI / 2, 0, 0],
        color: TONE.steel,
      })
      k.tube('paint', [x, 0.62, s * 0.94], [x, 1.1, s * 0.86], 0.07)
    })

  // Bracing legs, each two bundles of bowed rods with ball joints and a foot.
  for (const [dx, dz] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ]) {
    const hip: V3 = [cx + dx * 0.85, 1.55, dz * 0.72]
    const knee: V3 = [cx + dx * 1.6, 2.35, dz * 1.75]
    const foot: V3 = [cx + dx * 2.15, 0.16, dz * 2.45]
    k.sphere('metal', 0.13, hip, { color: TONE.silver, seg: 12 })
    k.sphere('metal', 0.16, knee, { color: TONE.silver, seg: 12 })
    bundle(k, hip, knee, 0.13, 0.026)
    bundle(k, knee, foot, 0.12, 0.024)
    k.sphere('metal', 0.09, foot, { color: TONE.steel, seg: 12 })
    k.lathe(
      'metal',
      [
        [0.27, 0],
        [0.27, 0.03],
        [0.09, 0.12],
      ],
      [foot[0], 0, foot[2]],
      { color: TONE.steel, seg: 24 }
    )
  }

  // The arm: up from the deck, across, and down to the laser head.
  const shoulder: V3 = [cx - 0.35, 1.98, 0]
  const elbow: V3 = [cx - 0.75, 6.1, 0.1]
  const wrist: V3 = [1.25, 5.25, -0.75]
  const hand: V3 = [1.2, 1.35, -0.8]
  k.cyl('metal', 0.26, 0.32, 0.18, [shoulder[0], 1.8, 0], { color: TONE.steel, seg: 28 })
  k.sphere('metal', 0.25, shoulder, { color: TONE.silver, seg: 18 })
  k.sphere('metal', 0.27, elbow, { color: TONE.silver, seg: 18 })
  k.sphere('metal', 0.23, wrist, { color: TONE.silver, seg: 18 })
  k.sphere('metal', 0.18, hand, { color: TONE.silver, seg: 14 })
  honeyLimb(k, shoulder, elbow, 0.27)
  honeyLimb(k, elbow, wrist, 0.22)
  honeyLimb(k, wrist, hand, 0.2)
  k.at([hand[0], 0, hand[2]], [0, 0.3, 0], () => {
    k.cyl('metal', 0.12, 0.14, 0.16, [0, 1.16, 0], { color: TONE.steel, seg: 20 })
    k.box('paint', [0.56, 0.5, 0.5], [0, 0.86, 0], { chamfer: 0.08 })
    k.box('metal', [0.5, 0.06, 0.44], [0, 0.6, 0], { color: TONE.darkGrey })
    k.cyl('metal', 0.09, 0.12, 0.16, [-0.05, 0.5, 0], { color: TONE.silver, seg: 20 })
    k.box('paint', [0.2, 0.3, 0.3], [0.36, 0.8, 0], { color: TONE.offWhite })
    k.path(
      'rubber',
      [
        [0.2, 1.08, 0.12],
        [0.36, 1.3, 0.2],
        [0.24, 1.7, 0.16],
        [0.1, 2.0, 0.06],
      ],
      0.02
    )
    for (const [x, z] of [
      [0.18, 0.18],
      [-0.24, 0.18],
      [0.18, -0.18],
    ])
      k.cyl('gloss', 0.035, 0.03, 0.06, [x, 0.55, z], { seg: 12 })
  })

  // The pad. Finished tiles are filled; at the working edge only the rims are drawn yet.
  const size = 0.29 // corner radius
  const dz = size * 1.5
  const dx = size * Math.sqrt(3)
  const done: [V3, V3, V3, V3][][] = [[], [], []]
  const rims: [V3, V3, V3, V3][] = []
  const work: V3 = [hand[0], 0, hand[2]]
  for (let j = -9; j <= 9; j++)
    for (let i = -9; i <= 9; i++) {
      const x = -2.9 + (i + (Math.abs(j) % 2) / 2) * dx
      const z = j * dz
      const edge = Math.hypot((x + 2.9) / 4.35, z / 3.95)
      if (edge > 1 + 0.06 * (chance(i * 13 + j * 7) - 0.5)) continue
      const away = Math.hypot(x - work[0], z - work[2])
      const open = x > -0.35 + 0.9 * chance(j + 30) || edge > 0.93
      const c = (n: number, r: number, y: number): V3 => {
        const a = PI / 2 + (n * PI) / 3
        return [x + Math.cos(a) * r, y, z - Math.sin(a) * r]
      }
      const top = 0.075
      for (let n = 0; n < 6; n++) {
        rims.push([
          c(n, size * 0.965, 0),
          c(n + 1, size * 0.965, 0),
          c(n + 1, size * 0.93, top),
          c(n, size * 0.93, top),
        ])
        rims.push([
          c(n, size * 0.93, top),
          c(n + 1, size * 0.93, top),
          c(n + 1, size * 0.74, top),
          c(n, size * 0.74, top),
        ])
        rims.push([
          c(n, size * 0.74, top),
          c(n + 1, size * 0.74, top),
          c(n + 1, size * 0.7, 0.03),
          c(n, size * 0.7, 0.03),
        ])
      }
      if (open || away < 0.5) continue
      const fill = done[Math.floor(chance(i * 5 + j * 17) * 3)]
      const y = top - 0.012
      fill.push([
        c(0, size * 0.75, y),
        c(1, size * 0.75, y),
        c(2, size * 0.75, y),
        c(3, size * 0.75, y),
      ])
      fill.push([
        c(0, size * 0.75, y),
        c(3, size * 0.75, y),
        c(4, size * 0.75, y),
        c(5, size * 0.75, y),
      ])
    }
  patches(k, 'paint', rims, { color: '#2b2d30', dust: 0.15 })
  done.forEach((q, i) =>
    patches(k, 'paint', q, { color: ['#56585b', '#4e5053', '#5f6163'][i], dust: 0.15 })
  )
  // The tile being melted now.
  k.cyl('paint', 0.13, 0.15, 0.05, [hand[0] - 0.05, 0.03, hand[2] - 0.01], {
    color: '#e2621d',
    dust: 0,
    seg: 20,
  })
  k.cyl('paint', 0.06, 0.06, 0.05, [hand[0] - 0.05, 0.036, hand[2] - 0.01], {
    color: '#ffd28a',
    dust: 0,
    seg: 14,
  })
}

// Three rods bowed apart between two joints.
function bundle(k: Kit, a: V3, b: V3, bow: number, r: number, n = 3) {
  const A = new THREE.Vector3(...a)
  const axis = new THREE.Vector3(...b).sub(A)
  const n1 = new THREE.Vector3(0.3, 0.2, 1).cross(axis).normalize()
  const n2 = axis.clone().cross(n1).normalize()
  for (let i = 0; i < n; i++) {
    const g = (i / n) * PI * 2
    const at = (t: number, w: number): V3 =>
      A.clone()
        .addScaledVector(axis, t)
        .addScaledVector(n1, Math.cos(g) * w)
        .addScaledVector(n2, Math.sin(g) * w)
        .toArray() as V3
    k.path('metal', [at(0.04, bow * 0.3), at(0.3, bow), at(0.7, bow), at(0.96, bow * 0.3)], r, {
      color: TONE.silver,
      seg: 8,
    })
  }
}

// One arm section: rods, a dark tube wrapped in a bright honeycomb, rods again.
function honeyLimb(k: Kit, a: V3, b: V3, r: number) {
  const A = new THREE.Vector3(...a)
  const axis = new THREE.Vector3(...b).sub(A)
  const len = axis.length()
  const on = (t: number) => A.clone().addScaledVector(axis, t).toArray() as V3
  const p = 0.23
  bundle(k, a, on(p), r * 0.62, 0.03, 4)
  bundle(k, on(1 - p), b, r * 0.62, 0.03, 4)
  k.tube('paint', on(p - 0.02), on(1 - p + 0.02), r, { color: '#1b1e24', seg: 24 })
  for (const t of [p - 0.02, 1 - p + 0.02])
    k.tube('metal', on(t - 0.012), on(t + 0.012), r * 1.1, { color: TONE.silver, seg: 24 })
  const turn = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    axis.clone().normalize()
  )
  const m = new THREE.Matrix4().compose(A, turn, new THREE.Vector3(1, 1, 1))
  const cell = (r * PI * 2) / 10 / Math.sqrt(3)
  const rr = r + 0.008
  const at = (s: number, y: number): V3 => {
    const v = new THREE.Vector3(Math.cos(s / r) * rr, y, Math.sin(s / r) * rr).applyMatrix4(m)
    return [v.x, v.y, v.z]
  }
  const w = 0.009
  const quads: [V3, V3, V3, V3][] = []
  const line = (s0: number, y0: number, s1: number, y1: number) => {
    const l = Math.hypot(s1 - s0, y1 - y0)
    const [nx, ny] = [((y1 - y0) / l) * w, (-(s1 - s0) / l) * w]
    quads.push([
      at(s0 + nx, y0 + ny),
      at(s0 - nx, y0 - ny),
      at(s1 - nx, y1 - ny),
      at(s1 + nx, y1 + ny),
    ])
  }
  const lo = len * p
  const hi = len * (1 - p)
  const dy = cell * 1.5
  const ds = cell * Math.sqrt(3)
  for (let j = 0; lo + (j + 1) * dy < hi; j++)
    for (let i = 0; i < 10; i++) {
      const s = (i + (j % 2) / 2) * ds
      const y = lo + j * dy + cell * 0.5
      line(s, y, s + ds / 2, y + cell * 0.5)
      line(s + ds / 2, y + cell * 0.5, s + ds, y)
      line(s, y, s, y - cell)
    }
  patches(k, 'metal', quads, { color: '#a98a4a' })
}

type Rig = {
  long: number // wheelbase
  wide: number // between wheel middles
  r: number
  w: number
  deck: number
  color?: string
  wheel?: string
}

// The plain working rover the paving machines ride on where their makers show none: a
// box chassis on four sprung arms, a deck, an avionics box and a camera mast in front.
function workRover(k: Kit, x: number, o: Rig) {
  const tone = o.color ?? '#c3c5c3'
  const lx = o.long / 2
  const half = o.wide / 2 - o.w / 2 - 0.1
  const lo = o.deck - 0.36
  k.at([x, 0, 0], [0, 0, 0], () => {
    k.plate(
      'paint',
      [
        [-lx - 0.1, lo + 0.08],
        [-lx + 0.05, lo],
        [lx - 0.05, lo],
        [lx + 0.18, lo + 0.12],
        [lx + 0.18, o.deck - 0.06],
        [lx + 0.1, o.deck],
        [-lx - 0.1, o.deck],
      ],
      half * 2,
      [0, 0, 0],
      { color: tone, bevel: 0.025 }
    )
    k.box('metal', [o.long + 0.1, 0.03, half * 2 - 0.08], [0, o.deck + 0.012, 0], {
      color: '#8b8e92',
    })
    k.box('foil', [o.long * 0.8, 0.12, half * 1.6], [0, lo - 0.05, 0], { color: TONE.blackFoil })
    k.sides((s) => {
      const z = s * (half + 0.006)
      for (const p of [-0.3, 0, 0.3])
        k.box('metal', [o.long * 0.24, 0.17, 0.02], [p * o.long, lo + 0.2, z], {
          color: p ? '#a9acb0' : TONE.darkGrey,
        })
      k.box('metal', [o.long, 0.035, 0.035], [0, o.deck + 0.02, z], { color: TONE.steel })
      // Rocker arm between the wheels of one side.
      const pivot: V3 = [0, lo + 0.14, s * (half + 0.09)]
      k.cyl('metal', 0.1, 0.1, 0.16, pivot, { rot: [PI / 2, 0, 0], color: TONE.darkGrey, seg: 20 })
      for (const e of [1, -1]) {
        const hub: V3 = [e * lx, o.r + 0.02, s * (half + 0.09)]
        const bend: V3 = [e * lx * 0.72, o.r * 1.75, s * (half + 0.09)]
        k.beam('paint', pivot, bend, 0.13, 0.08, { color: tone })
        k.beam('paint', bend, hub, 0.12, 0.08, { color: tone })
        k.cyl('metal', 0.09, 0.1, 0.18, [hub[0], o.r, s * (half + 0.12)], {
          rot: [PI / 2, 0, 0],
          color: TONE.darkGrey,
          seg: 20,
        })
        k.wheel(e * lx, s * (o.wide / 2), o.r, o.w, {
          spokes: 7,
          sweep: 0.25,
          spokeW: o.r * 0.1,
          grousers: 22,
          grouserH: o.r * 0.055,
          color: o.wheel ?? '#8b8e92',
          spoke: TONE.steel,
        })
      }
    })
  })
}

// A camera pair, lamp and whip on a short mast.
function lookout(k: Kit, x: number, y: number, z: number, h: number) {
  k.at([x, y, z], [0, 0, 0], () => {
    k.cyl('metal', 0.035, 0.05, h, [0, h / 2, 0], { color: TONE.silver, seg: 14 })
    k.cyl('metal', 0.07, 0.08, 0.06, [0, 0.03, 0], { color: TONE.darkGrey, seg: 18 })
    k.box('paint', [0.13, 0.13, 0.4], [0.02, h + 0.06, 0], { chamfer: 0.02 })
    k.sides((s) => {
      k.cyl('paint', 0.045, 0.045, 0.06, [0.1, h + 0.07, s * 0.12], {
        rot: LAID,
        color: TONE.offWhite,
        seg: 18,
      })
      k.cyl('gloss', 0.034, 0.034, 0.01, [0.133, h + 0.07, s * 0.12], { rot: LAID, seg: 18 })
    })
    k.box('glow', [0.01, 0.04, 0.09], [0.088, h + 0.05, 0])
    rod(k, 'metal', [-0.03, h + 0.12, 0.16], [-0.03, h + 0.6, 0.16], 0.007, {
      color: TONE.darkGrey,
    })
  })
}

// A slab of worked ground: `rough` is how far its face heaves, sides sloped to the soil.
function ground(
  k: Kit,
  x0: number,
  x1: number,
  wide: number,
  h: number,
  rough: number,
  color: string,
  seed = 0
) {
  const heave = (x: number, z: number) =>
    rough *
    (Math.sin(x * 5.1 + seed + Math.sin(z * 3.7)) * 0.5 +
      Math.sin(z * 6.3 + x * 2.9 + seed * 2) * 0.35 +
      Math.sin(x * 13 + z * 11) * 0.15)
  const n = rough > 0.01 ? 26 : 3
  const m = rough > 0.01 ? 14 : 3
  skin(
    k,
    'soil',
    (u, v) => {
      const e = Math.min(u, 1 - u) * (x1 - x0)
      const f = Math.min(v, 1 - v) * wide
      const rise = Math.min(1, e / 0.08) * Math.min(1, f / 0.08)
      const x = x0 + (x1 - x0) * u
      const z = (v - 0.5) * wide
      return [x, h * rise + heave(x, z) * rise - (rise ? 0 : 0.01), z]
    },
    [0, 0.08 / (x1 - x0), ...steps(n, 0.02, 0.98), 1 - 0.08 / (x1 - x0), 1].sort((a, b) => a - b),
    [0, 0.08 / wide, ...steps(m, 0.06, 0.94), 1 - 0.08 / wide, 1].sort((a, b) => a - b),
    { color }
  )
}

// Astroport's Brickbot: one rover that digs, sifts, bakes the soil in its Lunatron
// induction furnace and lays the bricks hard against each other. Astroport has said what
// it does but shown no drawing we could find, so the shape is not published: the parts
// are in the order the soil goes through them, front to back.
export function brickbot(k: Kit) {
  const x = 3.3
  const deck = 1.22
  workRover(k, x, { long: 2.7, wide: 2.2, r: 0.52, w: 0.42, deck, color: '#bfc1bf' })
  const front = x + 1.35

  // The scoop on its two arms, half full.
  k.sides((s) => {
    const z = s * 0.52
    k.box('metal', [0.22, 0.34, 0.14], [front + 0.08, deck + 0.1, z], { color: TONE.steel })
    k.beam('paint', [front + 0.08, deck + 0.18, z], [front + 0.85, 1.02, z], 0.15, 0.09, {
      color: TONE.offWhite,
    })
    k.beam('paint', [front + 0.85, 1.02, z], [front + 1.18, 0.5, z], 0.13, 0.08, {
      color: TONE.offWhite,
    })
    k.tube('metal', [front + 0.12, deck - 0.2, z * 0.72], [front + 0.62, 0.86, z * 0.72], 0.05, {
      color: TONE.darkGrey,
    })
    k.tube('metal', [front + 0.62, 0.86, z * 0.72], [front + 1.02, 0.62, z * 0.72], 0.026, {
      color: TONE.silver,
    })
    k.cyl('metal', 0.07, 0.07, 0.16, [front + 0.85, 1.02, z], {
      rot: [PI / 2, 0, 0],
      color: TONE.darkGrey,
      seg: 16,
    })
    k.plate(
      'metal',
      [
        [-0.12, 0.5],
        [-0.24, 0.2],
        [-0.12, 0],
        [0.42, 0],
        [0.18, 0.46],
      ],
      0.03,
      [front + 1.32, 0.05, s * 0.94],
      { color: '#8d9094' }
    )
  })
  const bowl: [number, number][] = [
    [-0.12, 0.52],
    [-0.22, 0.32],
    [-0.23, 0.18],
    [-0.14, 0.04],
    [0.02, 0],
    [0.46, 0],
  ]
  skin(
    k,
    'mesh',
    (u, v) => {
      const p = along(bowl)(u)
      return [front + 1.32 + p[0], 0.05 + p[1], (v - 0.5) * 1.88]
    },
    steps(12),
    [0, 1],
    { color: '#8b8e92' }
  )
  k.box('metal', [0.12, 0.03, 1.94], [front + 1.8, 0.055, 0], { color: TONE.steel })
  for (let i = 0; i < 9; i++)
    k.box('metal', [0.14, 0.03, 0.07], [front + 1.9, 0.055, -0.88 + i * 0.22], { color: TONE.grey })
  skin(
    k,
    'soil',
    (u, v) => [
      front + 1.14 + 0.52 * u,
      0.12 + 0.24 * Math.sin(u * PI * 0.8 + 0.35) * (0.8 + 0.2 * Math.sin(v * 9)),
      (v - 0.5) * 1.84,
    ],
    steps(6),
    steps(9),
    { color: '#6b655d' }
  )

  // Sieve box over the front axle, then a lift screw to the furnace's throat.
  k.at([front - 0.42, deck, 0], [0, 0, 0], () => {
    hopper(k, [0, 0, 0], 0.4, 0.16, 0.86, 0.56, 0.08, '#aeb1b5')
    for (let i = 0; i < 6; i++)
      k.tube('metal', [-0.34, 0.8, -0.3 + i * 0.12], [0.34, 0.8, -0.3 + i * 0.12], 0.011, {
        color: TONE.silver,
        seg: 6,
      })
    k.sides((s) => k.box('metal', [0.6, 0.08, 0.08], [0, 0.06, s * 0.26], { color: TONE.darkGrey }))
  })
  const fx = x - 0.12
  k.tube('metal', [front - 0.42, deck + 0.14, 0.34], [fx + 0.1, deck + 2.02, 0.2], 0.075, {
    color: TONE.silver,
    seg: 20,
  })
  k.cyl('metal', 0.13, 0.13, 0.26, [front - 0.42, deck + 0.14, 0.32], {
    color: TONE.darkGrey,
    seg: 20,
  })
  k.box('metal', [0.3, 0.24, 0.3], [fx + 0.04, deck + 2.06, 0.1], { color: TONE.steel })

  // The furnace: a white ceramic tube in a steel frame, wound with copper pipe.
  k.at([fx, deck, 0], [0, 0, 0], () => {
    k.cyl('metal', 0.5, 0.54, 0.1, [0, 0.05, 0], { color: TONE.darkGrey, seg: 36 })
    k.cyl('metal', 0.46, 0.46, 0.06, [0, 1.72, 0], { color: TONE.steel, seg: 36 })
    k.lathe(
      'metal',
      [
        [0.3, 1.74],
        [0.3, 1.84],
        [0.2, 1.96],
        [0.2, 2.06],
      ],
      [0, 0, 0],
      { color: TONE.steel, seg: 32 }
    )
    k.cyl('paint', 0.27, 0.27, 1.6, [0, 0.9, 0], { color: '#d8d2c4', seg: 32 })
    const turns = 9
    const coil = Array.from({ length: turns * 10 + 1 }, (_, i): V3 => {
      const a = (i / 10) * PI * 2
      return [Math.cos(a) * 0.335, 0.3 + (i / (turns * 10)) * 1.16, Math.sin(a) * 0.335]
    })
    k.add(
      'metal',
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(coil.map((p) => new THREE.Vector3(...p))),
        turns * 16,
        0.036,
        6
      ),
      HERE,
      { color: TONE.copper }
    )
    k.around(
      4,
      () => {
        k.tube('metal', [0.44, 0.08, 0], [0.44, 1.72, 0], 0.028, { color: TONE.silver, seg: 10 })
        k.cyl('metal', 0.045, 0.045, 0.05, [0.44, 1.77, 0], { color: TONE.darkGrey, seg: 6 })
      },
      PI / 4
    )
    // Coil leads to the power box.
    for (const y of [0.3, 1.46])
      k.path(
        'metal',
        [
          [0.33, y, 0],
          [0.4, y, -0.3],
          [0.3, 0.6 + y * 0.12, -0.62],
          [0.2, 0.46 + y * 0.1, -0.74],
        ],
        0.034,
        { color: TONE.copper, seg: 14 }
      )
  })
  k.box('paint', [0.8, 0.62, 0.36], [fx + 0.05, deck + 0.34, -0.72], { color: TONE.offWhite })
  k.box('metal', [0.6, 0.4, 0.02], [fx + 0.05, deck + 0.36, -0.91], { color: TONE.grey })
  for (let i = 0; i < 7; i++)
    block(k, 'metal', [0.66, 0.02, 0.16], [fx + 0.05, deck + 0.12 + i * 0.075, 0.76], {
      color: TONE.aluminium,
    })
  k.box('paint', [0.7, 0.6, 0.12], [fx + 0.05, deck + 0.34, 0.66], { color: TONE.darkGrey })

  // Mould and press behind it, then the roller chute that carries bricks down to the bed.
  const mx = fx - 0.92
  k.box('metal', [0.62, 0.34, 0.9], [mx, deck + 0.2, 0], { color: '#9da0a4' })
  k.box('paint', [0.46, 0.2, 0.62], [mx, deck + 0.46, 0], { color: TONE.offWhite })
  k.cyl('metal', 0.12, 0.12, 0.4, [mx, deck + 0.74, 0], { color: TONE.steel, seg: 20 })
  k.tube('metal', [fx - 0.2, deck + 0.18, 0], [mx + 0.3, deck + 0.18, 0], 0.13, {
    color: TONE.darkGrey,
    seg: 20,
  })
  const a: V3 = [mx - 0.28, deck + 0.12, 0]
  const b: V3 = [mx - 1.72, 0.3, 0]
  k.sides((s) => {
    k.beam('metal', [a[0], a[1], s * 0.44], [b[0], b[1], s * 0.44], 0.13, 0.04, {
      color: TONE.offWhite,
    })
    k.beam(
      'metal',
      [mx - 0.2, deck - 0.24, s * 0.44],
      [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.06, s * 0.44],
      0.05,
      0.05,
      { color: TONE.steel }
    )
  })
  const slope = Math.atan2(a[1] - b[1], a[0] - b[0])
  for (let i = 0; i <= 14; i++) {
    const t = i / 14
    k.cyl('metal', 0.032, 0.032, 0.86, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0], {
      rot: [PI / 2, 0, 0],
      color: TONE.silver,
      seg: 10,
    })
  }
  const paver = zigzag(0.6, 0.38, 0.12)
  for (const [t, tone] of [
    [0.2, '#6b4438'],
    [0.62, '#463c38'],
  ] as const)
    k.at([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 0.085, 0], [0, 0, slope], () =>
      k.plate('paint', paver, 0.09, [0, 0.02, 0], {
        rot: [-PI / 2, 0, 0],
        color: tone,
        bevel: 0.012,
      })
    )
  // The placing arm, holding the next brick over the edge of the paving.
  const hand: V3 = [b[0] - 0.42, 0.62, 0.38]
  k.cyl('metal', 0.15, 0.17, 0.24, [mx - 0.12, deck + 0.48, 0.62], {
    color: TONE.darkGrey,
    seg: 24,
  })
  k.box('metal', [0.36, 0.2, 0.36], [mx - 0.06, deck + 0.28, 0.6], { color: TONE.steel })
  const el: V3 = [mx - 0.75, deck + 1.24, 0.66]
  k.beam('paint', [mx - 0.12, deck + 0.56, 0.62], el, 0.16, 0.13)
  k.cyl('metal', 0.1, 0.1, 0.24, el, { rot: [PI / 2, 0, 0], color: TONE.darkGrey, seg: 20 })
  k.beam('paint', el, [hand[0], hand[1] + 0.5, hand[2]], 0.13, 0.11)
  k.cyl('metal', 0.08, 0.08, 0.2, [hand[0], hand[1] + 0.5, hand[2]], {
    rot: [PI / 2, 0, 0],
    color: TONE.darkGrey,
    seg: 18,
  })
  k.tube('metal', [hand[0], hand[1] + 0.5, hand[2]], [hand[0], hand[1] + 0.12, hand[2]], 0.05, {
    color: TONE.silver,
  })
  k.box('metal', [0.46, 0.05, 0.3], [hand[0], hand[1] + 0.1, hand[2]], { color: TONE.steel })
  k.at([hand[0], hand[1], hand[2]], [0, 0, 0], () =>
    k.plate('paint', paver, 0.09, [0, 0.02, 0], {
      rot: [-PI / 2, 0, 0],
      color: '#403936',
      bevel: 0.012,
    })
  )

  lookout(k, front - 0.02, deck, -0.6, 1.15)
  k.box('paint', [0.44, 0.3, 0.4], [front - 0.36, deck + 0.17, -0.68], { color: TONE.offWhite })

  // The paving: a levelled bed with the bricks locked together on it.
  const from = -7.0
  const edge = hand[0] + 0.05
  ground(k, from - 0.1, b[0] + 0.5, 2.7, 0.035, 0, '#6a645c')
  const tones = ['#3a3532', '#433d39', '#4a4440', '#352f2c']
  for (let j = 0; j < 7; j++)
    for (let i = 0; ; i++) {
      const px = from + 0.3 + i * 0.6
      const pz = -1.14 + j * 0.38
      if (px > edge - 0.3 - (j > 4 ? 0.6 * (j - 4) : 0)) break
      k.plate('paint', paver, 0.1, [px, 0.075 + 0.006 * chance(i * 7 + j), pz], {
        rot: [-PI / 2, 0, 0],
        color: tones[Math.floor(chance(i * 11 + j * 5) * 4)],
        bevel: 0.012,
        dust: 0.3,
      })
    }
}

// An interlocking paver: its long sides step in and out so that neighbours lock.
function zigzag(w: number, h: number, bite: number): [number, number][] {
  const g = 0.006
  const x = w / 2
  const y = h / 2 - g
  const q = w / 4
  const d = bite / 2
  return [
    [-x + g, -y - d],
    [-q, -y + d],
    [0, -y - d],
    [q, -y + d],
    [x - g, -y - d],
    [x - g, y - d],
    [q, y + d],
    [0, y - d],
    [-q, y + d],
    [-x + g, y - d],
  ]
}

// Redwire's Mason: three tools for making a road or pad out of the ground, carried here
// on one rover. BASE is the grading blade, PACT the compactor, M3LT the microwave melter
// (Redwire, 2025). They are made to fit any rover or arm and no drawing is published, so
// the rover is a plain one and each tool is the simplest form of what it is named for.
export function mason(k: Kit) {
  const x = 3.5
  const deck = 1.12
  workRover(k, x, { long: 2.6, wide: 2.3, r: 0.5, w: 0.4, deck, color: '#c9cac7' })
  const front = x + 1.3

  // BASE: a curved blade on a push frame that lifts, tilts and slews, soil rolling ahead.
  const bx = front + 1.32
  k.at([bx, 0.06, 0], [0, 0.14, 0], () => {
    skin(
      k,
      'mesh',
      (u, v) => [-0.16 * Math.sin(u * PI) + 0.1 * u * u, u * 0.62, (v - 0.5) * 2.75],
      steps(8),
      [0, 1],
      { color: '#b6b9bc' }
    )
    skin(
      k,
      'metal',
      (u, v) => [-0.2 * Math.sin(u * PI) - 0.02 + 0.1 * u * u, u * 0.6 + 0.01, (v - 0.5) * 2.7],
      steps(8),
      [0, 1],
      { color: '#7a7d81' }
    )
    k.box('metal', [0.05, 0.12, 2.8], [0.03, 0.03, 0], { color: TONE.steel })
    k.box('metal', [0.1, 0.07, 2.76], [0.05, 0.64, 0], { color: TONE.offWhite })
    k.sides((s) =>
      k.plate(
        'metal',
        [
          [-0.22, 0],
          [0.34, 0],
          [0.26, 0.24],
          [0.1, 0.66],
          [-0.22, 0.6],
        ],
        0.03,
        [0, 0, s * 1.4],
        { color: '#9a9da1' }
      )
    )
    for (const z of [-0.95, -0.32, 0.32, 0.95])
      k.box('metal', [0.12, 0.5, 0.05], [-0.22, 0.32, z], { color: TONE.grey })
    k.cyl('metal', 0.14, 0.14, 0.3, [-0.34, 0.34, 0], { color: TONE.darkGrey, seg: 24 })
  })
  k.sides((s) => {
    k.beam('paint', [front - 0.1, 0.78, s * 0.5], [bx - 0.42, 0.42, s * 0.2], 0.14, 0.12, {
      color: TONE.offWhite,
    })
    k.tube('metal', [front + 0.12, deck + 0.02, s * 0.34], [front + 0.52, 0.78, s * 0.3], 0.055, {
      color: TONE.darkGrey,
    })
    k.tube('metal', [front + 0.52, 0.78, s * 0.3], [bx - 0.36, 0.52, s * 0.24], 0.028, {
      color: TONE.silver,
    })
  })
  k.box('metal', [0.2, 0.26, 0.62], [bx - 0.4, 0.4, 0], { color: TONE.steel })

  // PACT: a sprung plate under the belly, shaken by two drums.
  k.at([x - 0.05, 0, 0], [0, 0, 0], () => {
    k.plate(
      'metal',
      [
        [-0.62, 0.16],
        [-0.46, 0],
        [0.46, 0],
        [0.62, 0.16],
        [0.6, 0.2],
        [0.44, 0.07],
        [-0.44, 0.07],
        [-0.6, 0.2],
      ],
      1.24,
      [0, 0.055, 0],
      { color: '#a4a7ab', bevel: 0.01 }
    )
    k.sides((s) => {
      k.cyl('metal', 0.1, 0.1, 0.42, [0, 0.26, s * 0.3], {
        rot: [PI / 2, 0, 0],
        color: TONE.darkGrey,
        seg: 22,
      })
      k.box('metal', [0.34, 0.1, 0.12], [0, 0.17, s * 0.3], { color: TONE.steel })
      for (const e of [1, -1]) {
        k.cyl('rubber', 0.055, 0.055, 0.14, [e * 0.36, 0.2, s * 0.42], { seg: 14 })
        k.tube('metal', [e * 0.36, 0.26, s * 0.42], [e * 0.36, 0.78, s * 0.42], 0.035, {
          color: TONE.silver,
          seg: 12,
        })
      }
    })
  })

  // M3LT: magnetron cabinet on the deck, waveguide along the boom, horn over the ground.
  const hx = x - 2.75
  k.box('paint', [1.0, 0.62, 1.0], [x - 0.62, deck + 0.33, 0], { color: TONE.offWhite })
  k.box('metal', [0.9, 0.46, 0.02], [x - 0.62, deck + 0.34, 0.515], { color: TONE.grey })
  for (let i = 0; i < 9; i++)
    block(k, 'metal', [0.86, 0.16, 0.025], [x - 0.62, deck + 0.72, -0.4 + i * 0.1], {
      color: TONE.aluminium,
    })
  k.box('foil', [0.6, 0.4, 0.62], [x + 0.42, deck + 0.22, -0.16], {
    color: TONE.silver,
    chamfer: 0.05,
  })
  k.box('paint', [0.4, 0.3, 0.44], [x + 0.95, deck + 0.17, 0.32])
  k.sides((s) => {
    k.beam('paint', [x - 1.25, deck - 0.1, s * 0.42], [hx + 0.1, 1.02, s * 0.36], 0.13, 0.08, {
      color: TONE.offWhite,
    })
    k.beam('paint', [x - 1.12, deck + 0.42, s * 0.42], [hx + 0.1, 1.3, s * 0.36], 0.09, 0.07, {
      color: TONE.offWhite,
    })
    k.beam('metal', [hx + 0.1, 0.78, s * 0.36], [hx + 0.1, 1.36, s * 0.36], 0.12, 0.09, {
      color: TONE.steel,
    })
  })
  k.box('metal', [1.05, 0.13, 0.2], [x - 1.55, deck + 0.42, 0], { color: '#b88f52' })
  k.box('metal', [0.2, 0.34, 0.2], [hx + 0.02, deck + 0.32, 0], { color: '#b88f52' })
  for (const q of [x - 1.3, x - 1.75])
    k.box('metal', [0.05, 0.2, 0.27], [q, deck + 0.42, 0], { color: TONE.steel })
  k.at([hx, 0, 0], [0, 0, 0], () => {
    // The horn: four sloped sides, open below, a choke skirt round its mouth.
    const q: [V3, V3, V3, V3][] = []
    const lo = 0.3
    const hi = 1.2
    const A = [0.42, 0.85]
    const B = [0.12, 0.16]
    const c = (sx: number, sz: number, r: number[], y: number): V3 => [sx * r[0], y, sz * r[1]]
    const ring: [number, number][] = [
      [1, 1],
      [1, -1],
      [-1, -1],
      [-1, 1],
    ]
    ring.forEach(([sx, sz], i) => {
      const [tx, tz] = ring[(i + 1) % 4]
      q.push([c(sx, sz, A, lo), c(tx, tz, A, lo), c(tx, tz, B, hi), c(sx, sz, B, hi)])
    })
    patches(k, 'mesh', q, { color: '#b2b5b9' })
    k.sides((s) => {
      k.box('metal', [0.96, 0.12, 0.05], [0, lo - 0.03, s * 0.88], { color: TONE.darkGrey })
      k.box('metal', [0.05, 0.12, 1.78], [s * 0.46, lo - 0.03, 0], { color: TONE.darkGrey })
      for (const e of [-0.6, 0, 0.6])
        k.beam('metal', [s * 0.42, lo + 0.05, e], [s * 0.15, hi - 0.1, e * 0.18], 0.03, 0.03, {
          color: TONE.steel,
        })
    })
    k.box('metal', [0.34, 0.06, 0.44], [0, hi + 0.02, 0], { color: TONE.steel })
    k.box('metal', [0.16, 0.12, 0.8], [0.1, 1.02, 0], { color: TONE.steel })
  })
  lookout(k, front - 0.1, deck, -0.46, 1.3)
  k.path(
    'rubber',
    [
      [x + 0.3, deck + 0.3, 0.2],
      [x + 0.1, deck + 0.5, 0.42],
      [x - 0.12, deck + 0.4, 0.3],
    ],
    0.03
  )
  k.path(
    'rubber',
    [
      [x + 0.2, deck + 0.02, 0.3],
      [x + 0.1, 0.9, 0.62],
      [x, 0.5, 0.5],
      [x, 0.3, 0.36],
    ],
    0.025
  )

  // The strip, from the front: loose soil heaped at the blade, graded, pressed, melted.
  const wide = 2.5
  skin(
    k,
    'soil',
    (u, v) => {
      const z = (v - 0.5) * 2.7
      const h =
        0.34 *
        Math.max(Math.sin(u * PI), 0) ** 0.8 *
        (0.75 + 0.25 * Math.sin(z * 4 + 1)) *
        Math.min(1, Math.min(v, 1 - v) * 9)
      return [bx + 0.06 - z * 0.14 + u * 0.8, h - 0.01, z]
    },
    steps(8),
    steps(16),
    { color: '#7d766c' }
  )
  ground(k, 2.6, bx - 0.05, wide, 0.035, 0.012, '#79726a', 3)
  ground(k, 0.45, 2.66, wide - 0.06, 0.03, 0, '#6b655d')
  k.sides((s) =>
    skin(
      k,
      'soil',
      (u, v) => {
        const xx = 0.3 + (bx - 0.4) * u
        return [
          xx,
          0.13 * Math.sin(v * PI) * (0.8 + 0.2 * Math.sin(xx * 6 + s)) * Math.min(1, u * 12) - 0.01,
          s * (wide / 2 + 0.05 + v * 0.36),
        ]
      },
      steps(24),
      steps(5),
      { color: '#7d766c', flip: s < 0 }
    )
  )
  // Pressed plate marks, then the melted road in slabs with their cooling joints.
  for (let i = 0; i < 3; i++)
    for (const z of [-0.6, 0.6])
      k.box('soil', [0.62, 0.012, 1.14], [0.86 + i * 0.66, 0.034, z], {
        color: i % 2 ? '#645e57' : '#6d675f',
        chamfer: 0.003,
      })
  const slab = 0.92
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 3; j++) {
      const sx = hx - 0.45 - i * slab + 0.4
      k.box(
        'paint',
        [slab - 0.02, 0.07, wide / 3 - 0.02],
        [sx, 0.03 + 0.006 * chance(i * 3 + j), ((j - 1) * wide) / 3],
        {
          color: shade('#2c2927', 0.86 + 0.3 * chance(i * 5 + j * 11)),
          chamfer: 0.014,
          dust: 0.2,
        }
      )
    }
}

// Astrobotic's regolith construction work, which it took over with Masten: soil bound in
// place instead of paving flown up. Nothing published shows a machine for it, so the
// shape is not published. This is the plainest that would do the job: a small four-wheel
// rover pulling a caged tote of binder on two wheels, a pump, and a spray bar over the
// apron it is curing.
export function binderPad(k: Kit) {
  const x = 5.55
  const deck = 0.86
  workRover(k, x, { long: 1.5, wide: 1.45, r: 0.36, w: 0.26, deck, color: '#c7c8c5' })
  k.box('paint', [0.56, 0.32, 0.6], [x - 0.3, deck + 0.18, 0], { color: TONE.offWhite })
  k.at([x + 0.32, deck + 0.42, 0], [0, 0, -0.2], () =>
    k.panel([0.78, 0.92], [0, 0, 0], {
      rot: [-PI / 2, 0, 0],
      color: TONE.cellBlue,
      back: TONE.offWhite,
    })
  )
  for (const z of [-0.3, 0.3])
    k.tube('metal', [x + 0.32, deck, z], [x + 0.32, deck + 0.4, z], 0.022, {
      color: TONE.silver,
      seg: 10,
    })
  lookout(k, x + 0.72, deck, 0, 0.85)

  // Drawbar and trailer.
  const tx = 2.95
  k.tube('metal', [x - 0.8, 0.6, 0], [tx + 1.05, 0.56, 0], 0.045, { color: TONE.darkGrey })
  k.sides((s) =>
    k.beam('metal', [tx + 1.1, 0.56, 0], [tx + 0.62, 0.56, s * 0.5], 0.08, 0.07, {
      color: TONE.steel,
    })
  )
  k.sphere('metal', 0.075, [x - 0.8, 0.6, 0], { color: TONE.steel, seg: 16 })
  k.sides((s) => k.box('metal', [1.9, 0.1, 0.09], [tx - 0.3, 0.56, s * 0.5], { color: TONE.steel }))
  for (const q of [-1.2, -0.3, 0.6])
    k.box('metal', [0.09, 0.09, 1.0], [tx + q, 0.56, 0], { color: TONE.steel })
  k.cyl('metal', 0.05, 0.05, 1.5, [tx - 0.12, 0.4, 0], {
    rot: [PI / 2, 0, 0],
    color: TONE.darkGrey,
    seg: 14,
  })
  k.sides((s) => {
    k.wheel(tx - 0.12, s * 0.79, 0.4, 0.24, {
      spokes: 7,
      sweep: 0.25,
      grousers: 20,
      color: '#8b8e92',
      spoke: TONE.steel,
    })
    k.beam('metal', [tx - 0.12, 0.42, s * 0.5], [tx - 0.12, 0.6, s * 0.5], 0.14, 0.08, {
      color: TONE.darkGrey,
    })
  })

  // The tote: a pale tank with moulded waists in a welded cage on a pallet.
  k.at([tx + 0.05, 0.62, 0], [0, 0, 0], () => {
    k.box('metal', [1.14, 0.1, 1.1], [0, 0.05, 0], { color: TONE.grey })
    for (const y of [0.31, 0.62, 0.93])
      k.box('paint', [1.0, 0.29, 0.96], [0, y, 0], { color: '#b9b6a6', chamfer: 0.07 })
    k.box('paint', [0.94, 0.9, 0.9], [0, 0.6, 0], { color: '#a5a293' })
    k.cyl('paint', 0.17, 0.17, 0.07, [0.1, 1.11, 0], { color: TONE.darkGrey, seg: 26 })
    k.cyl('metal', 0.05, 0.05, 0.12, [-0.3, 1.13, 0.2], { color: TONE.gold, seg: 12 })
    const w = 0.54
    const cage = (a: V3, b: V3) => rod(k, 'metal', a, b, 0.012, { color: TONE.silver })
    for (const q of steps(5, -w, w)) {
      for (const s of [1, -1]) {
        cage([q, 0.1, s * w], [q, 1.12, s * w])
        cage([s * w, 0.1, q], [s * w, 1.12, q])
      }
      if (Math.abs(q) < 0.2) for (const s of [1, -1]) cage([s * w, 1.12, q], [0, 1.13, q])
    }
    for (const y of [0.3, 0.6, 0.9, 1.12])
      for (const s of [1, -1]) {
        cage([-w, y, s * w], [w, y, s * w])
        cage([s * w, y, -w], [s * w, y, w])
      }
  })

  // Pump, hose, and the bar with its nozzles.
  const bx = tx - 1.85
  k.box('paint', [0.4, 0.34, 0.5], [tx - 0.94, 0.8, 0.12], { color: TONE.darkGrey })
  k.cyl('metal', 0.11, 0.11, 0.36, [tx - 0.94, 0.82, -0.28], {
    rot: [PI / 2, 0, 0],
    color: TONE.steel,
    seg: 22,
  })
  k.path(
    'rubber',
    [
      [tx - 0.48, 0.84, 0.3],
      [tx - 0.62, 0.74, 0.34],
      [tx - 0.76, 0.8, 0.24],
    ],
    0.036
  )
  k.path(
    'rubber',
    [
      [tx - 1.1, 0.86, -0.2],
      [tx - 1.4, 1.02, -0.12],
      [bx + 0.12, 0.92, 0],
      [bx, 0.72, 0],
    ],
    0.03,
    { seg: 20 }
  )
  k.sides((s) => {
    k.beam('metal', [tx - 1.24, 0.6, s * 0.5], [bx, 0.66, s * 0.62], 0.07, 0.06, {
      color: TONE.steel,
    })
    k.tube('metal', [bx, 0.66, s * 0.6], [bx, 0.7, s * 2.7], 0.032, { color: TONE.silver })
    k.tube('metal', [bx + 0.06, 1.0, s * 0.12], [bx, 0.72, s * 1.9], 0.014, {
      color: TONE.steel,
      seg: 8,
    })
    k.box('metal', [0.08, 0.12, 0.14], [bx, 0.67, s * 0.62], { color: TONE.darkGrey })
  })
  k.tube('metal', [bx, 0.66, -0.62], [bx, 0.66, 0.62], 0.034, { color: TONE.silver })
  k.tube('metal', [bx, 0.6, 0], [bx + 0.06, 1.06, 0], 0.036, { color: TONE.steel })
  for (let i = -8; i <= 8; i++) {
    const z = i * 0.32
    const y = 0.66 + Math.max(0, Math.abs(z) - 0.62) * 0.019
    k.cyl('metal', 0.02, 0.02, 0.12, [bx, y - 0.08, z], { color: TONE.gold, seg: 8 })
    k.cyl('paint', 0.014, 0.036, 0.06, [bx, y - 0.165, z], { color: TONE.black, seg: 10 })
  }

  // The apron: panels cast in turn, the last still wet and darker; levelled soil ahead.
  const cols = 5
  const w = 1.62
  for (let i = 0; i < cols; i++)
    for (let j = -1; j <= 1; j++) {
      const f = i === cols - 1 ? 0.72 : 0.94 + 0.16 * chance(i * 3 + j + 5)
      k.box(
        'soil',
        [w - 0.03, 0.09, 1.87],
        [-6.15 + i * w, 0.042 + 0.006 * chance(i + j * 9), j * 1.9],
        { color: shade('#3f3b36', f), chamfer: 0.012 }
      )
    }
  ground(k, -6.15 + (cols - 0.5) * w, 3.9, 5.6, 0.03, 0.008, '#776f66', 5)
  k.sides((s) =>
    k.box('metal', [cols * w, 0.1, 0.04], [-6.15 + ((cols - 1) * w) / 2, 0.05, s * 2.87], {
      color: TONE.grey,
    })
  )
  k.box('metal', [0.04, 0.1, 5.7], [-6.98, 0.05, 0], { color: TONE.grey })
}

// Lunar Resources' LR-1, which NASA Kennedy ran inside its vacuum chamber: soil melted at
// 1,700 C and split by an electric current into oxygen and metal, 25 kg to a batch (NASA,
// 2025). The reactor's shape is not published. This is a plant of that small scale: a
// steel vessel a metre across with bolted flanges, ceramic feedthroughs and copper bus
// bars on its lid, fed by a hopper, with an oxygen tank and the power rack on one skid.
export function moltenOxide(k: Kit) {
  // Skid.
  k.sides((s) => {
    k.box('metal', [3.9, 0.14, 0.1], [0, 0.23, s * 0.8], { color: '#b1b4b8' })
    k.box('metal', [3.9, 0.02, 0.16], [0, 0.3, s * 0.8], { color: TONE.steel })
    for (const x of [-1.8, -0.6, 0.6, 1.8]) {
      k.cyl('metal', 0.03, 0.03, 0.16, [x, 0.1, s * 0.8], { color: TONE.silver, seg: 10 })
      k.lathe(
        'metal',
        [
          [0.12, 0],
          [0.12, 0.02],
          [0.04, 0.05],
        ],
        [x, 0, s * 0.8],
        { color: TONE.steel, seg: 18 }
      )
    }
    for (const x of [-1.88, 1.88])
      k.torus('metal', 0.07, 0.016, [x, 0.36, s * 0.8], { color: TONE.yellow, seg: 18 })
  })
  for (const x of [-1.9, -1.0, 0, 0.9, 1.9])
    k.box('metal', [0.1, 0.12, 1.6], [x, 0.23, 0], { color: '#9ea1a5' })
  k.box('metal', [3.7, 0.02, 1.5], [0, 0.305, 0], { color: '#7e8185' })

  // The vessel on its three brackets: shell, girth flanges, sight port, pumping port.
  const vx = 0.35
  const vz = 0
  k.lathe(
    'metal',
    [
      [0.001, 0.42],
      [0.26, 0.45],
      [0.43, 0.54],
      [0.5, 0.68],
      [0.5, 1.56],
      [0.58, 1.565],
      [0.58, 1.63],
      [0.5, 1.632],
    ],
    [vx, 0, vz],
    { color: '#aeb1b5', seg: 56 }
  )
  k.lathe(
    'metal',
    [
      [0.5, 1.638],
      [0.58, 1.64],
      [0.58, 1.705],
      [0.5, 1.71],
      [0.4, 1.76],
      [0.001, 1.78],
    ],
    [vx, 0, vz],
    { color: '#bfc2c6', seg: 56 }
  )
  k.at([vx, 0, vz], [0, 0, 0], () => {
    k.around(20, () => {
      k.cyl('metal', 0.016, 0.016, 0.2, [0.545, 1.635, 0], { color: TONE.darkGrey, seg: 6 })
      block(k, 'metal', [0.045, 0.02, 0.045], [0.545, 1.72, 0], { color: TONE.steel })
    })
    // Cooling pipe wound round the shell, and the weld bands between its turns.
    for (let i = 0; i < 6; i++)
      k.torus('metal', 0.512, 0.017, [0, 0.76 + i * 0.075, 0], {
        rot: [PI / 2, 0, 0],
        color: TONE.copper,
        seg: 44,
      })
    band(k, 0.5, 1.32, 0.06, 0.012, { color: '#8e9195' })
    k.around(
      3,
      () => {
        k.box('metal', [0.16, 0.12, 0.12], [0.55, 0.62, 0], { color: TONE.steel })
        k.box('metal', [0.09, 0.32, 0.09], [0.6, 0.44, 0], { color: TONE.steel })
      },
      0.5
    )
    // Sight port, on the front quarter.
    k.at([0, 1.4, 0], [0, 0.55, 0], () => {
      k.cyl('metal', 0.12, 0.12, 0.18, [0.52, 0, 0], { rot: LAID, color: TONE.steel, seg: 28 })
      k.cyl('metal', 0.165, 0.165, 0.035, [0.61, 0, 0], { rot: LAID, color: TONE.silver, seg: 28 })
      k.cyl('gloss', 0.1, 0.1, 0.01, [0.63, 0, 0], {
        rot: LAID,
        color: '#e08a30',
        dust: 0,
        seg: 28,
      })
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * PI * 2
        k.cyl('metal', 0.012, 0.012, 0.02, [0.635, Math.cos(a) * 0.138, Math.sin(a) * 0.138], {
          rot: LAID,
          color: TONE.darkGrey,
          seg: 6,
        })
      }
    })
    // Lid: three ceramic feedthroughs carrying copper bars, a gauge tree, the oxygen take-off.
    for (const [i, z] of [-0.22, 0, 0.22].entries()) {
      const px = i === 1 ? 0.12 : -0.04
      k.cyl('metal', 0.085, 0.085, 0.035, [px, 1.79, z], { color: TONE.steel, seg: 24 })
      k.lathe(
        'paint',
        [
          [0.05, 1.8],
          [0.066, 1.83],
          [0.05, 1.86],
          [0.066, 1.89],
          [0.05, 1.92],
          [0.066, 1.95],
          [0.045, 1.99],
        ],
        [px, 0, z],
        { color: '#e0dccf', seg: 22 }
      )
      k.cyl('metal', 0.03, 0.03, 0.2, [px, 2.06, z], { color: TONE.copper, seg: 16 })
    }
    k.cyl('metal', 0.07, 0.07, 0.22, [-0.26, 1.84, 0], { color: TONE.steel, seg: 22 })
    k.cyl('metal', 0.1, 0.1, 0.03, [-0.26, 1.95, 0], { color: TONE.silver, seg: 22 })
  })
  // Bus bars: laminated copper over to the rack.
  const rack: V3 = [-1.42, 0, 0]
  for (const [i, z] of [-0.22, 0, 0.22].entries()) {
    const px = vx + (i === 1 ? 0.12 : -0.04)
    for (const y of [2.1, 2.135]) {
      k.box('metal', [px - rack[0] - 0.1, 0.018, 0.09], [(px + rack[0] + 0.1) / 2, y, z], {
        color: TONE.copper,
        chamfer: 0.003,
      })
    }
    k.box('metal', [0.02, 0.28, 0.09], [rack[0] + 0.13, 1.98, z], {
      color: TONE.copper,
      chamfer: 0.003,
    })
    k.cyl('paint', 0.035, 0.035, 0.2, [-0.52, 1.99, z], { color: '#e0dccf', seg: 14 })
  }
  k.box('metal', [0.07, 0.05, 0.66], [-0.52, 1.87, 0], { color: TONE.steel })
  k.sides((s) =>
    k.tube('metal', [-0.52, 0.32, s * 0.3], [-0.52, 1.87, s * 0.3], 0.026, { color: TONE.steel })
  )

  // Power rack: drawers, vents, breaker lamps, heat sink on the lid.
  k.at(rack, [0, 0, 0], () => {
    k.box('paint', [0.78, 1.5, 1.2], [0, 1.07, 0], { color: TONE.offWhite, chamfer: 0.025 })
    for (const [i, y] of [0.5, 0.82, 1.14, 1.46].entries()) {
      k.box('metal', [0.02, 0.28, 1.06], [0.395, y, 0], { color: i % 2 ? '#7d8084' : '#8f9296' })
      k.sides((s) => {
        k.box('metal', [0.7, 0.28, 0.02], [0, y, s * 0.605], {
          color: i % 2 ? '#a4a7aa' : '#b3b5b8',
        })
        for (const q of [-0.2, 0.2])
          k.box('metal', [0.14, 0.02, 0.03], [q, y - 0.05, s * 0.625], { color: TONE.darkGrey })
        for (let v = 0; v < 4; v++)
          block(k, 'metal', [0.46, 0.008, 0.006], [0, y + 0.03 + v * 0.022, s * 0.617], {
            color: TONE.black,
          })
      })
      k.box('metal', [0.03, 0.02, 0.3], [0.415, y - 0.05, 0.2], { color: TONE.darkGrey })
    }
    for (let i = 0; i < 13; i++)
      block(k, 'metal', [0.6, 0.12, 0.014], [-0.08, 1.88, -0.5 + i * 0.083], {
        color: TONE.aluminium,
      })
    k.path(
      'rubber',
      [
        [-0.36, 0.5, 0.4],
        [-0.5, 0.42, 0.42],
        [-0.48, 0.34, 0.2],
      ],
      0.03
    )
  })

  // Feed: a lidless hopper on legs, a gate valve, a short screw into the vessel's side.
  const hx = 1.45
  const hz = -0.34
  hopper(k, [hx, 0, hz], 0.36, 0.1, 2.0, 1.72, 1.28, '#b4b7ba')
  for (const [a, b] of [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ])
    k.tube(
      'metal',
      [hx + a * 0.38, 1.78, hz + b * 0.38],
      [hx + a * 0.38, 0.32, hz + b * 0.38],
      0.024,
      { color: TONE.steel }
    )
  for (const y of [0.8, 1.2])
    for (const s of [1, -1])
      k.tube('metal', [hx - 0.38, y, hz + s * 0.38], [hx + 0.38, y, hz + s * 0.38], 0.014, {
        color: TONE.steel,
        seg: 8,
      })
  k.cyl('metal', 0.09, 0.09, 0.2, [hx, 1.2, hz], { color: TONE.silver, seg: 20 })
  k.box('metal', [0.24, 0.05, 0.24], [hx, 1.2, hz], { color: TONE.steel })
  k.cyl('metal', 0.05, 0.05, 0.2, [hx + 0.18, 1.2, hz], { rot: LAID, color: TONE.red, seg: 14 })
  const mouth: V3 = [vx + 0.46, 1.2, vz - 0.14]
  k.tube('metal', [hx + 0.1, 1.04, hz], mouth, 0.075, { color: '#b9bcc0', seg: 22 })
  k.tube('metal', [hx + 0.1, 1.04, hz], [hx + 0.36, 1.0, hz - 0.05], 0.06, {
    color: TONE.darkGrey,
    seg: 18,
  })
  k.tube(
    'metal',
    [mouth[0] + 0.05, 1.195, mouth[2] - 0.01],
    [mouth[0] + 0.1, 1.185, mouth[2] - 0.02],
    0.12,
    { color: TONE.steel, seg: 22 }
  )

  // Oxygen: a wrapped tank in a saddle, line from the lid through a cooler and a pump.
  const ox: V3 = [1.42, 0.62, 0.42]
  k.lathe(
    'paint',
    [
      [0.001, -0.42],
      [0.14, -0.4],
      [0.22, -0.3],
      [0.24, -0.2],
      [0.24, 0.2],
      [0.22, 0.3],
      [0.14, 0.4],
      [0.001, 0.42],
    ],
    ox,
    { rot: LAID, color: '#c9d2d8', seg: 36 }
  )
  for (const q of [-0.18, 0.18]) {
    k.torus('metal', 0.245, 0.014, [ox[0] + q, ox[1], ox[2]], {
      rot: FORE,
      color: TONE.steel,
      seg: 32,
    })
    k.box('metal', [0.06, 0.2, 0.42], [ox[0] + q, 0.39, ox[2]], { color: TONE.steel })
  }
  k.cyl('metal', 0.035, 0.035, 0.1, [ox[0] - 0.46, ox[1], ox[2]], {
    rot: LAID,
    color: TONE.gold,
    seg: 12,
  })
  k.path(
    'metal',
    [
      [vx - 0.26, 1.97, 0],
      [vx - 0.25, 2.04, 0.1],
      [vx - 0.05, 2.06, 0.42],
      [vx + 0.3, 1.94, 0.62],
      [vx + 0.44, 1.1, 0.68],
      [vx + 0.5, 0.66, 0.6],
      [ox[0] - 0.46, ox[1], ox[2]],
    ],
    0.022,
    { color: TONE.silver, seg: 44 }
  )
  k.box('metal', [0.2, 0.36, 0.16], [vx + 0.44, 1.35, 0.68], { color: '#9ea1a5' })
  for (let i = 0; i < 6; i++)
    block(k, 'metal', [0.26, 0.012, 0.22], [vx + 0.44, 1.22 + i * 0.052, 0.68], {
      color: TONE.aluminium,
    })
  k.tube('metal', [vx + 0.44, 0.32, 0.7], [vx + 0.44, 1.2, 0.7], 0.022, { color: TONE.steel })
  k.box('paint', [0.34, 0.26, 0.26], [-0.42, 0.45, 0.6], { color: TONE.darkGrey })
  k.cyl('metal', 0.12, 0.12, 0.3, [-0.1, 0.45, 0.6], { rot: LAID, color: TONE.steel, seg: 24 })
  k.path(
    'metal',
    [
      [-0.02, 0.56, 0.58],
      [0.0, 0.72, 0.52],
      [0.06, 0.8, 0.42],
    ],
    0.045,
    { color: '#8e9195', seg: 14 }
  )
}

// Cislune's two machines for getting at ice and sorting soil. PERDEX is a percussive drum
// excavator (UCF Florida Space Institute); its shape is not published, so it follows the
// drum excavators NASA built, RASSOR and IPEx: a low rover with a pair of bucket drums at
// each end, turning against each other so that their pulls cancel. CISTORT is a sorter
// (NASA SBIR Phase II, 2026), also without a published shape: a shaking sieve over a
// magnetic drum, dropping into three bins.
export function perdex(k: Kit) {
  const x = 2.0
  const r = 0.4
  k.at([x, 0, 0], [0, 0, 0], () => {
    // Body: a low tray with two boxes and the drive tubes across it.
    k.box('paint', [1.06, 0.2, 0.66], [0, 0.56, 0], { color: TONE.offWhite })
    k.box('foil', [0.9, 0.08, 0.56], [0, 0.44, 0], { color: TONE.blackFoil })
    k.box('paint', [0.4, 0.26, 0.5], [0.28, 0.78, 0])
    k.box('paint', [0.4, 0.22, 0.5], [-0.28, 0.76, 0], { color: '#c6c8c6' })
    k.box('metal', [0.12, 0.12, 0.4], [0, 0.72, 0], { color: TONE.darkGrey })
    k.sides((s) => {
      k.box('metal', [0.9, 0.05, 0.03], [0, 0.6, s * 0.34], { color: TONE.steel })
      k.cyl('gloss', 0.035, 0.035, 0.02, [s * 0.05, 0.72, 0.21], { rot: [PI / 2, 0, 0], seg: 16 })
      for (const e of [1, -1]) {
        k.tube('paint', [e * 0.47, 0.5, s * 0.3], [e * 0.52, r, s * 0.6], 0.085)
        k.cyl('metal', 0.1, 0.1, 0.14, [e * 0.52, r, s * 0.58], {
          rot: [PI / 2, 0, 0],
          color: TONE.darkGrey,
          seg: 22,
        })
        ipexWheel(k, e * 0.52, s * 0.76, r, 0.26)
      }
    })
    k.path(
      'rubber',
      [
        [0.2, 0.92, 0.12],
        [0.1, 1.04, 0.16],
        [-0.12, 1.02, 0.1],
        [-0.24, 0.88, 0.06],
      ],
      0.018
    )
    lookout(k, 0.04, 0.8, -0.18, 0.56)
    // The front drums dig, held down; the back ones are carried high, full.
    drumArm(k, 1, 0.42, 1)
    drumArm(k, -1, 1.12, -1)
  })

  // The sorter: skid, feed hopper, shaking deck, magnetic drum, three chutes and bins.
  k.at([-2.35, 0, 0], [0, 0, 0], () => {
    k.sides((s) => {
      k.box('metal', [3.1, 0.12, 0.1], [0, 0.16, s * 0.72], { color: '#b1b4b8' })
      for (const q of [-1.4, 0, 1.4])
        k.lathe(
          'metal',
          [
            [0.13, 0],
            [0.13, 0.02],
            [0.05, 0.1],
          ],
          [q, 0, s * 0.72],
          { color: TONE.steel, seg: 18 }
        )
      for (const [q, h] of [
        [-1.35, 1.72],
        [0, 1.3],
        [1.1, 1.3],
      ])
        k.box('metal', [0.08, h, 0.08], [q, 0.2 + h / 2, s * 0.66], { color: TONE.aluminium })
      k.beam('metal', [-1.35, 0.3, s * 0.66], [0, 1.4, s * 0.66], 0.05, 0.05, { color: TONE.steel })
      k.beam('metal', [1.1, 0.3, s * 0.66], [0, 1.4, s * 0.66], 0.05, 0.05, { color: TONE.steel })
      k.box('metal', [1.2, 0.08, 0.08], [0.55, 1.5, s * 0.66], { color: TONE.aluminium })
    })
    for (const q of [-1.5, -0.5, 0.5, 1.5])
      k.box('metal', [0.1, 0.1, 1.44], [q, 0.16, 0], { color: '#9ea1a5' })
    hopper(k, [-0.98, 0, 0], 0.46, 0.14, 2.28, 1.98, 1.6, '#b4b7ba')
    k.sides((s) =>
      k.box('metal', [0.94, 0.08, 0.07], [-0.92, 1.92, s * 0.64], { color: TONE.steel })
    )
    for (const q of [-1.35, -0.5])
      k.box('metal', [0.07, 0.07, 1.3], [q, 1.92, 0], { color: TONE.steel })

    // The deck slopes away on four springs, two meshes one above the other.
    k.at([0.02, 1.42, 0], [0, 0, -0.16], () => {
      k.sides((s) => k.box('paint', [2.3, 0.26, 0.04], [0, 0, s * 0.52], { color: '#c8a62a' }))
      k.box('paint', [0.04, 0.26, 1.04], [-1.15, 0, 0], { color: '#c8a62a' })
      for (const [y, tone] of [
        [0.07, '#8f9296'],
        [-0.08, '#6f7276'],
      ] as const) {
        k.box('mesh', [2.26, 0.008, 1.0], [0, y, 0], { color: tone })
        for (let i = 0; i < 19; i++)
          rod(
            k,
            'metal',
            [-1.08 + i * 0.12, y + 0.008, -0.5],
            [-1.08 + i * 0.12, y + 0.008, 0.5],
            0.007,
            { color: TONE.silver }
          )
        for (const z of [-0.33, 0, 0.33])
          rod(k, 'metal', [-1.12, y + 0.012, z], [1.12, y + 0.012, z], 0.008, {
            color: TONE.silver,
          })
      }
      skin(
        k,
        'soil',
        (u, v) => [
          -1.08 + u * 1.3,
          0.085 + 0.09 * (1 - u) * Math.sin(v * PI) + 0.008 * Math.sin(u * 40 + v * 23),
          (v - 0.5) * 0.9 * (0.6 + 0.4 * u),
        ],
        steps(12),
        steps(8),
        { color: '#6b655d' }
      )
      // The shaker motor slung under it.
      k.cyl('metal', 0.1, 0.1, 0.5, [-0.35, -0.24, 0], {
        rot: [PI / 2, 0, 0],
        color: TONE.darkGrey,
        seg: 22,
      })
      k.box('metal', [0.3, 0.07, 0.6], [-0.35, -0.15, 0], { color: TONE.steel })
    })
    k.sides((s) => {
      for (const [q, y] of [
        [-0.9, 1.44],
        [0.96, 1.14],
      ]) {
        k.box('metal', [0.16, 0.05, 0.22], [q, y - 0.02 + 0.02, s * 0.62], { color: TONE.steel })
        for (let i = 0; i < 4; i++)
          k.torus('metal', 0.045, 0.013, [q, y - 0.05 - i * 0.042, s * 0.62], {
            rot: [PI / 2, 0, 0],
            color: TONE.steel,
            seg: 10,
          })
        k.box('metal', [0.2, 0.05, 0.16], [q, y - 0.22, s * 0.65], { color: TONE.darkGrey })
      }
    })

    // The magnetic drum catches what falls through, black, with a wiper and its motor.
    k.cyl('metal', 0.23, 0.23, 1.0, [0.32, 0.92, 0], {
      rot: [PI / 2, 0, 0],
      color: '#3c3e42',
      seg: 40,
    })
    for (const s of [1, -1])
      k.cyl('metal', 0.25, 0.25, 0.03, [0.32, 0.92, s * 0.51], {
        rot: [PI / 2, 0, 0],
        color: TONE.silver,
        seg: 40,
      })
    k.cyl('metal', 0.05, 0.05, 1.4, [0.32, 0.92, 0], {
      rot: [PI / 2, 0, 0],
      color: TONE.steel,
      seg: 16,
    })
    for (const s of [1, -1])
      k.box('metal', [0.16, 0.18, 0.08], [0.32, 0.92, s * 0.67], { color: TONE.grey })
    for (const s of [1, -1])
      k.box('metal', [0.1, 0.72, 0.06], [0.32, 0.56, s * 0.7], { color: TONE.steel })
    k.cyl('metal', 0.1, 0.1, 0.24, [0.32, 0.92, 0.84], {
      rot: [PI / 2, 0, 0],
      color: TONE.darkGrey,
      seg: 22,
    })
    k.beam('metal', [0.6, 0.72, 0], [0.5, 0.86, 0], 0.03, 0.96, { color: TONE.copper })

    // Three bins under three chutes: coarse off the end, magnetic, and the rest.
    const bin = (q: number, tone: string, fill: string) => {
      hopper(k, [q, 0, 0], 0.27, 0.22, 0.62, 0.56, 0.24, tone)
      skin(
        k,
        'soil',
        (u, v) => [
          q + (u - 0.5) * 0.48,
          0.6 + 0.09 * Math.max(Math.sin(u * PI), 0) * Math.max(Math.sin(v * PI), 0),
          (v - 0.5) * 0.48,
        ],
        steps(6),
        steps(6),
        { color: fill }
      )
      for (const s of [1, -1])
        k.torus('metal', 0.05, 0.012, [q, 0.52, s * 0.29], { color: TONE.darkGrey, seg: 16 })
    }
    bin(-0.52, '#a9acb0', '#8a837a')
    bin(0.62, '#8f9296', '#3a3836')
    bin(1.34, '#b9bcc0', '#6b655d')
    k.beam('mesh', [-0.5, 0.72, 0], [-0.1, 1.16, 0], 0.03, 0.44, { color: '#a4a7ab' })
    k.beam('mesh', [1.3, 0.76, 0], [1.16, 1.12, 0], 0.03, 0.5, { color: '#a4a7ab' })
    k.box('paint', [0.5, 0.62, 0.26], [-0.92, 0.6, 0.42], { color: TONE.offWhite })
    k.box('metal', [0.4, 0.36, 0.02], [-0.92, 0.66, 0.56], { color: TONE.grey })
    k.path(
      'rubber',
      [
        [-0.7, 0.8, 0.42],
        [-0.4, 0.96, 0.5],
        [0, 0.98, 0.78],
        [0.24, 0.96, 0.86],
      ],
      0.02
    )
  })
}

// The drum excavators' wheel: a plain rim, drilled spokes, deep treads.
function ipexWheel(k: Kit, x: number, z: number, r: number, w: number) {
  const s = z > 0 ? 1 : -1
  const yellow = '#a9acb0'
  k.at([x, r, z], [PI / 2, 0, 0], () => {
    const rr = r - 0.025
    k.lathe(
      'paint',
      [
        [rr - 0.05, -w / 2],
        [rr, -w / 2],
        [rr, w / 2],
        [rr - 0.05, w / 2],
      ],
      [0, 0, 0],
      { color: yellow, seg: 44 }
    )
    k.lathe(
      'paint',
      [
        [rr - 0.05, w / 2],
        [rr - 0.02, w / 2 - 0.03],
        [rr - 0.02, -w / 2 + 0.03],
        [rr - 0.05, -w / 2],
      ],
      [0, 0, 0],
      { color: shade(yellow, 0.8), seg: 44 }
    )
    k.around(18, () =>
      k.box('metal', [0.035, w * 1.02, 0.018], [r - 0.017, 0, 0], { color: TONE.grey })
    )
    k.around(18, () =>
      block(k, 'metal', [0.01, w * 0.8, 0.06], [rr + 0.004, 0, 0.06], { color: '#8d8a84' })
    )
    const y = s * w * 0.32
    k.at([0, y, 0], [PI / 2, 0, 0], () => {
      for (let i = 0; i < 6; i++)
        k.at([0, 0, 0], [0, 0, (i / 6) * PI * 2], () => {
          const hole = (cx: number, q: number): [number, number][] =>
            steps(6, 0, 1)
              .slice(0, 6)
              .map((t) => [cx + Math.cos(t * PI * 2) * q, Math.sin(t * PI * 2) * q])
          k.plate(
            'paint',
            [
              [0.05, -0.045],
              [rr - 0.03, -0.032],
              [rr - 0.03, 0.032],
              [0.05, 0.045],
            ],
            0.022,
            [0, 0, 0],
            { color: yellow, bevel: 0.003, holes: [hole(0.14, 0.018), hole(0.21, 0.016)] }
          )
        })
      k.cyl('paint', 0.075, 0.075, 0.05, [0, 0, 0], { rot: [PI / 2, 0, 0], color: yellow, seg: 26 })
      k.cyl('metal', 0.045, 0.045, 0.07, [0, 0, 0], {
        rot: [PI / 2, 0, 0],
        color: TONE.darkGrey,
        seg: 20,
      })
    })
  })
}

// One arm and its two bucket drums, `end` +1 in front, axle at height `y`.
function drumArm(k: Kit, end: 1 | -1, y: number, spin: 1 | -1) {
  const reach = Math.sqrt(1.02 ** 2 - (y - 0.62) ** 2)
  const ax = end * (0.42 + reach)
  const R = 0.36
  k.cyl('metal', 0.1, 0.1, 0.44, [end * 0.42, 0.62, 0], {
    rot: [PI / 2, 0, 0],
    color: TONE.darkGrey,
    seg: 22,
  })
  k.beam('paint', [end * 0.42, 0.62, 0], [ax, y, 0], 0.13, 0.11)
  k.box('metal', [0.16, 0.2, 0.1], [ax, y, 0], { color: TONE.steel })
  // The hammer that drives the drum's blows sits on the arm beside the axle.
  k.tube(
    'metal',
    [ax - end * 0.6, y + (0.62 - y) * 0.58 + 0.13, 0],
    [ax - end * 0.26, y + (0.62 - y) * 0.25 + 0.13, 0],
    0.05,
    { color: TONE.steel, seg: 18 }
  )
  k.sides((s) => {
    k.at([ax, y, s * 0.43], [PI / 2, 0, 0], () => {
      const h = 0.7
      k.lathe(
        'metal',
        [
          [R * 0.86, -h / 2],
          [R, -h / 2],
          [R, -h * 0.2],
          [R * 0.93, -h * 0.18],
          [R * 0.93, h * 0.16],
          [R, h * 0.18],
          [R, h / 2],
          [R * 0.86, h / 2],
        ],
        [0, 0, 0],
        { color: '#bcbfc3', seg: 44 }
      )
      for (const e of [1, -1]) {
        k.cyl('metal', R * 0.88, R * 0.88, 0.012, [0, e * (h / 2 - 0.004), 0], {
          color: '#9a9da2',
          seg: 40,
        })
        for (let i = 0; i < 5; i++) {
          // The curved lip lines on the end plates.
          const a = (i / 5) * PI * 2
          const pts = steps(4).map((t): V3 => {
            const q = a + spin * t * 1.1
            const rad = R * (0.25 + 0.62 * t)
            return [Math.cos(q) * rad, e * (h / 2 + 0.006), Math.sin(q) * rad]
          })
          for (let j = 0; j < 4; j++) {
            const [p, q] = [pts[j], pts[j + 1]]
            block(
              k,
              'metal',
              [0.014, 0.008, Math.hypot(q[0] - p[0], q[2] - p[2])],
              [(p[0] + q[0]) / 2, p[1], (p[2] + q[2]) / 2],
              { rot: [0, Math.atan2(q[0] - p[0], q[2] - p[2]), 0], color: TONE.silver }
            )
          }
        }
      }
      for (let i = 0; i < 15; i++)
        for (const e of [1, -1])
          block(
            k,
            'metal',
            [0.012, 0.02, 0.02],
            [
              Math.cos((i / 15) * PI * 2) * (R + 0.002),
              e * h * 0.46,
              Math.sin((i / 15) * PI * 2) * (R + 0.002),
            ],
            { rot: [0, (-i / 15) * PI * 2, 0], color: TONE.darkGrey }
          )
      // Scoops: two rows of long lips rising out of the drum like saw teeth, one row
      // stepped half a tooth round from the other.
      for (const [j, c] of [-0.25, 0.25].entries())
        for (let i = 0; i < 5; i++) {
          const a0 = ((i + j / 2) / 5) * PI * 2
          const lip = (u: number) => R * 0.985 + 0.085 * u ** 1.8
          const arc = (u: number) => a0 + spin * u * 0.98
          const at = (u: number, rad: number, v: number): V3 => [
            Math.cos(arc(u)) * rad,
            (c + (v - 0.5) * 0.44) * h,
            Math.sin(arc(u)) * rad,
          ]
          skin(k, 'mesh', (u, v) => at(Math.max(u, 0), lip(Math.max(u, 0)), v), steps(6), [0, 1], {
            color: '#d0d3d6',
          })
          for (const v of [0, 1])
            skin(
              k,
              'mesh',
              (u, q) => at(Math.max(u, 0), R * 0.94 + (lip(Math.max(u, 0)) - R * 0.94) * q, v),
              steps(6),
              [0, 1],
              { color: '#a9acb0' }
            )
          block(k, 'metal', [0.012, 0.44 * h, 0.03], at(0.99, lip(1), 0.5), {
            rot: [0, -arc(1), 0],
            color: TONE.steel,
          })
        }
    })
  })
}

// The China-Russia International Lunar Research Station. The partners name what comes
// first, a command centre, basic energy and telecommunications (ILRS guide for partners),
// and show it only in loose concept pictures, so no geometry is published. The layout is
// ours: five landed modules in a ring joined by covered ways under a central power mast,
// a separate dish tower, a field of panels, and stores already taken off their landers.
// Gold blanket and the red bands follow the partners' own spacecraft.
export function ilrs(k: Kit) {
  // Shifted so that the whole site, panels included, is centred.
  k.at([0, 0, -2.0], [0, 0, 0], () => ilrsStation(k))
}

function ilrsStation(k: Kit) {
  const ring = 5.5
  const n = 5
  const start = 0.0
  const spot = (i: number): [number, number, number] => {
    const a = start + (i / n) * PI * 2
    return [Math.cos(a) * ring, Math.sin(a) * ring, a]
  }
  for (let i = 0; i < n; i++) {
    const [x, z, a] = spot(i)
    k.at([x, 0, z], [0, -a, 0], () => k.at([0, 0, 0], [0, PI / 2, 0], () => stationModule(k, i)))
  }

  // Covered ways: ribbed tubes on props from the end of one module to the next.
  const axis = 1.75
  const end = 2.62
  for (let i = 0; i < n; i++) {
    const [x0, z0, a0] = spot(i)
    const [x1, z1, a1] = spot((i + 1) % n)
    const p: V3 = [x0 - Math.sin(a0) * end, axis, z0 + Math.cos(a0) * end]
    const q: V3 = [x1 + Math.sin(a1) * end, axis, z1 - Math.cos(a1) * end]
    const len = Math.hypot(q[0] - p[0], q[2] - p[2])
    k.at([p[0], 0, p[2]], [0, toward(q[0] - p[0], q[2] - p[2]), 0], () => {
      const pr: [number, number][] = []
      for (const t of steps(12)) pr.push([0.5 + 0.045 * (Math.round(t * 12) % 2), t * len])
      k.lathe('paint', pr, [0, axis, 0], { rot: LAID, color: '#a9aaa6', seg: 22 })
      for (const t of [0, 1]) {
        k.sphere('foil', 0.62, [t * len, axis, 0], { color: TONE.gold, seg: 14 })
        band(k, 0.6, 0, 0.12, 0.05, { rot: LAID, color: TONE.steel, seg: 24 }, [t * len, axis, 0])
      }
      for (const t of [0.5]) {
        k.torus('metal', 0.57, 0.03, [t * len, axis, 0], { rot: FORE, color: TONE.steel, seg: 28 })
        k.sides((s) => {
          k.tube('metal', [t * len, axis - 0.3, s * 0.48], [t * len, 0.05, s * 0.82], 0.045, {
            color: TONE.silver,
          })
          k.lathe(
            'metal',
            [
              [0.2, 0],
              [0.2, 0.03],
              [0.06, 0.1],
            ],
            [t * len, 0, s * 0.82],
            { color: TONE.steel, seg: 18 }
          )
        })
      }
    })
  }

  powerMast(k)
  k.at([-7.9, 0, -4.4], [0, 0.9, 0], () => dishTower(k))
  k.at([1.4, 0, 9.3], [0, 0, 0], () => panelField(k))

  // Stores off the landers: two frames of containers, a drum pallet, a power box.
  k.at([7.9, 0, -5.0], [0, 0.35, 0], () => {
    stores(k, 0, 0, '#cfcfca')
    stores(k, 0.1, 1.75, '#b9b7ad')
    k.at([0.05, 1.42, 0.2], [0, 0.06, 0], () => stores(k, 0, 0, '#c2c3bf', true))
  })
  k.at([-6.9, 0, 6.6], [0, -0.7, 0], () => {
    stores(k, 0, 0, '#c9c9c4')
    k.at([2.5, 0, 0.1], [0, 0, 0], () => {
      k.box('metal', [1.5, 0.12, 1.3], [0, 0.14, 0], { color: TONE.grey })
      for (const x of [-0.6, 0.6])
        k.box('metal', [0.1, 0.1, 1.3], [x, 0.05, 0], { color: TONE.darkGrey })
      for (const [x, z] of [
        [-0.38, -0.3],
        [0.38, -0.3],
        [-0.38, 0.32],
        [0.38, 0.32],
      ]) {
        k.cyl('foil', 0.27, 0.27, 0.72, [x, 0.57, z], {
          color: x > 0 ? TONE.gold : TONE.silver,
          seg: 28,
        })
        band(k, 0.27, 0.72, 0.05, 0.02, { color: TONE.steel, seg: 28 }, [x, 0, z])
        k.cyl('metal', 0.05, 0.05, 0.1, [x, 0.97, z], { color: TONE.darkGrey, seg: 12 })
      }
    })
  })
  k.at([-5.9, 0, -6.7], [0, 0.4, 0], () => {
    k.box('paint', [0.9, 1.0, 0.6], [0, 0.66, 0])
    k.box('metal', [0.7, 0.5, 0.02], [0, 0.76, 0.31], { color: TONE.grey })
    k.sides((s) => k.box('metal', [1.0, 0.16, 0.1], [0, 0.08, s * 0.24], { color: TONE.darkGrey }))
  })
  const cable = (pts: V3[]) =>
    k.path('rubber', pts, 0.045, { color: '#2a2b2e', seg: pts.length * 6, tight: 0.5 })
  cable([
    [-5.9, 0.4, -6.6],
    [-5.1, 0.05, -6.2],
    [-3.4, 0.05, -5.2],
    [-2.3, 0.05, -3],
    [-0.9, 0.3, -0.7],
  ])
  cable([
    [-6.2, 0.4, -6.6],
    [-7.1, 0.05, -6.0],
    [-7.7, 0.4, -4.6],
  ])
  cable([
    [0.6, 0.35, 0.9],
    [1.5, 0.05, 2.6],
    [1.0, 0.05, 5.0],
    [0.4, 0.05, 6.8],
    [0.4, 0.35, 8.0],
  ])
}

// One landed module lying along X on four sprung legs, its outer side toward +Z.
function stationModule(k: Kit, i: number) {
  const r = 1.12
  const y = 1.75
  const L = 2.05
  k.at([0, y, 0], [0, 0, 0], () => {
    k.lathe(
      'paint',
      [
        [r - 0.04, -L],
        [r, -L + 0.03],
        [r, L - 0.03],
        [r - 0.04, L],
      ],
      [0, 0, 0],
      { rot: LAID, color: i % 2 ? '#c3c4bf' : '#babbb7', seg: 32 }
    )
    k.sides((e) => {
      const cap: [number, number][] = [
        [r - 0.03, 0],
        [r - 0.02, 0.05],
        [0.98, 0.26],
        [0.72, 0.5],
        [0.58, 0.56],
      ]
      k.at([e * L, 0, 0], [0, e > 0 ? 0 : PI, 0], () => {
        k.lathe('foil', cap, [0, 0, 0], { rot: LAID, color: TONE.gold, seg: 32 })
        band(k, r - 0.02, 0.0, 0.14, 0.05, { rot: LAID, color: TONE.steel, seg: 32 })
      })
    })
    band(k, r - 0.005, 0, 0.42, 0.02, { rot: LAID, color: '#9c1f22', seg: 32 })
    for (const x of [-1.3, 1.3])
      band(k, r - 0.005, x, 0.07, 0.025, { rot: LAID, color: TONE.grey, seg: 32 })
    for (let q = 0; q < 6; q++)
      k.at([0, 0, 0], [0.4 + (q / 6) * PI * 2, 0, 0], () => {
        for (const x of [-0.98, 0.98])
          block(k, 'metal', [0.66, 0.02, 0.03], [x, r + 0.004, 0], { color: TONE.grey })
      })
    // Portholes on both flanks; the command module has a row of them and a bay.
    k.sides((s) => {
      for (const x of i === 0 ? [-1.68, -0.98, 0.98, 1.68] : [-0.98, 0.98])
        k.at([x, 0.32, 0], [s > 0 ? 0 : PI, 0, 0], () =>
          k.at([0, 0, 0], [-0.28, 0, 0], () => {
            k.cyl('metal', 0.23, 0.25, 0.08, [0, 0, r + 0.0], {
              rot: [PI / 2, 0, 0],
              color: TONE.steel,
              seg: 16,
            })
            k.cyl('gloss', 0.17, 0.17, 0.02, [0, 0, r + 0.04], { rot: [PI / 2, 0, 0], seg: 16 })
          })
        )
    })
    // Handrails, a radiator along the top, a box of valves, an antenna or two.
    k.sides((s) => {
      k.path(
        'metal',
        [
          [-1.7, r * 0.72, s * r * 0.72],
          [-1.66, r * 0.8, s * r * 0.8],
          [1.66, r * 0.8, s * r * 0.8],
          [1.7, r * 0.72, s * r * 0.72],
        ],
        0.016,
        { color: TONE.yellow, seg: 12, tight: 0.05 }
      )
    })
    k.at([0, r + 0.2, 0], [0, 0, 0], () => {
      for (const x of [-1.0, 1.0]) {
        k.box('paint', [1.2, 0.03, 1.15], [x, 0.02, 0], { color: '#d2d3cf' })
        for (let q = 0; q < 6; q++)
          block(k, 'metal', [0.02, 0.012, 1.1], [x - 0.5 + q * 0.2, 0.04, 0], { color: TONE.steel })
        for (const z of [-0.4, 0.4])
          k.tube('metal', [x, -0.26, z * 0.9], [x, 0.01, z], 0.025, { color: TONE.steel, seg: 8 })
      }
      k.box('foil', [0.46, 0.34, 0.6], [0, 0.0, 0], { color: TONE.gold, chamfer: 0.05 })
      rod(k, 'metal', [0.12, 0.1, 0.2], [0.12, 1.1 + 0.3 * chance(i), 0.2], 0.014, {
        color: TONE.silver,
      })
      if (i === 0) {
        k.cyl('metal', 0.05, 0.06, 0.5, [-0.12, 0.3, -0.16], { color: TONE.darkGrey, seg: 14 })
        k.dish('metal', 0.42, 0.13, [-0.1, 0.58, -0.16], {
          rot: [0.9, 0, 0.3],
          color: TONE.offWhite,
          back: TONE.grey,
        })
      }
    })
  })
  for (const x of [-1.35, 1.35])
    k.sides((s) => {
      const f: V3 = [x * 1.12, 0, s * 1.5]
      k.tube('foil', [x, 1.15, s * 0.86], [f[0], 0.16, f[2]], 0.065, { color: TONE.gold })
      k.tube('metal', [x * 0.6, 0.82, s * 0.6], [f[0] - x * 0.05, 0.42, f[2] - s * 0.16], 0.03, {
        color: TONE.steel,
        seg: 8,
      })
      k.tube('metal', [x, 0.72, s * 0.3], [f[0], 0.34, f[2] - s * 0.1], 0.03, {
        color: TONE.steel,
        seg: 8,
      })
      k.lathe(
        'metal',
        [
          [0.001, 0],
          [0.24, 0],
          [0.27, 0.05],
          [0.1, 0.1],
          [0.07, 0.2],
        ],
        f,
        { color: TONE.steel, seg: 16 }
      )
      block(k, 'metal', [0.26, 0.2, 0.14], [x, 1.16, s * 0.9], { color: TONE.darkGrey })
    })
  // The command module's way out: a door in its outer flank, a landing and a stair.
  if (i === 0)
    k.at([0, 0, r], [0, 0, 0], () => {
      k.lathe(
        'paint',
        [
          [0.78, -0.35],
          [0.78, 0.42],
          [0.72, 0.46],
          [0.001, 0.46],
        ],
        [0, y - 0.05, 0],
        { rot: [PI / 2, 0, 0], color: '#c3c4bf', seg: 40 }
      )
      k.at([0, y - 0.05, 0.45], [0, 0, 0], () => hatch(k, 0.72, 1.12))
      k.at([0, 0, 0.42], [0, 0, 0], () => stair(k, 0.9, 0.94))
      k.sides((s) =>
        k.tube('metal', [s * 0.44, 0.94, 0.74], [s * 0.44, 0.04, 0.84], 0.03, {
          color: TONE.silver,
          seg: 10,
        })
      )
    })
}

// The mast in the middle: braced foot, tapering tube, six panels opened like a flower.
function powerMast(k: Kit) {
  const h = 6.4
  k.around(
    4,
    () => {
      k.beam('metal', [0.4, 1.3, 0], [1.55, 0.12, 0], 0.14, 0.12, { color: TONE.steel })
      k.beam('metal', [0.4, 0.3, 0], [1.5, 0.14, 0], 0.1, 0.1, { color: TONE.steel })
      k.lathe(
        'metal',
        [
          [0.32, 0],
          [0.32, 0.04],
          [0.1, 0.14],
        ],
        [1.55, 0, 0],
        { color: TONE.steel, seg: 24 }
      )
    },
    PI / 4
  )
  k.lathe(
    'paint',
    [
      [0.52, 0.14],
      [0.52, 1.5],
      [0.42, 1.62],
      [0.34, h - 0.5],
      [0.44, h - 0.42],
      [0.44, h],
      [0.3, h + 0.12],
      [0.001, h + 0.12],
    ],
    [0, 0, 0],
    { color: '#c3c4bf', seg: 40 }
  )
  for (const y of [1.0, 2.6, 4.2])
    band(k, y < 1.6 ? 0.515 : 0.42 - (y - 1.62) * 0.019, y, 0.2, 0.012, {
      color: '#9c1f22',
      seg: 36,
    })
  for (const y of [1.8, 3.4, 5.0])
    band(k, 0.42 - (y - 1.62) * 0.019, y, 0.08, 0.05, { color: TONE.steel, seg: 32 })
  k.sides((s) =>
    k.path(
      'rubber',
      [
        [s * 0.55, 0.5, 0.1],
        [s * 0.54, 1.5, 0.1],
        [s * 0.42, 1.9, 0.1],
        [s * 0.37, h - 0.6, 0.1],
      ],
      0.028
    )
  )
  k.box('paint', [0.4, 0.8, 0.5], [0.6, 0.72, 0], { color: TONE.offWhite })
  const long = 5.2
  k.around(6, () => {
    k.at([0.42, h - 0.2, 0], [0, 0, 0.42], () => {
      k.cyl('metal', 0.08, 0.08, 0.5, [0, 0, 0], {
        rot: [PI / 2, 0, 0],
        color: TONE.darkGrey,
        seg: 18,
      })
      k.beam('metal', [0, 0, 0], [0.62, 0, 0], 0.16, 0.12, { color: TONE.steel })
      // Three leaves, each a little wider than the one before it.
      for (const [j, a, b] of [
        [0, 0.52, 0.72],
        [1, 0.74, 0.92],
        [2, 0.94, 1.08],
      ]) {
        const p = 0.6 + (j * long) / 3
        const q = p + long / 3 - 0.05
        const o: [number, number][] = [
          [p, -a],
          [q, -b],
          [q, b],
          [p, a],
        ]
        k.plate('foil', o, 0.04, [0, -0.01, 0], {
          rot: [-PI / 2, 0, 0],
          color: TONE.gold,
          bevel: 0.006,
        })
        k.at([0, 0.016, 0], [-PI / 2, 0, 0], () => {
          const m = 0.035
          for (const s of [1, -1] as const) {
            const near = 0.02 * s
            const c: [number, number][] =
              s > 0
                ? [
                    [p + m, a - m],
                    [q - m, b - m],
                    [q - m, near],
                    [p + m, near],
                  ]
                : [
                    [p + m, near],
                    [q - m, near],
                    [q - m, -b + m],
                    [p + m, -a + m],
                  ]
            k.trapezoid('cells', c[0], c[1], c[2], c[3], 0, { color: '#1a2450' })
          }
        })
        if (j)
          k.sides((s) =>
            k.cyl('metal', 0.035, 0.035, 0.12, [p - 0.02, -0.01, s * a * 0.7], {
              rot: LAID,
              color: TONE.steel,
              seg: 10,
            })
          )
      }
      k.sides((s) =>
        k.beam('metal', [0.5, -0.05, s * 0.2], [long + 0.5, -0.05, s * 0.5], 0.05, 0.05, {
          color: TONE.steel,
        })
      )
      k.tube('metal', [2.2, -0.06, 0], [-0.55, -1.07, 0], 0.03, { color: TONE.silver, seg: 8 })
    })
  })
  k.cyl('metal', 0.1, 0.14, 0.4, [0, h + 0.28, 0], { color: TONE.darkGrey, seg: 20 })
  k.box('paint', [0.3, 0.22, 0.3], [0, h + 0.56, 0], { color: TONE.offWhite })
  for (const [x, z, t] of [
    [0.1, 0.1, 1.6],
    [-0.1, 0.06, 1.1],
    [0, -0.12, 0.8],
  ])
    rod(k, 'metal', [x, h + 0.6, z], [x, h + 0.6 + t, z], 0.014, { color: TONE.silver })
}

// The dish tower, guyed, its reflector turned low toward Earth.
function dishTower(k: Kit) {
  const h = 5.3
  lattice(k, [0, 0.25, 0], [0, h, 0], 0.34, 9)
  k.box('metal', [0.9, 0.16, 0.9], [0, 0.2, 0], { color: TONE.steel })
  k.around(
    3,
    () => {
      k.beam('metal', [0.36, 0.2, 0], [1.0, 0.1, 0], 0.12, 0.1, { color: TONE.steel })
      k.lathe(
        'metal',
        [
          [0.22, 0],
          [0.22, 0.03],
          [0.07, 0.1],
        ],
        [1.0, 0, 0],
        { color: TONE.steel, seg: 20 }
      )
      rod(k, 'metal', [0.12, h * 0.72, 0], [1.95, 0.1, 0], 0.012, { color: TONE.silver })
      k.cyl('metal', 0.03, 0.05, 0.3, [1.95, 0.1, 0], { color: TONE.darkGrey, seg: 10 })
    },
    0.4
  )
  k.cyl('metal', 0.2, 0.24, 0.24, [0, h + 0.1, 0], { color: TONE.darkGrey, seg: 24 })
  k.box('metal', [0.3, 0.44, 0.36], [0, h + 0.4, 0], { color: TONE.steel })
  k.at([0.2, h + 0.5, 0], [0, 0, -1.25], () => {
    k.dish('metal', 1.45, 0.42, [0, 0.12, 0], { color: TONE.offWhite, back: '#b1b3b1' })
    k.around(8, () =>
      k.beam('metal', [0.16, 0.02, 0], [1.2, 0.3, 0], 0.03, 0.08, { color: TONE.steel })
    )
    k.cyl('metal', 0.18, 0.24, 0.2, [0, 0.04, 0], { color: TONE.darkGrey, seg: 24 })
  })
  k.box('paint', [0.6, 0.8, 0.5], [0.0, 0.7, -0.66], { color: TONE.offWhite })
}

// Three rows of flat panels leaned toward the sun on plain trestles.
function panelField(k: Kit) {
  for (const x of [1.3, -1.1])
    k.at([x, 0, 0], [0, 0, 0], () => {
      k.at([0, 1.12, 0], [0, 0, -1.02], () => {
        for (let i = 0; i < 4; i++)
          k.panel([1.7, 1.42], [0, 0, -2.2 + i * 1.46], {
            rot: [-PI / 2, 0, 0],
            color: '#1a2450',
            back: TONE.gold,
            frame: TONE.steel,
            t: 0.04,
          })
        for (const q of [-0.5, 0.5])
          k.box('metal', [0.06, 0.07, 5.8], [q, -0.06, 0], { color: TONE.steel })
      })
      for (const z of [-2.2, 0, 2.2]) {
        k.tube('metal', [0.2, 0.7, z], [0.34, 0.05, z], 0.035, { color: TONE.silver })
        k.tube('metal', [-0.26, 1.48, z], [-0.72, 0.05, z], 0.035, { color: TONE.silver })
        k.beam('metal', [0.4, 0.05, z], [-0.8, 0.05, z], 0.14, 0.05, { color: TONE.grey })
      }
    })
}

// A cargo container: corner posts, ribbed sides, lifting eyes.
function stores(k: Kit, x: number, z: number, tone: string, small = false) {
  const [L, H, W] = small ? [1.6, 0.8, 1.1] : [2.3, 1.2, 1.35]
  const y0 = small ? 0 : 0.2
  k.at([x, y0, z], [0, 0, 0], () => {
    k.box('paint', [L - 0.06, H - 0.06, W - 0.06], [0, H / 2, 0], { color: tone })
    for (const a of [1, -1])
      for (const b of [1, -1]) {
        block(k, 'metal', [0.09, H, 0.09], [(a * (L - 0.06)) / 2, H / 2, (b * (W - 0.06)) / 2], {
          color: TONE.steel,
        })
        block(k, 'metal', [0.14, 0.09, 0.14], [(a * (L - 0.06)) / 2, H, (b * (W - 0.06)) / 2], {
          color: TONE.darkGrey,
        })
        if (!small)
          block(k, 'metal', [0.2, 0.2, 0.2], [(a * (L - 0.3)) / 2, -0.1, (b * (W - 0.2)) / 2], {
            color: TONE.darkGrey,
          })
      }
    k.sides((s) => {
      for (const y of [0.04, H - 0.04])
        k.box('metal', [L - 0.1, 0.07, 0.07], [0, y, (s * (W - 0.05)) / 2], { color: TONE.steel })
      const ribs = small ? 4 : 7
      for (let i = 0; i < ribs; i++)
        block(
          k,
          'paint',
          [0.06, H - 0.2, 0.05],
          [-L / 2 + ((i + 1) * L) / (ribs + 1), H / 2, (s * (W - 0.05)) / 2],
          { color: shade(tone, 0.88) }
        )
    })
    k.box('metal', [0.02, H * 0.7, 0.05], [L / 2 - 0.02, H / 2, 0], { color: TONE.darkGrey })
    k.sides((s) => {
      k.box('paint', [0.02, H - 0.2, W / 2 - 0.12], [L / 2 - 0.024, H / 2, (s * W) / 4], {
        color: shade(tone, 0.94),
      })
      rod(k, 'metal', [L / 2, 0.16, s * 0.14], [L / 2, H - 0.12, s * 0.14], 0.016, {
        color: TONE.steel,
      })
    })
  })
}

export const BASE: Record<string, { build: (k: Kit) => void; sizeM: number }> = {
  'nasa-artemis-base-camp': { build: moonBase, sizeM: 33.4 },
  'thales-mph': { build: mph, sizeM: 15.4 },
  'sierra-space-life': { build: life, sizeM: 10.4 },
  'blue-origin-blue-alchemist': { build: blueAlchemist, sizeM: 19.6 },
  'sierra-space-carbothermal': { build: carbothermal, sizeM: 8.2 },
  'ai-spacefactory-react': { build: lina, sizeM: 14.2 },
  'icon-project-olympus': { build: olympus, sizeM: 14.8 },
  'astroport-lunatron': { build: brickbot, sizeM: 13.9 },
  'redwire-mason': { build: mason, sizeM: 13.6 },
  'astrobotic-additive-construction': { build: binderPad, sizeM: 14.2 },
  'lunar-resources-mre': { build: moltenOxide, sizeM: 4.3 },
  'cislune-lunar-isru': { build: perdex, sizeM: 7.9 },
  ilrs: { build: ilrs, sizeM: 21.6 },
}
