// Landers, each to its operator's published design. Real metres, +X the best-lit side.
import * as THREE from 'three'
import { Kit, TONE, type Finish, type V3 } from '../hardwareKit'

type P2 = [number, number]
type SkinOpts = { color?: string; dust?: number; closed?: boolean }

const TAU = Math.PI * 2
const DEG = Math.PI / 180
const HERE = new THREE.Matrix4()
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const mix = (a: V3, b: V3, t: number): V3 => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
]

/** The point at azimuth `deg` (counter-clockwise from above, 0 = +X), radius `r`. */
const polar = (deg: number, r: number, y: number): V3 => [
  Math.cos(deg * DEG) * r,
  y,
  -Math.sin(deg * DEG) * r,
]

// Smooth 3D noise in -1..1, for blanket that is never quite flat.
const hash = (x: number, y: number, z: number) => {
  let h = (x * 374761393 + y * 668265263 + z * 1274126177) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}
function noise(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)]
  const s = (t: number) => t * t * (3 - 2 * t)
  const [u, v, w] = [s(x - i), s(y - j), s(z - k)]
  const row = (b: number, c: number) => lerp(hash(i, j + b, k + c), hash(i + 1, j + b, k + c), u)
  return lerp(lerp(row(0, 0), row(1, 0), v), lerp(row(0, 1), row(1, 1), v), w) * 2 - 1
}

/** Folds: noise with its valleys pulled sharp, the way a hung blanket creases. */
const folds = (p: V3, perM: number) =>
  0.6 - 1.7 * Math.abs(noise(p[0] * perM + 9.1, p[1] * perM * 0.8 + 3.7, p[2] * perM + 5.3))

/** Everything in `fn` turned so that its own +X points at azimuth `deg`. */
const toward = (k: Kit, deg: number, fn: () => void) => k.at([0, 0, 0], [0, deg * DEG, 0], fn)

/** A wall seen from outside: +Z out at azimuth `deg`, +X to the right, `d` from the axis. */
const wall = (k: Kit, deg: number, d: number, y: number, fn: () => void, lean = 0) =>
  k.at([0, 0, 0], [0, deg * DEG + Math.PI / 2, 0], () => k.at([0, y, d], [lean, 0, 0], fn))

/** A curved sheet from a formula. `u` runs to the right seen from outside, `v` up. */
function skin(
  k: Kit,
  f: Finish,
  nu: number,
  nv: number,
  at: (u: number, v: number) => V3,
  o: SkinOpts = {}
) {
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const id = (i: number, j: number) => j * (nu + 1) + i
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      pos.push(...at(i / nu, j / nv))
      uv.push(i / nu, j / nv)
      if (i < nu && j < nv)
        idx.push(id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j), id(i + 1, j + 1), id(i, j + 1))
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  if (o.closed) {
    const n = g.attributes.normal
    for (let j = 0; j <= nv; j++) {
      const [a, b] = [id(0, j), id(nu, j)]
      const s = new THREE.Vector3().fromBufferAttribute(n, a)
      s.add(new THREE.Vector3().fromBufferAttribute(n, b)).normalize()
      n.setXYZ(a, s.x, s.y, s.z)
      n.setXYZ(b, s.x, s.y, s.z)
    }
  }
  return k.add(f, g, HERE, o)
}

/** Blanket wrapped round a drum: `profile` is [radius, height] from the bottom up. */
function drum(
  k: Kit,
  f: Finish,
  profile: P2[],
  o: SkinOpts & {
    from?: number
    to?: number
    seg?: number
    rows?: number
    fold?: number
    perM?: number
  } = {}
) {
  const [from, to] = [o.from ?? 0, o.to ?? 360]
  const full = to - from >= 360
  const seg = o.seg ?? 64
  const rows = o.rows ?? 4
  const n = (profile.length - 1) * rows
  skin(
    k,
    f,
    seg,
    n,
    (u, v) => {
      const s = Math.min(v * (profile.length - 1), profile.length - 1.0001)
      const i = Math.floor(s)
      const r = lerp(profile[i][0], profile[i + 1][0], s - i)
      const p = polar(
        full && u === 1 ? from : lerp(from, to, u),
        r,
        lerp(profile[i][1], profile[i + 1][1], s - i)
      )
      const pin = Math.min(1, v * n, (1 - v) * n) // hems stay where they are taped
      const q = 1 + ((o.fold ?? 0) * folds(p, o.perM ?? 1.6) * pin) / Math.max(r, 0.01)
      return [p[0] * q, p[1], p[2] * q]
    },
    { ...o, closed: full }
  )
}

/** A quilted patch between four corners (tl, tr, br, bl seen from outside). */
function quilt(
  k: Kit,
  f: Finish,
  [tl, tr, br, bl]: V3[],
  o: SkinOpts & { puff?: number; fold?: number; perM?: number; n?: number; m?: number } = {}
) {
  const a = new THREE.Vector3(...tr).sub(new THREE.Vector3(...bl))
  const b = new THREE.Vector3(...tl).sub(new THREE.Vector3(...br))
  const n = a.cross(b).normalize()
  skin(
    k,
    f,
    o.n ?? 10,
    o.m ?? o.n ?? 10,
    (u, v) => {
      const p = mix(mix(bl, br, u), mix(tl, tr, u), v)
      const edge = Math.min(1, 6 * Math.min(u, 1 - u, v, 1 - v))
      const d =
        (o.puff ?? 0) * Math.sin(Math.PI * u) * Math.sin(Math.PI * v) +
        (o.fold ?? 0) * folds(p, o.perM ?? 2.4) * edge
      return [p[0] + n.x * d, p[1] + n.y * d, p[2] + n.z * d]
    },
    o
  )
}

/** A flat-sided drum with crisp corners: `n` faces, the first corner at azimuth `turn`. */
function prism(
  k: Kit,
  f: Finish,
  n: number,
  [rBottom, y0]: P2,
  [rTop, y1]: P2,
  turn: number,
  o: SkinOpts & { caps?: boolean } = {}
) {
  const pos: number[] = []
  const tri = (...p: V3[]) => p.forEach((q) => pos.push(...q))
  for (let i = 0; i < n; i++) {
    const [a, b] = [turn + (i / n) * 360, turn + ((i + 1) / n) * 360]
    const [p, q, r, s] = [
      polar(a, rBottom, y0),
      polar(b, rBottom, y0),
      polar(b, rTop, y1),
      polar(a, rTop, y1),
    ]
    tri(p, q, r, p, r, s)
    if (o.caps !== false) tri(s, r, [0, y1, 0], q, p, [0, y0, 0])
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return k.add(f, g, HERE, o)
}

/** Single solar cells with clipped corners, laid in a grid on local +Z at depth `z`. */
function cellGrid(
  k: Kit,
  [x0, x1]: P2,
  [y0, y1]: P2,
  cols: number,
  rows: number,
  z: number,
  o: SkinOpts & { gap?: number; clip?: number; on?: (x: number, y: number) => boolean } = {}
) {
  const pos: number[] = []
  const nor: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const [w, h] = [(x1 - x0) / cols, (y1 - y0) / rows]
  const gap = o.gap ?? 0.005
  const c = o.clip ?? Math.min(w, h) * 0.18
  const [hx, hy] = [w / 2 - gap / 2, h / 2 - gap / 2]
  const ring: P2[] = [
    [-hx + c, -hy],
    [hx - c, -hy],
    [hx, -hy + c],
    [hx, hy - c],
    [hx - c, hy],
    [-hx + c, hy],
    [-hx, hy - c],
    [-hx, -hy + c],
  ]
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const [x, y] = [x0 + (i + 0.5) * w, y0 + (j + 0.5) * h]
      if (o.on && ![-1, 1].every((s) => [-1, 1].every((t) => o.on!(x + s * hx, y + t * hy))))
        continue
      const at = pos.length / 3
      for (const [dx, dy] of ring) {
        pos.push(x + dx, y + dy, z)
        nor.push(0, 0, 1)
        // The shader reads one shade and tilt per cell from these.
        uv.push((i + 0.5) * 0.08, (j + 0.5) * 0.04)
      }
      for (let n = 2; n < 8; n++) idx.push(at, at + n - 1, at + n)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  return k.add('cells', g, HERE, o)
}

const inside = (poly: P2[], x: number, y: number) => {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [[ax, ay], [bx, by]] = [poly[i], poly[j]]
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit
  }
  return hit
}

/** A tank with domed ends, standing up: `h` over the domes, `dome` the height of each. */
function tank(
  k: Kit,
  f: Finish,
  r: number,
  h: number,
  pos: V3,
  o: SkinOpts & { rot?: V3; dome?: number; seg?: number } = {}
) {
  const dome = o.dome ?? r * 0.7
  const cap = [0.02, 0.35, 0.62, 0.82, 0.95, 1]
  const up = cap.map((q): P2 => [q * r, dome * (1 - Math.sqrt(1 - q * q)) - h / 2])
  const down = [...up].reverse().map(([x, y]): P2 => [x, -y])
  k.lathe(f, [...up, ...down], pos, { ...o, seg: o.seg ?? 40 })
}

/** An engine bell, open downwards: exit radius `re` at the bottom of `pos`. */
function bell(
  k: Kit,
  rt: number,
  re: number,
  h: number,
  pos: V3,
  color: string = TONE.steel,
  rot?: V3
) {
  k.at(pos, rot ?? [0, 0, 0], () => {
    const curve = [0, 0.12, 0.3, 0.52, 0.76, 1].map(
      (t): P2 => [rt + (re - rt) * Math.pow(t, 0.62), h * (1 - t)]
    )
    const seg = re > 0.25 ? 40 : re > 0.12 ? 20 : 12
    k.lathe('metal', [...curve].reverse(), [0, 0, 0], { color, seg })
    k.lathe(
      'metal',
      curve.map(([r, y]): P2 => [r * 0.95, y]),
      [0, 0, 0],
      { color: TONE.darkGrey, seg }
    )
    if (re > 0.12) band(k, 'metal', re, re * 0.03, re * 0.06, [0, 0, 0], { color, seg })
    k.cyl('metal', rt * 1.5, rt * 1.05, h * 0.16, [0, h * 1.07, 0], {
      color: TONE.titanium,
      seg: re > 0.12 ? 14 : 8,
    })
  })
}

/** Small thrusters on a block; each direction is where one points. */
function thrusters(k: Kit, pos: V3, dirs: V3[], s: number, block: string = TONE.gold) {
  k.at(pos, [0, 0, 0], () => {
    k.box('foil', [s, s, s], [0, 0, 0], { color: block, chamfer: s * 0.2 })
    for (const d of dirs) {
      const v = new THREE.Vector3(...d).normalize()
      const at = (t: number): V3 => [v.x * t, v.y * t, v.z * t]
      k.tube('metal', at(s * 0.45), at(s * 0.8), s * 0.16, { color: TONE.steel, seg: 10 })
      k.tube('metal', at(s * 0.8), at(s * 1.5), s * 0.14, {
        r2: s * 0.36,
        color: TONE.steel,
        seg: 14,
      })
    }
  })
}

/** A raised strap or hem round a vertical cylinder. */
const band = (
  k: Kit,
  f: Finish,
  r: number,
  y: number,
  h: number,
  pos: V3,
  o: SkinOpts & { seg?: number } = {}
) =>
  k.lathe(
    f,
    [
      [r, y - h / 2],
      [r + h * 0.4, y],
      [r, y + h / 2],
    ],
    pos,
    { seg: 40, ...o }
  )

// Hole shapes: how far out the rim lies, as a fraction, in the direction of a point.
// `c` cuts the slot's corners: 0 square, 1 a diamond.
const slot =
  (w: number, h: number, c: number) =>
  ([x, y]: P2) => {
    const [a, b] = [Math.abs(x) / w, Math.abs(y) / h]
    return 1 / Math.max(a, b, (a + b) / (2 - c), 1e-6)
  }
const oval =
  (w: number, h: number) =>
  ([x, y]: P2) =>
    1 / Math.max(Math.hypot(x / w, y / h), 1e-6)

/**
 * A piece of curved wall with a hole through it: the wall between azimuth `az` +- `hw`
 * metres of arc, the hole's edge turned inward to `inner`, and a back to it if wanted.
 */
function opening(
  k: Kit,
  f: Finish,
  o: {
    r: number | ((y: number) => number)
    az: number
    y: number
    hw: number
    hh: number
    cut: (p: P2) => number
    inner: number
    color?: string
    lip?: string
    back?: string
    backFinish?: Finish
    n?: P2
    rings?: number
    fold?: number
    dust?: number
  }
) {
  const [ny, nx] = o.n ?? [8, 8]
  const rim: P2[] = []
  const side = (a: P2, b: P2, n: number) => {
    for (let i = 0; i < n; i++) rim.push([lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)])
  }
  // Clockwise seen from outside, so a one-sided finish faces out.
  side([-o.hw, -o.hh], [-o.hw, o.hh], ny)
  side([-o.hw, o.hh], [o.hw, o.hh], nx)
  side([o.hw, o.hh], [o.hw, -o.hh], ny)
  side([o.hw, -o.hh], [-o.hw, -o.hh], nx)
  rim.push(rim[0])
  const N = rim.length - 1
  const wallR = (y: number) => (typeof o.r === 'number' ? o.r : o.r(y))
  const turn = (typeof o.r === 'number' ? o.r : o.r(o.y)) * DEG
  const p = (u: number) => rim[Math.round(u * N)]
  const at = (u: number, t: number, off: number, inner = false): V3 => {
    const [x, y] = [p(u)[0] * t, o.y + p(u)[1] * t]
    const q = polar(o.az + x / turn, 1, y)
    const r = inner
      ? o.inner
      : wallR(y) +
        off +
        (off ? 0 : (o.fold ?? 0) * folds([q[0] * 1.6, y, q[2] * 1.6], 2.1) * (t < 1 ? 1 : 0))
    return [q[0] * r, y, q[2] * r]
  }
  const look = { color: o.color, dust: o.dust }
  skin(k, f, N, o.rings ?? 1, (u, v) => at(u, lerp(o.cut(p(u)), 1, v), 0), look)
  skin(k, f, N, 1, (u, v) => at(u, o.cut(p(u)), 0.001, v < 1), { ...look, color: o.lip ?? o.color })
  if (o.back)
    skin(
      k,
      o.backFinish ?? 'paint',
      N,
      1,
      (u, v) => at(u, Math.max(1e-3, o.cut(p(u)) * v), 0, true),
      {
        color: o.back,
        dust: o.dust,
      }
    )
}

// Blue Moon MK1 "Endurance", Blue Origin. 8.05 m tall is published, taken here as the height
// of the fittings on the deck; the raised crane stands above that. The rest is read off the
// photographs of the flight article (NASA, 2026) and Blue Origin's render of it lowering a
// rover: deck ring 4.1 m over its flats, body 3.2 m, footpads 2.75 m out, crane arms 0.9 m
// above the deck. The flag and lettering are left off.
export function mk1(k: Kit) {
  const R = 1.62
  const deck = 7.76
  const AMBER = '#e9a552'

  // Lower body: amber blanket with four arched openings, a tank standing in each.
  const [y0, y1] = [1.28, 4.02]
  for (const az of [0, 90, 180, 270]) {
    opening(k, 'foil', {
      r: (y) => R + Math.min(0, y - 1.95) * 0.16,
      az,
      y: (y0 + y1) / 2,
      hw: 45 * DEG * R,
      hh: (y1 - y0) / 2,
      cut: slot(0.8, 1.2, 0.36),
      inner: 0.95,
      n: [18, 16],
      rings: 4,
      fold: 0.05,
      color: AMBER,
      lip: '#9a6430',
    })
    toward(k, az, () => {
      tank(k, 'foil', 0.7, 2.2, [1.42, 2.74, 0], { color: '#e8bd3c', dome: 0.5, seg: 40 })
      // Blanket hems and the fittings under the tank.
      for (const y of [2.1, 3.36]) band(k, 'foil', 0.7, y, 0.05, [1.42, 0, 0], { color: '#d9a83a' })
      k.cyl('metal', 0.2, 0.26, 0.14, [1.42, 1.62, 0], { color: TONE.aluminium })
      k.box('metal', [0.3, 0.12, 0.5], [1.5, 1.48, 0], { color: TONE.steel })
      k.box('foil', [0.16, 0.16, 0.18], [1.62, 1.44, 0.22], { color: TONE.silver, chamfer: 0.04 })
      k.path(
        'metal',
        [
          [1.6, 1.5, -0.2],
          [1.74, 1.4, -0.34],
          [1.6, 1.3, -0.52],
        ],
        0.028,
        { color: TONE.steel }
      )
      k.sides((s) =>
        k.tube('metal', [1.5, 1.52, s * 0.2], [1.38, 1.3, s * 0.62], 0.03, {
          color: TONE.aluminium,
        })
      )
    })
  }
  drum(
    k,
    'foil',
    [
      [0.98, 1.3],
      [0.98, 4],
    ],
    { color: '#7a4a20', seg: 28, rows: 1 }
  )

  // The ring it stands on, closed underneath, with the BE-7 bell in the middle.
  k.lathe(
    'metal',
    [
      [1.3, 1.06],
      [1.44, 1.06],
      [1.46, 1.1],
      [1.4, 1.14],
      [1.4, 1.26],
      [1.47, 1.3],
      [1.36, 1.33],
    ],
    [0, 0, 0],
    { color: TONE.aluminium, seg: 72 }
  )
  k.lathe(
    'metal',
    [
      [1.4, 1.09],
      [0.4, 1.32],
    ],
    [0, 0, 0],
    { color: TONE.grey, seg: 48 }
  )
  k.lathe(
    'metal',
    [
      [0.4, 1.32],
      [1.4, 1.3],
    ],
    [0, 0, 0],
    { color: TONE.grey, seg: 48 }
  )
  for (let i = 0; i < 24; i++)
    k.at([0, 0, 0], [0, (i / 24) * TAU, 0], () =>
      k.box('metal', [0.03, 0.12, 0.05], [1.415, 1.2, 0], { color: TONE.steel })
    )
  bell(k, 0.11, 0.44, 0.82, [0, 0.62, 0], TONE.titanium)

  // Legs between the tanks: bare tube below the knee, dark braided tube above it.
  for (const az of [45, 135, 225, 315])
    toward(k, az, () => {
      const foot: V3 = [2.75, 0.1, 0]
      const hip: V3 = [1.72, 3.94, 0]
      const knee = mix(foot, hip, 0.63)
      const low = mix(foot, hip, 0.24)
      k.tube('metal', foot, low, 0.05, { r2: 0.07, color: TONE.aluminium, seg: 18 })
      k.tube('metal', low, knee, 0.078, { color: TONE.aluminium, seg: 18 })
      k.tube('rubber', knee, hip, 0.05, { color: TONE.darkGrey, seg: 14 })
      for (const t of [0.24, 0.6]) {
        const p = mix(foot, hip, t)
        k.tube('metal', p, mix(foot, hip, t + 0.035), 0.094, { color: TONE.steel, seg: 18 })
      }
      k.sides((s) => {
        k.tube('rubber', knee, [1.42, 1.32, s * 0.62], 0.028, { color: TONE.black, seg: 8 })
        k.tube('rubber', low, [1.24, 1.16, s * 0.7], 0.034, { color: TONE.black, seg: 8 })
        k.box('metal', [0.08, 0.12, 0.1], [1.26, 1.18, s * 0.7], { color: TONE.steel })
      })
      k.box('metal', [0.16, 0.2, 0.22], [1.68, 3.95, 0], { color: TONE.steel })
      k.lathe(
        'metal',
        [
          [0.02, 0],
          [0.17, 0],
          [0.2, 0.03],
          [0.18, 0.05],
          [0.05, 0.08],
          [0.045, 0.16],
        ],
        [2.755, 0, 0],
        { color: TONE.steel, seg: 28 }
      )
      // Equipment boxes under blanket on the pillar behind the leg.
      k.box('foil', [0.16, 0.5, 0.52], [1.63, 3.05, 0.06], { color: '#e8a04c', chamfer: 0.05 })
      k.box('foil', [0.14, 0.4, 0.42], [1.56, 2.25, -0.08], { color: '#dc9240', chamfer: 0.05 })
    })

  // The bright ring round the waist, with its brackets.
  k.lathe(
    'metal',
    [
      [1.6, 3.99],
      [1.72, 4],
      [1.73, 4.04],
      [1.68, 4.06],
      [1.68, 4.11],
      [1.73, 4.13],
      [1.62, 4.16],
    ],
    [0, 0, 0],
    { color: TONE.aluminium, seg: 72 }
  )
  for (let i = 0; i < 12; i++)
    toward(k, i * 30 + 15, () =>
      k.box('metal', [0.06, 0.16, 0.12], [1.72, 4.07, 0], { color: TONE.steel })
    )

  // Upper body: amber skirts above and below a bright gold hydrogen tank.
  drum(
    k,
    'foil',
    [
      [1.63, 4.14],
      [1.74, 4.42],
      [1.7, 4.84],
    ],
    { color: '#e9a552', fold: 0.07, perM: 1.5, rows: 4, seg: 72 }
  )
  drum(
    k,
    'foil',
    [
      [1.655, 4.8],
      [1.69, 4.88],
      [1.655, 5.12],
    ],
    { color: '#ebc548', fold: 0.03, perM: 3, rows: 2, seg: 72 }
  )
  drum(
    k,
    'foil',
    [
      [1.62, 5.08],
      [1.62, 6.3],
    ],
    { color: '#e6ba38', fold: 0.022, perM: 2.6, rows: 6, seg: 64 }
  )
  drum(
    k,
    'foil',
    [
      [1.65, 6.24],
      [1.68, 6.36],
      [1.62, 6.48],
    ],
    { color: '#ebc548', fold: 0.03, perM: 3, rows: 2, seg: 72 }
  )
  drum(
    k,
    'foil',
    [
      [1.7, 6.42],
      [1.82, 6.7],
      [2.02, 7.0],
    ],
    { color: '#e9a552', fold: 0.08, perM: 1.5, rows: 4, seg: 72 }
  )

  // Pressurant bottles on the shoulders, over the legs, each in its amber saddle.
  for (const az of [45, 135, 225, 315])
    toward(k, az, () => {
      drum(
        k,
        'foil',
        [
          [1.7, 4.8],
          [1.76, 5.6],
          [1.8, 6.6],
        ],
        { color: '#dd9644', from: -17, to: 17, seg: 14, fold: 0.05, perM: 2.2, rows: 5 }
      )
      tank(k, 'foil', 0.31, 1.9, [1.98, 6.0, 0], { color: '#dda23c', dome: 0.24, seg: 32 })
      for (const y of [5.45, 6.5]) {
        band(k, 'metal', 0.31, y, 0.04, [1.98, 0, 0], { color: TONE.steel, seg: 28 })
        k.box('metal', [0.16, 0.05, 0.12], [1.72, y, 0], { color: TONE.steel })
      }
      k.cyl('metal', 0.05, 0.07, 0.12, [1.98, 5.0, 0], { color: TONE.steel, seg: 14 })
      k.sides((s) => k.tube('paint', [1.98, 4.98, 0], [1.66, 4.86, s * 0.6], 0.032))
      k.tube('foil', [1.98, 4.98, 0], [1.76, 4.14, 0], 0.045, { color: '#dd9644' })
    })

  // Plumbing down the gold tank, wrapped in silver tape.
  k.path(
    'foil',
    [
      polar(-22, 1.68, 6.4),
      polar(-21, 1.67, 5.5),
      polar(-18, 1.7, 5.1),
      polar(-19, 1.74, 4.8),
      polar(-13, 1.8, 4.6),
      polar(-16, 1.76, 4.3),
    ],
    0.035,
    { color: TONE.silver, seg: 30 }
  )
  toward(k, -24, () =>
    k.box('foil', [0.3, 0.5, 0.42], [1.8, 3.72, 0], { color: TONE.silver, chamfer: 0.08 })
  )

  // The tall grey radiator on its struts.
  toward(k, 18, () => {
    k.box('paint', [0.13, 2.45, 0.84], [2.0, 5.62, 0], { color: '#303337', chamfer: 0.02 })
    k.box('paint', [0.02, 1.9, 0.46], [2.072, 5.78, 0.04], { color: '#2a2d31' })
    k.box('paint', [0.05, 0.7, 0.12], [2.02, 4.8, -0.45], { color: '#3c3f44' })
    k.sides((s) => {
      k.tube('metal', [1.98, 4.44, s * 0.26], [1.72, 4.12, s * 0.3], 0.028)
      for (const y of [4.75, 6.4])
        k.box('metal', [0.34, 0.07, 0.07], [1.8, y, s * 0.3], { color: TONE.steel })
    })
  })

  // Two solar wings standing out from the flanks, cells on opposite faces.
  for (const az of [62, 242])
    k.at([0, 0, 0], [0, az * DEG, 0], () => {
      const o: P2[] = [
        [1.86, 5.78],
        [3.18, 5.78],
        [3.18, 4.95],
        [2.9, 4.02],
        [2.12, 4.02],
        [1.86, 4.7],
      ]
      k.plate('rubber', o, 0.05, [0, 0, 0], { color: '#1a0f08' })
      const seen = o.map(([x, y]): P2 => [lerp(2.5, x, 0.97), lerp(4.95, y, 0.98)])
      k.at([0, 0, 0], [0, Math.PI, 0], () =>
        cellGrid(k, [-3.18, -1.86], [4.02, 5.78], 14, 26, 0.0265, {
          color: '#0a1020',
          gap: 0.008,
          clip: 0.006,
          on: (x, y) => inside(seen, -x, y),
        })
      )
      // The frame on the back, and the hinges.
      const back = 0.05
      for (let i = 0; i < o.length; i++) {
        const [a, b] = [o[i], o[(i + 1) % o.length]]
        k.beam('metal', [a[0], a[1], back], [b[0], b[1], back], 0.04, 0.05, { color: TONE.steel })
      }
      for (const y of [4.6, 5.2])
        k.box('metal', [1.2, 0.04, 0.04], [2.5, y, back], { color: TONE.steel })
      k.box('metal', [0.04, 1.7, 0.04], [2.5, 4.9, back], { color: TONE.steel })
      for (const y of [4.75, 5.5])
        k.box('metal', [0.3, 0.09, 0.12], [1.76, y, 0.02], { color: TONE.aluminium })
    })

  // The deck ring: eight white panels between bright corner posts.
  const [flat, corner] = [2.05, 2.05 / Math.cos(22.5 * DEG)]
  prism(k, 'metal', 8, [corner - 0.05, 6.96], [corner - 0.05, deck - 0.02], 22.5, {
    color: TONE.steel,
  })
  for (let i = 0; i < 8; i++) {
    wall(k, i * 45, flat - 0.045, 7.36, () => {
      k.box('paint', [1.5, 0.66, 0.05], [0, 0.01, 0.02], {
        color: i % 3 ? TONE.white : '#d2d3d0',
        chamfer: 0.012,
      })
      k.box('metal', [1.62, 0.05, 0.09], [0, -0.37, 0.02], { color: TONE.aluminium })
      k.box('metal', [1.62, 0.04, 0.08], [0, 0.375, 0.01], { color: TONE.aluminium })
      k.path(
        'rubber',
        [
          [-0.78, -0.34, 0.07],
          [-0.3, -0.31, 0.06],
          [0.2, -0.345, 0.07],
          [0.78, -0.3, 0.06],
        ],
        0.011,
        { color: TONE.grey, seg: 7 }
      )
      if (i % 2) k.box('metal', [0.14, 0.12, 0.03], [0.5, 0.16, 0.06], { color: TONE.grey })
      for (const x of [-0.68, 0.68])
        for (const y of [-0.26, 0.28])
          k.cyl('metal', 0.014, 0.014, 0.012, [x, y, 0.05], {
            rot: [Math.PI / 2, 0, 0],
            color: TONE.grey,
            seg: 8,
          })
    })
    toward(k, i * 45 + 22.5, () => {
      k.box('metal', [0.09, 0.8, 0.14], [corner - 0.035, 7.36, 0], { color: TONE.aluminium })
      // Thruster pods at the corners, gold-wrapped, on light brackets.
      const out = i % 2 ? 0.26 : 0.1
      k.box('metal', [out + 0.1, 0.03, 0.12], [corner + out / 2, 7.52, 0], { color: TONE.steel })
      k.box('metal', [out + 0.1, 0.03, 0.12], [corner + out / 2, 7.32, 0], { color: TONE.steel })
      k.tube('metal', [corner, 7.32, 0.05], [corner + out, 7.52, 0.05], 0.012, { seg: 6 })
      thrusters(
        k,
        [corner + out, 7.6, 0],
        i % 2
          ? [
              [1, 0, 0],
              [0, 0, 1],
              [0, 0, -1],
            ]
          : [
              [0, 1, 0],
              [1, 0, 0.6],
            ],
        0.13
      )
      k.box('foil', [0.1, 0.13, 0.13], [corner + out * 0.6, 7.26, 0], {
        color: TONE.gold,
        chamfer: 0.03,
      })
    })
  }
  // The deck inside the ring: blanketed plate, rails and the crane it carries.
  prism(k, 'foil', 8, [corner - 0.08, deck - 0.03], [corner - 0.12, deck], 22.5, {
    color: '#b9bbbd',
  })
  for (let i = 0; i < 8; i++) {
    const [a, b] = [
      polar(i * 45 + 22.5, corner - 0.09, deck + 0.1),
      polar(i * 45 + 67.5, corner - 0.09, deck + 0.1),
    ]
    k.tube('metal', a, b, 0.016, { color: TONE.darkGrey, seg: 8 })
    k.tube('metal', [a[0], deck - 0.02, a[2]], a, 0.02, { color: TONE.steel, seg: 8 })
  }
  k.at([0, 0, 0], [0, 40 * DEG, 0], () => {
    const S = 1.42
    const truss = (a: V3, b: V3, d: number, n: number, color: string, w = 0.05) => {
      // Two chords and a zigzag web, `d` deep in the plane of the arm.
      const [A, B] = [new THREE.Vector3(...a), new THREE.Vector3(...b)]
      const run = B.clone().sub(A).normalize()
      const up = new THREE.Vector3(0, 0, 1).cross(run).multiplyScalar(d / 2)
      if (Math.abs(run.z) > 0.9) up.set(0, d / 2, 0)
      const q = (t: number, s: number): V3 => {
        const p = A.clone().lerp(B, t).addScaledVector(up, s)
        return [p.x, p.y, p.z]
      }
      k.sides((s) => k.beam('paint', q(0, s), q(1, s), w, 0.03, { color }))
      for (let i = 0; i < n; i++)
        k.tube('paint', q(i / n, i % 2 ? 1 : -1), q((i + 1) / n, i % 2 ? -1 : 1), w * 0.36, {
          color,
          seg: 5,
        })
    }
    const base = deck + 0.2
    k.box('metal', [0.2, 0.08, 2 * S + 0.3], [0.8, deck + 0.05, 0], { color: TONE.darkGrey })
    truss([0.8, base, -S], [0.8, base, S], 0.16, 12, TONE.darkGrey)
    const elbow = (s: number): V3 => [3.72, 8.62, s * S]
    truss(elbow(-1), elbow(1), 0.16, 14, TONE.grey)
    k.sides((s) => {
      const root: V3 = [0.8, base, s * S]
      const tip: V3 = [4.3, 7.5, s * S]
      truss(root, elbow(s), 0.17, 16, TONE.white, 0.07)
      truss(elbow(s), tip, 0.13, 7, TONE.white, 0.07)
      k.cyl('metal', 0.13, 0.13, 0.22, root, {
        rot: [Math.PI / 2, 0, 0],
        color: TONE.steel,
        seg: 20,
      })
      k.cyl('metal', 0.09, 0.09, 0.2, elbow(s), {
        rot: [Math.PI / 2, 0, 0],
        color: TONE.steel,
        seg: 18,
      })
      k.cyl('metal', 0.09, 0.09, 0.1, tip, {
        rot: [Math.PI / 2, 0, 0],
        color: TONE.darkGrey,
        seg: 18,
      })
      // Winch under the boom, and the line over the pulley to its hook.
      k.cyl('metal', 0.1, 0.1, 0.28, [3.15, 8.3, s * S], {
        rot: [Math.PI / 2, 0, 0],
        color: TONE.aluminium,
        seg: 20,
      })
      k.tube('rubber', [3.15, 8.3, s * S], [4.36, 7.58, s * S], 0.008, { seg: 6 })
      k.tube('rubber', [4.39, 7.5, s * S], [4.39, 6.9, s * S], 0.008, { seg: 6 })
      k.box('metal', [0.05, 0.13, 0.07], [4.39, 6.86, s * S], { color: TONE.steel })
      k.box('metal', [0.36, 0.14, 0.24], [0.62, deck + 0.1, s * S], { color: TONE.steel })
    })
  })
  // Deck kit: antenna, star trackers and cable runs.
  k.box('foil', [0.7, 0.16, 0.9], [-0.7, deck + 0.08, 0.3], { color: TONE.gold, chamfer: 0.04 })
  k.box('paint', [0.4, 0.14, 0.4], [-0.6, deck + 0.07, -0.9], { color: TONE.offWhite })
  k.cyl('paint', 0.05, 0.07, 0.2, [-1.3, deck + 0.1, -0.6], { seg: 16 })
  k.cyl('paint', 0.05, 0.07, 0.2, [-1.25, deck + 0.1, -0.35], { seg: 16 })
}

// A round footpad: a shallow dish with a hub, its underside on the ground.
const pad = (k: Kit, r: number, x: number, o: SkinOpts & { f?: Finish; h?: number } = {}) => {
  const h = o.h ?? r * 0.2
  k.lathe(
    o.f ?? 'metal',
    [
      [0.01, 0],
      [r * 0.6, 0],
      [r * 0.92, h * 0.45],
      [r, h],
      [r * 0.93, h * 1.02],
      [r * 0.6, h * 0.5],
      [r * 0.24, h * 0.55],
      [r * 0.18, h * 1.7],
      [0.01, h * 1.8],
    ],
    [x, 0, 0],
    { seg: r > 0.3 ? 32 : 26, color: TONE.steel, ...o }
  )
}

// Griffin-1, Astrobotic. 4.5 m wide is published; 2.45 m to the top of the walls is measured.
// Shape and colours follow the flight lander as photographed before launch (Astrobotic, 2026)
// and in vacuum test at JPL (PIA26708): solar walls on three neighbouring faces, stepped and
// notched round the legs, silver blanket on the other three, two black ramps folded over the
// rear edge. The deck is left clear for its rover, with wheel chocks. The bells under it are
// drawn after Astrobotic's render, where at least four show; their number is not published.
export function griffin(k: Kit) {
  const s = 1.8
  const ap = s * Math.cos(30 * DEG)
  const lo = 0.68
  const deck = 1.6
  const SILVER = '#c3c2c4'

  // Solar walls. Cells sit on a grid; each outline is its zone of cells plus a margin.
  const gx = (i: number) => -0.87 + i * 0.145
  const gy = (j: number) => 0.02 + j * 0.075
  const solar = (az: number, plate: P2[], zone: P2[], bars: [number, number, number][]) =>
    wall(k, az, ap + 0.05, lo, () => {
      k.plate('paint', plate, 0.03, [0, 0, 0], { color: '#8f9397', bevel: 0.006 })
      const on = (x: number, y: number) => inside(zone, x, y)
      k.plate('paint', zone, 0.004, [0, 0, 0.0165], { color: '#4a1407', bevel: 0 })
      cellGrid(k, [gx(0), gx(12)], [gy(0), gy(23)], 12, 23, 0.0195, {
        color: '#0b0909',
        gap: 0.007,
        clip: 0.014,
        on: (x, y) =>
          on(x, y) &&
          !bars.some(([i, j, n]) => x > gx(i) && x < gx(i + n) && y > gy(j) && y < gy(j) + 0.028),
      })
    })
  const e = 0.03
  solar(
    0,
    [
      [-0.9, 1.77],
      [0.9, 1.77],
      [0.9, gy(8)],
      [gx(11) + e, gy(8)],
      [gx(11) + e, gy(1) + e],
      [0.9, gy(1) + e],
      [0.9, 0],
      [0.27, 0],
      [0.11, 0.52],
      [-0.09, 0.52],
      [-0.25, 0],
      [-0.9, 0],
    ],
    [
      [gx(0), gy(23)],
      [gx(12), gy(23)],
      [gx(12), gy(8) + e],
      [gx(11), gy(8) + e],
      [gx(11), gy(1)],
      [gx(12), gy(1)],
      [gx(12), gy(0)],
      [gx(8), gy(0)],
      [gx(8), gy(6)],
      [gx(7), gy(6)],
      [gx(7), gy(8)],
      [gx(5), gy(8)],
      [gx(5), gy(4)],
      [gx(4), gy(4)],
      [gx(4), gy(0)],
      [gx(0), gy(0)],
    ],
    [
      [5, 18, 3],
      [4, 12, 1],
      [5, 11, 3],
      [7, 9, 1],
    ]
  )
  solar(
    -60,
    [
      [gx(3) - e, 1.77],
      [0.9, 1.77],
      [0.9, gy(13) - e],
      [gx(10) + e, gy(13) - e],
      [gx(10) + e, gy(5) + e],
      [0.9, gy(5) + e],
      [0.9, 0],
      [-0.9, 0],
      [-0.9, gy(8) + e],
      [gx(2) - e, gy(8) + e],
      [gx(2) - e, gy(11) + e],
      [gx(3) - e, gy(11) + e],
    ],
    [
      [gx(3), gy(23)],
      [gx(12), gy(23)],
      [gx(12), gy(13)],
      [gx(10), gy(13)],
      [gx(10), gy(5)],
      [gx(12), gy(5)],
      [gx(12), gy(0)],
      [gx(0), gy(0)],
      [gx(0), gy(8)],
      [gx(2), gy(8)],
      [gx(2), gy(11)],
      [gx(3), gy(11)],
    ],
    [
      [8, 21, 2],
      [2, 5, 1],
    ]
  )
  solar(
    60,
    [
      [-0.9, 1.77],
      [gx(9) + e, 1.77],
      [gx(9) + e, gy(11) + e],
      [gx(10) + e, gy(11) + e],
      [gx(10) + e, gy(8) + e],
      [0.9, gy(8) + e],
      [0.9, 0],
      [-0.9, 0],
      [-0.9, gy(1) + e],
      [gx(2) - e, gy(1) + e],
      [gx(2) - e, gy(8)],
      [-0.9, gy(8)],
    ],
    [
      [gx(0), gy(23)],
      [gx(9), gy(23)],
      [gx(9), gy(11)],
      [gx(10), gy(11)],
      [gx(10), gy(8)],
      [gx(12), gy(8)],
      [gx(12), gy(0)],
      [gx(0), gy(0)],
      [gx(0), gy(1)],
      [gx(2), gy(1)],
      [gx(2), gy(8) + e],
      [gx(0), gy(8) + e],
    ],
    [
      [4, 17, 2],
      [6, 6, 2],
    ]
  )
  for (const az of [-30, 30])
    toward(k, az, () =>
      k.box('metal', [0.05, 1.78, 0.05], [s + 0.045, lo + 0.885, 0], { color: TONE.aluminium })
    )
  // What holds the walls up behind.
  for (const az of [-60, 0, 60])
    wall(k, az, 0, 0, () => {
      for (const x of [-0.5, 0.5]) {
        k.tube('metal', [x, deck, 1.05], [x, 2.25, ap], 0.02, { color: TONE.steel, seg: 8 })
        k.tube('metal', [x, 2.25, ap], [x * 0.6, deck, 1.45], 0.016, { color: TONE.steel, seg: 8 })
      }
      k.box('metal', [1.3, 0.04, 0.04], [0.1, 2.25, ap], { color: TONE.steel })
    })

  // Body: six silver faces, hopper sides below, and the ring it flew on.
  const [mid, bot] = [0.94, 0.62]
  prism(k, 'foil', 6, [1.66, mid], [1.66, deck - 0.02], 30, { color: '#77777b' })
  for (let i = 0; i < 6; i++) {
    const az = i * 60
    const c = (a: number, r: number, y: number) => polar(az + a, r, y)
    const col = i % 2 ? SILVER : '#b7b9bd'
    if (az !== 180)
      quilt(
        k,
        'foil',
        [c(-30, 1.74, deck), c(30, 1.74, deck), c(30, 1.74, mid), c(-30, 1.74, mid)],
        { color: col, puff: 0.05, fold: 0.045, n: 14, m: 8 }
      )
    quilt(k, 'foil', [c(-30, 1.74, mid), c(30, 1.74, mid), c(30, 1.0, bot), c(-30, 1.0, bot)], {
      color: i % 2 ? '#a9acb1' : '#c0c0c3',
      puff: 0.07,
      fold: 0.04,
      n: 12,
      m: 7,
    })
  }
  k.cyl('foil', 1.0, 0.92, 0.1, [0, 0.6, 0], { color: '#8d9095', seg: 36 })
  k.lathe(
    'metal',
    [
      [0.84, 0.5],
      [0.9, 0.5],
      [0.9, 0.53],
      [0.86, 0.55],
      [0.86, 0.6],
    ],
    [0, 0, 0],
    { color: TONE.aluminium, seg: 48 }
  )
  // Tank bellies in blue-grey blanket showing under the body.
  for (const az of [45, 135, 225, 315]) {
    const p = polar(az, 1.0, 0.86)
    k.sphere('foil', 0.42, p, { scale: [1, 0.78, 1], color: '#8e98a6', seg: 18 })
    bell(k, 0.05, 0.17, 0.3, polar(az + 22, 0.6, 0.2), TONE.steel)
  }
  bell(k, 0.05, 0.17, 0.3, [0, 0.2, 0], TONE.steel)

  // Deck: blanket, a hard lane down the middle for the rover, chocks and tie-downs.
  prism(k, 'foil', 6, [1.72, deck - 0.03], [1.7, deck + 0.01], 30, { color: SILVER })
  k.box('metal', [2.7, 0.03, 0.44], [-0.1, deck + 0.02, 0.62], { color: '#8b8f94' })
  k.box('metal', [2.7, 0.03, 0.44], [-0.1, deck + 0.02, -0.62], { color: '#8b8f94' })
  k.box('foil', [2.5, 0.03, 0.7], [-0.1, deck + 0.02, 0], { color: '#a7a9ad' })
  k.sides((q) => {
    for (const x of [-1.2, 0.72]) {
      for (const d of [-0.16, 0.16])
        k.box('paint', [0.05, 0.05, 0.3], [x + d + 0.24, deck + 0.055, q * 0.62], {
          color: TONE.darkGrey,
        })
      k.box('metal', [0.1, 0.12, 0.07], [x + 0.24, deck + 0.09, q * 0.36], { color: TONE.titanium })
      k.cyl('metal', 0.025, 0.025, 0.08, [x + 0.24, deck + 0.17, q * 0.36], {
        color: TONE.steel,
        seg: 12,
      })
    }
  })

  // Pressurant tanks lying above the tank domes, on either side of the lane.
  k.sides((q) => {
    const cx = q > 0 ? 0 : 0.24
    k.sphere('foil', 0.36, [cx - 0.05, deck, q * 1.16], {
      scale: [1.1, 0.62, 0.75],
      color: '#aab0b8',
      seg: 20,
    })
    tank(k, 'foil', 0.21, q > 0 ? 1.24 : 0.9, [cx, deck + 0.42, q * 1.13], {
      rot: [0, 0, Math.PI / 2],
      color: '#b4bac3',
      dome: 0.13,
      seg: 28,
    })
    for (const x of q > 0 ? [-0.42, 0.42] : [-0.12, 0.52]) {
      k.tube('foil', [x, deck, q * 0.88], [x, deck + 0.4, q * 0.95], 0.025, {
        color: SILVER,
        seg: 8,
      })
      k.tube('foil', [x + 0.16, deck, q * 0.94], [x, deck + 0.4, q * 0.95], 0.02, {
        color: SILVER,
        seg: 8,
      })
    }
  })
  // The tall wrapped instrument tower by the left leg, and the avionics on the corner.
  k.at([-0.6, 0, -1.2], [0, 0.3, 0], () => {
    drum(
      k,
      'foil',
      [
        [0.21, deck],
        [0.19, 2.1],
        [0.13, 2.34],
        [0.1, 2.42],
      ],
      { color: '#cbc8c8', fold: 0.05, perM: 4, seg: 24, rows: 3 }
    )
    k.sphere('foil', 0.12, [0.02, 2.4, 0], { scale: [1.2, 0.8, 1], color: '#c6c4c4', seg: 16 })
    k.box('metal', [0.12, 0.09, 0.14], [0.16, 2.2, 0], { color: TONE.darkGrey })
  })
  toward(k, 104, () => {
    k.box('metal', [0.14, 0.3, 0.2], [1.72, 1.38, 0], { color: '#b98f3a' })
    k.cyl('metal', 0.07, 0.07, 0.06, [1.81, 1.42, 0.02], {
      rot: [0, 0, Math.PI / 2],
      color: TONE.darkGrey,
      seg: 20,
    })
    for (const z of [-0.08, 0, 0.08])
      k.path(
        'rubber',
        [
          [1.74, 1.5, z],
          [1.88, 1.62, z * 1.5],
          [1.86, 1.34, z * 1.8],
          [1.74, 1.24, z],
        ],
        0.007,
        { color: TONE.offWhite, seg: 14 }
      )
  })
  // Along the wall tops: attitude thrusters, a star tracker, handles and the antenna.
  wall(k, -60, ap, 0, () => {
    thrusters(
      k,
      [-0.42, 2.52, -0.02],
      [
        [-1, 0.2, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      0.09,
      '#9da1a6'
    )
    k.box('metal', [0.14, 0.08, 0.1], [-0.1, 2.5, -0.03], { color: TONE.steel })
    k.cyl('metal', 0.05, 0.065, 0.14, [-0.08, 2.57, 0.02], {
      rot: [0.9, 0, 0.3],
      color: TONE.offWhite,
      seg: 18,
    })
  })
  wall(k, 60, ap, 0, () => {
    k.box('metal', [0.06, 0.1, 0.06], [0.1, 2.49, -0.04], { color: TONE.steel })
    k.sphere('paint', 0.075, [0.1, 2.56, -0.04], { color: TONE.offWhite, seg: 20 })
    thrusters(
      k,
      [0.38, 2.5, -0.03],
      [
        [1, 0.3, 0],
        [0, 1, 0],
      ],
      0.08,
      '#9da1a6'
    )
    thrusters(
      k,
      [0.78, 0.6, 0],
      [
        [0, -1, 0],
        [1, 0, 0],
      ],
      0.08,
      '#9da1a6'
    )
  })
  wall(k, 0, ap, 0, () => {
    for (const x of [-0.8, -0.6])
      k.path(
        'metal',
        [
          [x, 2.45, -0.02],
          [x, 2.53, -0.02],
          [x + 0.12, 2.53, -0.02],
          [x + 0.12, 2.45, -0.02],
        ],
        0.01,
        { color: TONE.offWhite, seg: 12, tight: 0.05 }
      )
    k.box('metal', [0.16, 0.07, 0.1], [-0.15, 2.48, -0.04], { color: TONE.steel })
  })
  for (const az of [-90, 150, -150]) {
    const p = polar(az, 1.78, 1.66)
    toward(k, az, () => {
      k.tube('metal', [1.62, 1.6, 0], [1.8, 1.74, 0], 0.02, { color: TONE.steel, seg: 8 })
      thrusters(
        k,
        [1.82, 1.76, 0],
        [
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 1],
          [0, 0, -1],
        ],
        0.08,
        '#9da1a6'
      )
    })
    k.box('foil', [0.2, 0.1, 0.2], p, { color: SILVER, chamfer: 0.03 })
  }

  // The rear face: a black plate cut round the leg, and a ramp folded down either side.
  wall(k, 180, ap, 0, () => {
    k.plate(
      'paint',
      [
        [-0.5, 1.5],
        [0.5, 1.5],
        [0.5, 0.78],
        [0.27, 0.72],
        [0.1, 1.3],
        [-0.1, 1.3],
        [-0.27, 0.72],
        [-0.5, 0.78],
      ],
      0.03,
      [0, 0, 0.02],
      { color: TONE.black }
    )
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 4; j++)
        if (Math.abs(i - 2) > 0.5 || j > 2)
          k.cyl('metal', 0.012, 0.012, 0.01, [-0.4 + i * 0.2, 0.88 + j * 0.17, 0.038], {
            rot: [Math.PI / 2, 0, 0],
            color: TONE.grey,
            seg: 8,
          })
    for (const x of [-0.72, 0.72]) {
      const w = 0.4
      // Cross-section of a ramp: down the face, round the edge, in along the deck.
      const run: P2[] = [
        [0.14, 0.64],
        [0.14, 1.42],
      ]
      for (let i = 1; i <= 6; i++)
        run.push([
          0.14 - 0.26 * (1 - Math.cos((i / 6) * 90 * DEG)),
          1.42 + 0.26 * Math.sin((i / 6) * 90 * DEG),
        ])
      run.push([-0.62, 1.68])
      for (let i = 0; i + 1 < run.length; i++) {
        const [a, b] = [run[i], run[i + 1]]
        const bend = i > 0 && i < 6
        k.beam(bend ? 'metal' : 'paint', [x, a[1], a[0]], [x, b[1], b[0]], w, 0.02, {
          color: bend ? TONE.steel : TONE.black,
        })
        for (const q of [-1, 1])
          k.beam(
            'paint',
            [x + (q * w) / 2, a[1], a[0]],
            [x + (q * w) / 2, b[1], b[0]],
            0.018,
            0.11,
            { color: '#0c0d0f' }
          )
      }
      for (let y = 0.74; y < 1.4; y += 0.13)
        k.box('metal', [w * 0.9, 0.014, 0.014], [x, y, 0.156], { color: TONE.darkGrey })
      for (const y of [0.9, 1.36])
        k.box('metal', [0.3, 0.05, 0.14], [x, y, 0.06], { color: TONE.steel })
    }
  })

  // Legs: grey tube with thin gold bands, two braces, a wide flat pad.
  for (const az of [0, 90, 180, 270])
    toward(k, az, () => {
      const foot: V3 = [2.0, 0.09, 0]
      const hip: V3 = [1.4, 1.26, 0]
      const j = mix(hip, foot, 0.64)
      k.tube('metal', hip, j, 0.058, { color: '#a3a8ad', seg: 20 })
      k.tube('metal', j, foot, 0.044, { color: '#8e9398', seg: 18 })
      for (const t of [0.16, 0.36, 0.56])
        k.tube('foil', mix(hip, foot, t), mix(hip, foot, t + 0.02), 0.0605, {
          color: '#c98a34',
          seg: 20,
        })
      k.tube('metal', mix(hip, foot, 0.62), mix(hip, foot, 0.68), 0.07, {
        color: TONE.aluminium,
        seg: 20,
      })
      k.sides((q) => {
        k.tube('metal', j, [1.02, 0.68, q * 0.62], 0.026, { color: '#9a9fa4', seg: 12 })
        k.box('metal', [0.09, 0.07, 0.09], [1.02, 0.68, q * 0.62], { color: TONE.steel })
        // The blanket tent the leg comes out of.
        if (az % 180 === 0) {
          const out = az ? 0.02 : 0
          quilt(
            k,
            'foil',
            [
              [1.3, 1.22, q * 0.11],
              [1.62 + out, 1.12, q * 0.1],
              [1.7 + out, 0.56, q * 0.24],
              [1.2, 0.6, q * 0.26],
            ],
            { color: '#9fb0ba', fold: 0.02, n: 6 }
          )
        }
      })
      if (az % 180)
        quilt(
          k,
          'foil',
          [
            [1.4, 1.3, 0.12],
            [1.4, 1.3, -0.12],
            [1.72, 0.76, -0.17],
            [1.72, 0.76, 0.17],
          ],
          { color: '#b1b5ba', puff: 0.05, fold: 0.02, n: 6 }
        )
      pad(k, 0.25, 2.0, { color: '#8d9488', h: 0.05 })
      k.sphere('metal', 0.05, foot, { color: TONE.steel, seg: 14 })
    })
}

// Nova-C as Intuitive Machines shows it for IM-3. 4.3 m to the top of the hull and a 1.57 m
// hexagonal hull are published; everything else is measured from IM's own IM-3 render (NASA),
// including the two masts that take it to 5.7 m and the 2.15 m to each footpad.
export function novaC(k: Kit, drill = false) {
  const ap = 0.785
  const s = ap / Math.cos(30 * DEG)
  const [bot, top] = [1.45, 4.3]
  const EDGE = '#b57908'
  const HULL = '#08080a'

  prism(k, 'paint', 6, [s - 0.03, bot], [s - 0.03, top], 0, { color: HULL })
  for (let i = 0; i < 6; i++) {
    const az = 30 + i * 60
    const radiator = az === 330
    wall(k, az, ap - 0.02, 0, () => {
      // Hull skin in three courses, a shade apart.
      for (const [y, h, c] of [
        [1.95, 0.96, '#0a0a0c'],
        [2.95, 1.0, '#070709'],
        [3.88, 0.82, '#0c0c0e'],
      ] as const)
        k.box('paint', [2 * ap * 0.577 - 0.07, h, 0.02], [0, y, 0.01], {
          color: radiator && y > 3.5 ? TONE.white : c,
          chamfer: 0.006,
        })
      k.box('metal', [0.86, 0.05, 0.05], [0, top - 0.02, 0.01], { color: TONE.steel })
      k.box('metal', [0.86, 0.06, 0.05], [0, bot + 0.02, 0.01], { color: TONE.steel })
      if (radiator)
        for (const x of [-0.18, 0, 0.18])
          k.box('paint', [0.05, 0.08, 0.012], [x, 3.9, 0.026], { color: TONE.darkGrey })
    })
    // Corner longerons: yellow tape between bright splice plates.
    toward(k, i * 60, () => {
      k.box('paint', [0.03, top - bot, 0.05], [s - 0.005, (top + bot) / 2, 0], { color: EDGE })
      for (const [y, h] of [
        [1.7, 0.42],
        [2.2, 0.3],
        [3.1, 0.28],
        [3.75, 0.12],
        [4.12, 0.2],
      ])
        k.box('metal', [0.03, h, 0.13], [s, y, 0], { color: TONE.aluminium })
    })
  }

  // Three big foil boxes low on the sides, open-topped trays of payload under a white lid.
  const outline: P2[] = [
    [-0.44, 0],
    [-0.6, 0.42],
    [-0.42, 0.86],
    [0.42, 0.86],
    [0.6, 0.42],
    [0.44, 0],
  ]
  for (const az of [-90, -30, 90])
    wall(k, az, ap, 0, () => {
      for (let i = 0; i < 5; i++) {
        const [a, b] = [outline[i], outline[i + 1]]
        const c = (p: P2, y: number): V3 => [p[0], y, p[1]]
        quilt(k, 'foil', [c(a, 2.11), c(b, 2.11), c(b, 1.5), c(a, 1.5)], {
          color: i % 2 ? '#d29a35' : '#c68c2c',
          fold: 0.02,
          puff: 0.015,
          perM: 4,
          n: 8,
          m: 6,
        })
        k.beam('paint', c(a, 2.12), c(b, 2.12), 0.03, 0.03, { color: EDGE })
        k.beam('metal', c(a, 1.5), c(b, 1.5), 0.03, 0.03, { color: TONE.steel })
      }
      k.at([0, 2.1, 0], [Math.PI / 2, 0, 0], () =>
        k.plate('paint', outline, 0.02, [0, 0, 0], { color: '#cfd0cd' })
      )
      k.at([0, 1.52, 0], [Math.PI / 2, 0, 0], () =>
        k.plate('paint', outline, 0.02, [0, 0, 0], { color: TONE.black })
      )
      k.sides((q) => k.tube('rubber', [q * 0.4, 1.5, 0.7], [q * 0.3, 1.2, 0.02], 0.02, { seg: 8 }))
    })

  // Dark panels leaning out above the boxes; the two on the flanks stop short of the pods.
  for (const az of [-90, -30, 90])
    wall(
      k,
      az,
      ap + 0.06,
      az === -30 ? 3.66 : 3.23,
      () => {
        const [w, h] = [0.74, az === -30 ? 1.54 : 1.1]
        k.box('paint', [w, h, 0.02], [0, -h / 2, 0], { color: '#4a1407', chamfer: 0.004 })
        k.box('paint', [w - 0.03, h - 0.03, 0.008], [0, -h / 2, -0.012], { color: TONE.darkGrey })
        cellGrid(
          k,
          [-w / 2 + 0.02, w / 2 - 0.02],
          [-h + 0.02, -0.02],
          9,
          Math.round(h * 11.7),
          0.0125,
          { color: '#0b0909', gap: 0.005, clip: 0.012 }
        )
        k.sides((q) => {
          k.beam('paint', [q * (w / 2 + 0.01), 0, 0], [q * (w / 2 + 0.01), -h, 0], 0.02, 0.035, {
            color: EDGE,
          })
          k.box('metal', [0.06, 0.08, 0.1], [q * 0.28, -0.03, -0.05], { color: TONE.steel })
          k.tube('metal', [q * 0.3, -0.95, -0.01], [q * 0.28, -0.72, -0.28], 0.014, {
            color: TONE.steel,
            seg: 8,
          })
        })
      },
      -0.29
    )

  // The propellant tank lying across the front, under gold blanket.
  wall(k, 30, 1.08, 1.58, () => {
    tank(k, 'foil', 0.33, 1.0, [0, 0, 0], {
      rot: [0, 0, Math.PI / 2],
      color: '#b5812b',
      dome: 0.2,
      seg: 40,
    })
    k.box('metal', [0.66, 0.07, 0.3], [0, 0.31, -0.18], { color: TONE.darkGrey })
    k.sides((q) => {
      k.cyl('metal', 0.05, 0.07, 0.08, [q * 0.52, 0, 0], {
        rot: [0, 0, Math.PI / 2],
        color: TONE.steel,
        seg: 16,
      })
      k.box('metal', [0.04, 0.3, 0.3], [q * 0.44, 0.02, -0.22], { color: TONE.steel })
    })
    k.path(
      'metal',
      [
        [0.52, 0, 0],
        [0.6, 0.12, -0.05],
        [0.5, 0.4, -0.24],
      ],
      0.014,
      { color: TONE.steel }
    )
  })

  // Under the hull: a tapered frame down to the ring the legs and engine hang from.
  drum(
    k,
    'paint',
    [
      [0.84, 1.12],
      [0.76, bot],
    ],
    { color: TONE.darkGrey, seg: 36, rows: 1 }
  )
  k.lathe(
    'metal',
    [
      [0.7, 0.98],
      [0.9, 0.98],
      [0.9, 1.01],
      [0.86, 1.02],
      [0.86, 1.07],
      [0.9, 1.08],
      [0.9, 1.12],
      [0.74, 1.13],
    ],
    [0, 0, 0],
    { color: TONE.steel, seg: 64 }
  )
  k.lathe(
    'metal',
    [
      [0.88, 0.99],
      [0.3, 1.08],
      [0.02, 1.08],
    ],
    [0, 0, 0],
    { color: TONE.grey, seg: 36 }
  )
  for (let i = 0; i < 12; i++) {
    toward(k, i * 30 + 15, () => {
      k.box('metal', [0.05, 0.05, 0.08], [0.9, 1.05, 0], { color: i % 3 ? TONE.steel : EDGE })
      if (i % 2)
        k.beam('metal', [0.84, 1.13, 0], [0.78, bot, 0], 0.05, 0.03, { color: TONE.aluminium })
    })
  }
  for (const az of [20, 100, 200, 290])
    toward(k, az, () =>
      k.box('metal', [0.1, 0.24, 0.14], [0.72, 0.88, 0], { color: TONE.titanium })
    )
  bell(k, 0.09, 0.275, 0.66, [0, 0.22, 0], '#8d8a84')
  k.cyl('metal', 0.16, 0.16, 0.12, [0, 1.0, 0], { color: TONE.darkGrey, seg: 24 })

  // Six feet, each at the point of four black tubes.
  for (let i = 0; i < 6; i++)
    toward(k, i * 60, () => {
      const foot: V3 = [2.15, 0.13, 0]
      const tie = (to: V3, r: number) => {
        k.tube('rubber', foot, to, r, { color: '#08080a', seg: 10 })
        k.tube('metal', to, mix(to, foot, 0.05), r * 1.15, { color: TONE.steel, seg: 10 })
        k.tube('metal', foot, mix(foot, to, 0.05), r * 1.15, { color: TONE.steel, seg: 10 })
      }
      k.sides((q) => {
        tie([0.88, 1.52, q * 0.05], 0.03)
        tie([0.8, 1.05, q * 0.36], 0.026)
      })
      k.tube('metal', [2.15, 0.05, 0], foot, 0.022, { color: TONE.steel, seg: 10 })
      k.sphere('metal', 0.04, foot, { color: TONE.steel, seg: 12 })
      k.lathe(
        'paint',
        [
          [0.01, 0],
          [0.13, 0],
          [0.17, 0.025],
          [0.165, 0.035],
          [0.07, 0.045],
          [0.05, 0.08],
          [0.01, 0.085],
        ],
        [2.15, 0, 0],
        { color: '#a8740a', seg: 28 }
      )
    })

  // Thruster pods high on the flanks, bells down, and the struts that brace them.
  for (const az of [-90, 90])
    toward(k, az, () => {
      k.box('rubber', [0.34, 0.5, 0.46], [0.97, 3.72, 0], { color: '#070708', chamfer: 0.03 })
      k.box('metal', [0.36, 0.03, 0.48], [0.97, 3.98, 0], { color: TONE.steel })
      k.sides((q) => bell(k, 0.025, 0.06, 0.13, [1.03, 3.34, q * 0.13], TONE.steel, [0, 0, 0.35]))
      k.box('paint', [0.38, 0.17, 0.3], [0.98, 4.14, 0.02], { color: TONE.offWhite })
      k.tube('metal', [0.8, 4.3, 0], [1.42, 4.3, 0], 0.016, { color: EDGE, seg: 8 })
      thrusters(
        k,
        [1.44, 4.3, 0],
        [
          [0.3, 1, 0],
          [0.3, -1, 0],
          [0, 0, 1],
          [0, 0, -1],
        ],
        0.06,
        '#8d9196'
      )
    })
  // Instruments below the eave, a round antenna on the right, a camera on the box beside it.
  wall(k, 30, ap, 4.12, () => {
    k.box('metal', [0.46, 0.2, 0.16], [0.08, 0, 0.09], { color: TONE.aluminium })
    k.box('metal', [0.16, 0.14, 0.2], [0.36, -0.02, 0.1], { color: TONE.titanium })
    k.cyl('gloss', 0.045, 0.045, 0.02, [0.08, 0, 0.18], { rot: [Math.PI / 2, 0, 0], seg: 18 })
  })
  toward(k, 64, () => {
    k.tube('metal', [0.86, 2.6, 0], [1.06, 2.6, 0], 0.02, { color: TONE.steel, seg: 8 })
    k.cyl('paint', 0.15, 0.13, 0.05, [1.08, 2.6, 0], {
      rot: [0, 0, -Math.PI / 2],
      color: TONE.darkGrey,
      seg: 28,
    })
  })
  toward(k, 90, () => {
    k.cyl('metal', 0.05, 0.07, 0.08, [1.35, 2.16, 0.1], { color: TONE.steel, seg: 16 })
    k.sphere('metal', 0.075, [1.35, 2.27, 0.1], { color: TONE.titanium, seg: 20 })
    k.cyl('gloss', 0.035, 0.035, 0.03, [1.4, 2.29, 0.06], { rot: [0.6, 0, -1.1], seg: 14 })
  })

  // Top: a hipped roof of panels round a silver payload ring, yellow along the eaves.
  k.cyl('paint', 0.86, 0.86, 0.03, [0, top + 0.02, 0], {
    color: '#101113',
    seg: 6,
    rot: [0, Math.PI / 6, 0],
  })
  for (const az of [90, 150, 210, 270]) {
    const c = (a: number, r: number, y: number) => polar(az + a, r, y)
    const [a, b, d, g] = [c(-29, 0.36, 4.66), c(29, 0.36, 4.66), c(29, 1.2, 4.4), c(-29, 1.2, 4.4)]
    quilt(k, 'mesh', [a, b, d, g], { color: '#26272a', n: 1 })
    quilt(
      k,
      'cells',
      [a, b, d, g].map(([x, y, z]): V3 => [x * 0.97, y + 0.012, z * 0.97]) as V3[],
      { color: '#141a30', n: 1 }
    )
    for (const [p, q] of [
      [a, g],
      [b, d],
      [d, g],
    ])
      k.beam('paint', p, q, 0.03, 0.03, { color: EDGE })
    k.tube('metal', mix(d, g, 0.5), c(0, 0.8, 4.28), 0.014, { color: TONE.steel, seg: 6 })
  }
  for (const az of [-30, 30])
    wall(k, az, ap + 0.06, 4.38, () =>
      k.box('paint', [0.98, 0.05, 0.05], [0, 0, 0], { color: EDGE })
    )
  k.lathe(
    'metal',
    [
      [0.3, 4.32],
      [0.3, 4.72],
      [0.28, 4.72],
      [0.28, 4.6],
    ],
    [0.1, 0, -0.12],
    { color: TONE.aluminium, seg: 36 }
  )
  k.cyl('metal', 0.29, 0.29, 0.02, [0.1, 4.6, -0.12], { color: TONE.steel, seg: 28 })
  k.box('metal', [0.3, 0.2, 0.34], [0.5, 4.44, -0.26], { color: TONE.titanium })
  k.box('foil', [0.26, 0.18, 0.3], [0.46, 4.43, 0.3], { color: TONE.silver, chamfer: 0.03 })
  k.cyl('metal', 0.06, 0.08, 0.24, [0.36, 4.46, 0.04], { color: TONE.steel, seg: 16 })
  // Two tall white masts and the camera boom folded beside them.
  for (const [z, h] of [
    [0.02, 5.7],
    [0.12, 5.58],
  ]) {
    k.cyl('metal', 0.035, 0.045, 0.14, [-0.24, 4.7, z], { color: TONE.steel, seg: 14 })
    k.tube('paint', [-0.24, 4.3, z], [-0.24, h, z], 0.018, { seg: 12 })
  }
  k.box('metal', [0.16, 0.1, 0.3], [-0.24, 4.6, 0.07], { color: TONE.darkGrey })
  k.beam('paint', [-0.05, 4.34, 0.22], [0.05, 4.86, 0.42], 0.05, 0.05)
  k.beam('paint', [0.05, 4.86, 0.42], [0.1, 4.78, 0.78], 0.05, 0.05)
  k.cyl('metal', 0.04, 0.04, 0.09, [0.05, 4.86, 0.42], {
    rot: [0, 0, Math.PI / 2],
    color: TONE.steel,
    seg: 14,
  })
  k.box('paint', [0.07, 0.08, 0.12], [0.1, 4.77, 0.82], { color: TONE.offWhite })

  if (drill) prospect(k, ap + 0.86)
}

// PROSPECT, ESA's drill for IM-4: a box 257 x 228 x 1721 mm (ESA). Where it sits on the lander
// is not published. It is drawn upright against the outer face of one foil box, with the
// drill string run down to the ground.
function prospect(k: Kit, d: number) {
  wall(k, 90, d, 0, () => {
    const [w, t, h] = [0.257, 0.228, 1.721]
    const [y, z] = [0.36 + h / 2, 0.05 + t / 2]
    k.box('paint', [w, h, t], [0, y, z], { color: TONE.offWhite, chamfer: 0.012 })
    for (const q of [0.55, 1.05, 1.62])
      k.box('metal', [w + 0.012, 0.03, t + 0.012], [0, q, z], { color: TONE.aluminium })
    k.box('foil', [w * 0.8, 0.5, 0.012], [0, 1.34, z + t / 2 + 0.004], { color: TONE.gold })
    k.box('metal', [w * 0.6, 0.26, 0.03], [0, 0.82, z + t / 2 + 0.01], { color: TONE.grey })
    k.cyl('metal', 0.06, 0.06, 0.12, [0, 0.36 + h + 0.05, z], { color: TONE.darkGrey, seg: 20 })
    for (const q of [1.55, 2.05])
      k.box('metal', [0.34, 0.06, 0.08], [0, q, 0.03], { color: TONE.steel })
    k.cyl('metal', 0.05, 0.05, 0.06, [0, 0.34, z], { color: TONE.darkGrey, seg: 18 })
    k.cyl('metal', 0.018, 0.018, 0.34, [0, 0.17, z], { color: TONE.steel, seg: 12 })
    for (let i = 0; i < 6; i++)
      k.torus('metal', 0.022, 0.005, [0, 0.03 + i * 0.045, z], {
        rot: [Math.PI / 2 + 0.25, 0, 0],
        color: TONE.steel,
        seg: 12,
      })
    k.path(
      'rubber',
      [
        [0.1, 2.0, z + 0.06],
        [0.22, 2.2, 0.02],
        [0.27, 2.2, -0.24],
        [0.3, 2.11, -0.42],
      ],
      0.013,
      { color: TONE.darkGrey }
    )
  })
}

// Blue Ghost, Firefly Aerospace. 2 m tall and 3.5 m wide are published. Both come out right
// only if the width runs across opposite footpads and the height to the top of the antenna
// panel, which puts the deck at 1.7 m and each pad at 48 cm across. The rest follows Firefly's
// clean-room photographs of the flight lander and the two side views in NASA's press kit.
export function blueGhost(k: Kit) {
  const COPPER = '#d98b4c'
  const [top, floor] = [1.7, 0.8]
  // Half width of a main face's plane at height y, and half its length.
  const out = (y: number) => lerp(0.86, 0.66, (y - floor) / (top - floor))
  const half = 0.43
  const lean = -Math.atan((out(floor) - out(top)) / (top - floor))
  const slope = Math.hypot(out(floor) - out(top), top - floor)

  // Copper blanket: four broad faces, four narrow ones behind the legs, each its own quilt.
  for (const az of [0, 90, 180, 270]) {
    const c = (x: number, y: number, on = 0): V3 => [out(y) + on, y, -x]
    toward(k, az, () => {
      const seams = az ? [-half, half] : [-half, -0.16, 0.16, half]
      for (let i = 0; i + 1 < seams.length; i++) {
        const [a, b] = [seams[i], seams[i + 1]]
        // On the front the middle gore widens toward the foot, as the seams do in the photo.
        const w = (x: number) => (Math.abs(x) < 0.4 ? x * 1.7 : x)
        quilt(k, 'foil', [c(a, top), c(b, top), c(w(b), floor), c(w(a), floor)], {
          color: i % 2 ? '#dc9254' : COPPER,
          puff: 0.02,
          fold: 0.022,
          perM: 4,
          n: 12,
          m: 14,
        })
      }
      if (!az)
        k.sides((s) => {
          k.beam(
            'foil',
            c(s * 0.16, top - 0.02, 0.012),
            c(s * 0.272, floor + 0.03, 0.012),
            0.02,
            0.014,
            { color: '#e9b98a' }
          )
          k.beam(
            'foil',
            c(s * (half - 0.015), top - 0.02, 0.01),
            c(s * (half - 0.015), floor + 0.03, 0.01),
            0.018,
            0.014,
            { color: '#b86f36' }
          )
        })
      const d = (s: number, y: number): V3 => (s > 0 ? [half, y, -out(y)] : [out(y), y, -half])
      quilt(k, 'foil', [d(-1, top), d(1, top), d(1, floor), d(-1, floor)], {
        color: '#b8692f',
        puff: -0.06,
        fold: 0.03,
        perM: 4,
        n: 8,
        m: 12,
      })
    })
  }

  // Three sides carry a flat solar panel on standoffs, wider than the face behind it.
  for (const az of [90, 180, 270])
    wall(
      k,
      az,
      (out(top) + out(floor)) / 2 + 0.075,
      (top + floor) / 2 + 0.02,
      () => {
        const [w, h] = [1.06, slope + 0.02]
        k.box('paint', [w, h, 0.022], [0, 0, 0], { color: '#8d9094', chamfer: 0.004 })
        k.box('foil', [w - 0.02, h - 0.02, 0.012], [0, 0, -0.018], { color: '#c98a3c' })
        k.plate(
          'paint',
          [
            [-w / 2 + 0.02, -h / 2 + 0.02],
            [w / 2 - 0.02, -h / 2 + 0.02],
            [w / 2 - 0.02, h / 2 - 0.02],
            [-w / 2 + 0.02, h / 2 - 0.02],
          ],
          0.003,
          [0, 0, 0.0125],
          { color: '#8a5a24', bevel: 0 }
        )
        cellGrid(k, [-w / 2 + 0.03, w / 2 - 0.03], [-h / 2 + 0.03, h / 2 - 0.03], 10, 12, 0.0155, {
          color: '#101a3a',
          gap: 0.004,
          clip: 0.01,
          on: (x, y) => !(Math.abs(y) > h / 2 - 0.1 && Math.floor((x + w / 2) / 0.1) % 3 === 0),
        })
        // White terminal blocks along the head and foot.
        for (const y of [-1, 1])
          for (const x of [-0.45, -0.15, 0.15, 0.45]) {
            k.box('paint', [0.09, 0.07, 0.008], [x, y * (h / 2 - 0.06), 0.018], {
              color: TONE.offWhite,
            })
            for (const q of [-0.02, 0.02])
              k.cyl('metal', 0.007, 0.007, 0.006, [x + q, y * (h / 2 - 0.06), 0.025], {
                rot: [Math.PI / 2, 0, 0],
                color: TONE.gold,
                seg: 8,
              })
          }
        for (const x of [-0.4, 0.4])
          for (const y of [-0.34, 0.34])
            k.box('metal', [0.04, 0.04, 0.12], [x, y, -0.06], { color: TONE.steel })
      },
      lean
    )

  // Top deck: a gold-edged plate with cut corners, and what stands on it.
  const rim: P2[] = [
    [0.72, 0.46],
    [0.46, 0.72],
    [-0.46, 0.72],
    [-0.72, 0.46],
    [-0.72, -0.46],
    [-0.46, -0.72],
    [0.46, -0.72],
    [0.72, -0.46],
  ]
  const flat = (y: number, t: number, sc: number, f: Finish, color: string) =>
    k.at([0, y, 0], [Math.PI / 2, 0, 0], () =>
      k.plate(
        f,
        rim.map(([a, b]): P2 => [a * sc, b * sc]),
        t,
        [0, 0, 0],
        { color }
      )
    )
  flat(top + 0.012, 0.035, 1, 'foil', '#d6a340')
  flat(top + 0.033, 0.012, 0.95, 'paint', '#3a3d42')
  k.box('paint', [0.5, 0.02, 0.8], [-0.28, top + 0.045, 0.12], { color: '#17181b' })
  k.box('paint', [0.36, 0.02, 0.5], [0.34, top + 0.045, -0.28], { color: '#4a4d52' })
  k.path(
    'metal',
    [
      [0.66, top + 0.06, 0.4],
      [0.68, top + 0.07, 0],
      [0.66, top + 0.06, -0.4],
    ],
    0.008,
    { color: TONE.gold, seg: 14 }
  )
  for (const [x, z] of [
    [0.6, 0.42],
    [0.6, -0.42],
    [-0.6, -0.42],
  ] as P2[]) {
    k.cyl('foil', 0.03, 0.035, 0.09, [x, top + 0.08, z], { color: COPPER, seg: 14 })
    k.cyl('paint', 0.02, 0.02, 0.03, [x, top + 0.14, z], { color: TONE.offWhite, seg: 12 })
  }
  // The flat antenna box on edge at the left, on its blanketed gimbal.
  k.at([0.4, 1.81, 0.5], [0, 0.5, 0], () => {
    k.box('foil', [0.06, 0.38, 0.72], [0, 0, 0], { color: COPPER, chamfer: 0.012 })
    k.box('paint', [0.012, 0.36, 0.7], [-0.034, 0, 0], { color: TONE.offWhite })
    for (let i = 0; i < 6; i++)
      k.box('metal', [0.006, 0.34, 0.008], [-0.042, 0, -0.29 + i * 0.116], { color: TONE.grey })
    k.box('rubber', [0.075, 0.02, 0.73], [0, 0.18, 0], { color: '#0c0c0e' })
    k.box('foil', [0.16, 0.14, 0.16], [-0.1, -0.06, 0], { color: '#c57a3c', chamfer: 0.04 })
  })
  k.box('foil', [0.16, 0.13, 0.18], [0.3, top + 0.07, 0.36], { color: '#c57a3c', chamfer: 0.04 })
  // The X-ray imager (LEXI) on its pointing mount, and small deck kit.
  k.cyl('metal', 0.06, 0.07, 0.08, [-0.4, top + 0.08, -0.4], { color: TONE.steel, seg: 18 })
  k.at([-0.4, 1.88, -0.4], [0, 0.6, 0.55], () => {
    k.box('foil', [0.24, 0.15, 0.17], [0, 0, 0], { color: COPPER, chamfer: 0.02 })
    k.box('paint', [0.02, 0.13, 0.15], [0.125, 0, 0], { color: TONE.offWhite })
  })
  k.box('foil', [0.14, 0.1, 0.14], [0.05, top + 0.09, -0.52], { color: '#c57a3c', chamfer: 0.03 })
  k.cyl('metal', 0.05, 0.05, 0.05, [0.32, top + 0.08, -0.12], { color: '#8fb4d6', seg: 24 })
  k.box('metal', [0.1, 0.08, 0.16], [-0.1, top + 0.08, 0.5], { color: TONE.steel })

  // Lower deck: gold edge band, silver flaps reaching out to the thrusters on each side.
  const lower: P2[] = [
    [0.95, 0.5],
    [0.5, 0.95],
    [-0.5, 0.95],
    [-0.95, 0.5],
    [-0.95, -0.5],
    [-0.5, -0.95],
    [0.5, -0.95],
    [0.95, -0.5],
  ]
  k.at([0, floor - 0.02, 0], [Math.PI / 2, 0, 0], () =>
    k.plate('foil', lower, 0.05, [0, 0, 0], { color: '#d6a340' })
  )
  for (const az of [0, 90, 180, 270])
    toward(k, az, () => {
      k.sides((s) => {
        quilt(
          k,
          'mesh',
          s > 0
            ? [
                [0.93, 0.8, 0.52],
                [1.2, 0.76, 0.12],
                [1.18, 0.74, 0.1],
                [0.9, 0.78, 0.5],
              ]
            : [
                [1.2, 0.76, -0.12],
                [0.93, 0.8, -0.52],
                [0.9, 0.78, -0.5],
                [1.18, 0.74, -0.1],
              ],
          { color: TONE.silver, n: 2 }
        )
        const flap: V3[] = [
          [0.9, 0.795, s * 0.5],
          [1.22, 0.765, s * 0.3],
          [1.22, 0.755, s * 0.08],
          [0.9, 0.785, s * 0.05],
        ]
        quilt(k, 'mesh', flap, { color: '#a9a6a2', fold: 0.012, perM: 8, n: 5 })
        // A pair of thrusters under white heat blankets.
        k.at([1.08, 0.72, s * 0.1], [0, 0, 0], () => {
          bell(k, 0.022, 0.085, 0.2, [0, -0.2, 0], TONE.steel)
          k.cyl('metal', 0.03, 0.03, 0.12, [0, 0.07, 0], { color: TONE.steel, seg: 14 })
          drumBlanket(k, 0.115, 0.075, 0.19, -0.19, s)
        })
      })
      // Valves and feed lines standing over them.
      k.box('metal', [0.12, 0.08, 0.26], [1.06, 0.83, 0], { color: TONE.steel })
      k.sides((s) =>
        k.path(
          'foil',
          [
            [1.08, 0.85, s * 0.12],
            [1.12, 0.95, s * 0.09],
            [1.0, 0.98, s * 0.03],
            [0.92, 0.88, s * 0.02],
          ],
          0.011,
          { color: '#d98b4c', seg: 14 }
        )
      )
      k.box('foil', [0.12, 0.1, 0.16], [0.95, 0.86, 0.22], { color: COPPER, chamfer: 0.025 })
      k.cyl('metal', 0.035, 0.035, 0.05, [0.96, 0.86, -0.22], {
        rot: [0, 0, Math.PI / 2],
        color: TONE.darkGrey,
        seg: 16,
      })
    })
  // The experiment tray in the front right corner, with its black frame.
  wall(k, 45, 0.86, 0.93, () => {
    k.box('paint', [0.36, 0.24, 0.05], [0, 0, 0.02], { color: '#0c0d0f', chamfer: 0.01 })
    k.box('metal', [0.3, 0.18, 0.03], [0, 0, 0.04], { color: TONE.steel })
    k.box('metal', [0.08, 0.08, 0.05], [-0.04, 0, 0.06], { color: TONE.aluminium })
    for (const x of [-0.11, 0.11])
      k.box('paint', [0.05, 0.015, 0.01], [x, 0.07, 0.057], { color: '#8a1d14' })
  })

  // Belly: copper blanket, adapter ring, and the one large engine.
  drum(
    k,
    'foil',
    [
      [0.5, 0.52],
      [0.62, 0.62],
      [0.72, floor - 0.04],
    ],
    { color: '#b8692f', fold: 0.03, perM: 3, seg: 48, rows: 4 }
  )
  k.lathe(
    'metal',
    [
      [0.46, 0.44],
      [0.55, 0.44],
      [0.55, 0.47],
      [0.52, 0.48],
      [0.52, 0.55],
    ],
    [0, 0, 0],
    { color: TONE.aluminium, seg: 48 }
  )
  k.lathe(
    'metal',
    [
      [0.52, 0.46],
      [0.02, 0.5],
    ],
    [0, 0, 0],
    { color: TONE.grey, seg: 32 }
  )
  bell(k, 0.06, 0.195, 0.4, [0, 0.1, 0], '#b9bbbd')
  k.box('metal', [0.16, 0.12, 0.2], [0.52, 0.52, 0.42], { color: TONE.steel })
  k.cyl('metal', 0.02, 0.02, 0.44, [-0.5, 0.56, 0.5], { color: TONE.gold, seg: 10 })

  // Legs on the diagonals: one foil-wrapped main tube, two braces, and a wide bowl.
  for (const az of [45, 135, 225, 315])
    toward(k, az, () => {
      const foot: V3 = [1.5, 0.1, 0]
      const hip: V3 = [0.86, 1.62, 0]
      const j = mix(hip, foot, 0.8)
      k.tube('foil', hip, j, 0.048, { color: '#c9793a', seg: 20 })
      k.tube('metal', j, mix(hip, foot, 0.9), 0.056, { r2: 0.036, color: TONE.grey, seg: 20 })
      k.tube('metal', mix(hip, foot, 0.9), foot, 0.03, { color: TONE.aluminium, seg: 16 })
      k.box('metal', [0.12, 0.08, 0.12], [0.84, 1.64, 0], { color: TONE.steel })
      k.sides((s) => {
        k.tube('foil', j, [0.86, 0.74, s * 0.34], 0.024, { color: '#c9793a', seg: 12 })
        k.box('metal', [0.06, 0.06, 0.06], [0.87, 0.75, s * 0.34], { color: TONE.steel })
        k.path(
          'foil',
          [
            [1.42, 0.3, s * 0.03],
            [1.46, 0.2, s * 0.045],
            [1.5, 0.1, s * 0.05],
          ],
          0.008,
          { color: TONE.gold, seg: 8 }
        )
      })
      const bowl: P2[] = [
        [0.01, 0],
        [0.09, 0.002],
        [0.17, 0.022],
        [0.24, 0.062],
      ]
      k.lathe('metal', bowl, [1.5, 0, 0], { color: '#4e5054', seg: 36 })
      k.lathe(
        'metal',
        [...bowl].reverse().map(([r, y]): P2 => [r, y + 0.006]),
        [1.5, 0, 0],
        { color: '#c07a45', seg: 36 }
      )
      k.lathe(
        'metal',
        [
          [0.05, 0.01],
          [0.045, 0.06],
          [0.03, 0.1],
        ],
        [1.5, 0, 0],
        { color: TONE.steel, seg: 18 }
      )
    })
}

/** Half a sleeve of white blanket round the outer side of a small engine. */
function drumBlanket(k: Kit, rb: number, rt: number, h: number, y: number, s: number) {
  const mid = s > 0 ? -60 : 60
  skin(
    k,
    'mesh',
    12,
    3,
    (u, v) =>
      polar(mid + lerp(-105, 105, u), lerp(rb, rt, v) + 0.004 * Math.sin(u * 19), y + v * h),
    { color: '#c9c4b6' }
  )
}

// Starship HLS, SpaceX, as in NASA's 2025 picture of it on the surface. NASA gives 52 m tall
// (171 ft) and 9 m across; stations up the hull, the 8.3 m to each foot and the shape of the
// nose are measured off that picture. How far the engines show below the skirt is not
// published. The lettering and flag are left off.
export function starship(k: Kit) {
  const R = 4.5
  const base = 1.7
  const W = (i: number) => ['#c6c7c4', '#c3c4c1', '#c7c8c5', '#c1c2bf'][i % 4]
  const seg = 96
  const course = (y0: number, y1: number, i: number, arc?: P2) =>
    arc
      ? skin(
          k,
          'paint',
          Math.max(6, Math.round(((arc[1] - arc[0]) / 360) * seg)),
          1,
          (u, v) => polar(lerp(arc[0], arc[1], u), R, lerp(y0, y1, v)),
          { color: W(i) }
        )
      : k.lathe(
          'paint',
          [
            [R, y0],
            [R, y1],
          ],
          [0, 0, 0],
          { color: W(i), seg }
        )

  // Hull in welded courses, a shade apart. The lock faces +X, so its course is an arc.
  k.lathe(
    'paint',
    [
      [4.42, base],
      [R, base + 0.08],
      [R, 3.35],
    ],
    [0, 0, 0],
    { color: '#7d8084', seg }
  )
  let n = 0
  for (let y = 3.35; y < 32.9; y += 29.6 / 16) course(y, y + 29.6 / 16, n++)
  const lock: P2 = [35.9, 38.6]
  course(34.75, lock[0], 1)
  course(lock[0], lock[1], 2, [20, 340])
  course(lock[1], 39.4, 0)
  // Nose: heights below the 52 m tip and the radius there, read off the picture.
  const nose: P2[] = [
    [4.5, 12.6],
    [4.46, 10.8],
    [4.27, 9],
    [3.9, 7.2],
    [3.37, 5.4],
    [2.65, 3.6],
    [1.77, 1.8],
    [1.22, 0.9],
    [0.8, 0.36],
    [0.45, 0.1],
    [0.02, 0],
  ]
  const curve = new THREE.CatmullRomCurve3(nose.map(([r, d]) => new THREE.Vector3(r, 52 - d, 0)))
  const cone = curve.getPoints(44).map((p): P2 => [Math.max(0.01, Math.min(R, p.x)), p.y])
  k.lathe('paint', cone, [0, 0, 0], { color: '#c6c7c4', seg })
  const noseR = (y: number) => {
    const i = Math.max(
      1,
      cone.findIndex((p) => p[1] > y)
    )
    const [a, b] = [cone[i - 1], cone[i]]
    return lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1]))
  }
  for (const y of [39.42, 41.2, 43.9, 46.4])
    k.lathe(
      'paint',
      [
        [noseR(y - 0.02) + 0.005, y - 0.02],
        [noseR(y + 0.02) + 0.005, y + 0.02],
      ],
      [0, 0, 0],
      { color: '#9fa09d', seg }
    )
  for (let y = 7.05; y < 32; y += 7.4)
    k.lathe(
      'paint',
      [
        [R + 0.004, y - 0.015],
        [R + 0.004, y + 0.015],
      ],
      [0, 0, 0],
      { color: '#9fa09d', seg }
    )

  // The black band: six groups of three oval ports, with a gap below the lock for the lift.
  const [bandLo, bandHi] = [32.95, 34.75]
  for (let i = 0; i < 6; i++) {
    const mid = 30 + i * 60
    for (const q of [-1, 0, 1])
      opening(k, 'paint', {
        r: R + 0.01,
        az: mid + q * 11.5,
        y: 33.85,
        hw: 5.75 * DEG * R,
        hh: 0.9,
        cut: oval(0.33, 0.72),
        inner: R - 0.55,
        color: '#0b0c0e',
        lip: '#1d1e21',
        back: '#030304',
        n: [6, 6],
      })
    const gap = (a: number, b: number, color: string) =>
      skin(k, 'paint', 6, 1, (u, v) => polar(lerp(a, b, u), R + 0.01, lerp(bandLo, bandHi, v)), {
        color,
      })
    const next = mid + 17.25
    if (i === 5) {
      gap(next, next + 4.75, '#0b0c0e')
      gap(next + 4.75, next + 20.75, '#c6c7c4')
      gap(next + 20.75, next + 25.5, '#0b0c0e')
    } else gap(next, next + 25.5, '#0b0c0e')
    if (i !== 5)
      toward(k, next + 12.75, () => k.box('glow', [0.02, 0.5, 0.1], [R + 0.02, 33.85, 0]))
  }

  // A shut hatch beside the lock shows only as a thin outline.
  for (const [a, b, y0, y1] of [
    [23, 52, 38.55, 38.59],
    [23, 52, 37.4, 37.44],
    [23, 23.4, 37.4, 38.59],
    [51.6, 52, 37.4, 38.59],
  ])
    skin(
      k,
      'paint',
      a + 1 > b ? 1 : 12,
      1,
      (u, v) => polar(lerp(a, b, u), R + 0.005, lerp(y0, y1, v)),
      { color: '#8f908d' }
    )

  // One row of ten lit windows, centred over the lock.
  for (let i = 0; i < 10; i++) {
    const y = 42.4
    const r = noseR(y)
    toward(k, (i - 4.5) * 7.3, () =>
      k.at([r, y, 0], [0, Math.PI / 2, 0], () =>
        k.at([0, 0, 0], [-0.045, 0, 0], () => {
          const o: P2[] = [
            [-0.19, -0.42],
            [-0.12, -0.5],
            [0.12, -0.5],
            [0.19, -0.42],
            [0.19, 0.42],
            [0.12, 0.5],
            [-0.12, 0.5],
            [-0.19, 0.42],
          ]
          k.plate(
            'paint',
            o.map(([a, b]): P2 => [a * 1.4, b * 1.2]),
            0.07,
            [0, 0, 0],
            { color: '#08080a' }
          )
          k.plate('glow', o, 0.03, [0, 0, 0.024], { bevel: 0 })
        })
      )
    )
  }

  // The lock: a square opening with a dark room behind it, its door swung out on two arms.
  {
    const [hw, h, y] = [20 * DEG, lock[1] - lock[0], (lock[0] + lock[1]) / 2]
    const w = 2 * R * Math.sin(hw)
    const face = R * Math.cos(hw)
    const deep = 2.6
    k.box('paint', [0.1, h, w], [face - deep, y, 0], { color: '#101114' })
    k.sides((s) =>
      k.box('paint', [deep + 0.02, h, 0.08], [face - deep / 2, y, s * (w / 2 + 0.03)], {
        color: '#1b1c20',
      })
    )
    k.box('paint', [deep + 0.55, 0.08, w + 0.1], [face - deep / 2 + 0.22, lock[0] - 0.02, 0], {
      color: '#34363b',
    })
    k.box('paint', [deep + 0.3, 0.08, w + 0.1], [face - deep / 2 + 0.1, lock[1] + 0.02, 0], {
      color: '#1b1c20',
    })
    k.box('glow', [0.6, 0.03, 0.12], [face - 1.6, lock[1] - 0.05, 0.6])
    k.cyl('paint', 0.62, 0.62, 0.08, [face - deep + 0.1, y - 0.1, 0.2], {
      rot: [0, 0, Math.PI / 2],
      color: '#5b5e63',
      seg: 32,
    })
    // Door: a piece of the hull's own curve.
    const door = (r: number, c: string, flip: boolean) =>
      skin(
        k,
        'paint',
        14,
        1,
        (u, v) => {
          const p = polar(
            lerp(-18.5, 18.5, flip ? 1 - u : u),
            r,
            lerp(lock[0] + 0.35, lock[1] + 0.25, v)
          )
          return [p[0] + 2.35, p[1], p[2] + 1.35]
        },
        { color: c }
      )
    door(R + 0.05, '#cfd0cd', false)
    door(R - 0.07, '#8e9195', true)
    // The seal line and latches on its outer face.
    for (const [a, b, v0, v1] of [
      [-16.5, 16.5, 0.93, 0.945],
      [-16.5, 16.5, 0.055, 0.07],
      [-16.5, -16, 0.055, 0.945],
      [16, 16.5, 0.055, 0.945],
      [-16, 16, 0.495, 0.505],
    ])
      skin(
        k,
        'paint',
        b - a > 2 ? 12 : 1,
        1,
        (u, v) => {
          const p = polar(
            lerp(a, b, u),
            R + 0.057,
            lerp(lock[0] + 0.35, lock[1] + 0.25, lerp(v0, v1, v))
          )
          return [p[0] + 2.35, p[1], p[2] + 1.35]
        },
        { color: '#8f908d' }
      )
    k.sides((s) => {
      const a = polar(-s * 18.5, R - 0.01, y + 0.3)
      k.box('paint', [0.14, h - 0.08, 0.05], [a[0] + 2.35, a[1], a[2] + 1.35], {
        color: TONE.offWhite,
      })
      k.beam(
        'metal',
        [face - 0.7, y + 0.3 + s * 0.85, 0.5],
        [R + 2.3, y + 0.3 + s * 0.85, 1.0],
        0.16,
        0.12,
        { color: TONE.aluminium }
      )
    })
    // The gantry the lift hangs from, and the lift's two lines.
    for (const z of [-0.95, 0.95]) {
      k.beam('metal', [face - 1.2, lock[1] - 0.3, z], [R + 2.0, lock[1] - 0.3, z], 0.14, 0.2, {
        color: TONE.steel,
      })
      k.tube('metal', [R + 1.9, lock[1] - 0.35, z], [R + 1.9, 3.0, z], 0.03, {
        color: TONE.offWhite,
        seg: 6,
        dust: 0,
      })
    }
    k.beam('metal', [R + 1.9, lock[1] - 0.3, -1.1], [R + 1.9, lock[1] - 0.3, 1.1], 0.12, 0.16, {
      color: TONE.steel,
    })
  }
  // Rails down the hull for the lift, and the lamp over where it lands.
  k.sides((s) =>
    k.box('paint', [0.09, 29.4, 0.09], [R - 0.01, 18.2, s * 0.55], { color: '#a9aaa7' })
  )
  k.box('paint', [0.12, 0.3, 0.95], [R + 0.04, 7.45, 0], { color: '#2a2c30' })
  k.box('glow', [0.03, 0.16, 0.8], [R + 0.105, 7.45, 0])

  // The lift cage near the ground: white frame, mesh end walls, folding rails in front.
  k.at([R + 1.9, 0.32, 0], [0, 0, 0], () => {
    const [d, w, h] = [2.5, 3.7, 2.6]
    const P = (x: number, y: number, z: number): V3 => [(x * d) / 2, y * h, (z * w) / 2]
    k.box('mesh', [d, 0.09, w], [0, 0, 0], { color: '#8f9296' })
    for (const x of [-1, 1])
      for (const z of [-1, 1]) k.beam('paint', P(x, 0, z), P(x, 1, z), 0.1, 0.1)
    for (const y of [0.02, 1]) {
      for (const x of [-1, 1]) k.beam('paint', P(x, y, -1), P(x, y, 1), 0.1, 0.1)
      for (const z of [-1, 1]) k.beam('paint', P(-1, y, z), P(1, y, z), 0.1, 0.1)
    }
    k.beam('paint', P(-1, 1, 0), P(1, 1, 0), 0.12, 0.1)
    k.box('paint', [0.4, 0.2, w * 0.62], [0, h + 0.1, 0], { color: TONE.offWhite })
    k.sides((s) => {
      wall(k, s * -90, w / 2, 0, () =>
        k.plate(
          'mesh',
          [
            [-d / 2, 0],
            [d / 2, 0],
            [d / 2, h],
            [s * d * 0.12, h],
            [-s * d * 0.2, 0.7],
            [-d / 2, 0.7],
          ].map(([a, b]): P2 => [a, b]),
          0.03,
          [0, 0, 0],
          { color: '#c9cac8' }
        )
      )
      k.beam('paint', P(1, 0.5, s * 1), P(1, 0.5, s * 0.36), 0.05, 0.05)
      k.beam('paint', P(1, 0.5, s * 1), P(1, 0.05, s * 0.36), 0.04, 0.04)
      k.path(
        'paint',
        [
          P(1, 0, s * 0.95),
          P(1.55, 0, s * 0.95),
          P(1.6, 0.42, s * 0.95),
          P(1.15, 0.44, s * 0.95),
          P(1, 0.4, s * 0.95),
        ],
        0.035,
        { seg: 18, tight: 0.1 }
      )
      k.beam('paint', P(-1, 0.1, s), P(-1, 0.95, -s), 0.04, 0.04)
    })
  })

  // Four legs: black panel on the hull, a hinge fairing, one strut, two braces to the skirt.
  for (const az of [45, 135, 225, 315]) {
    const arc = (y: number) => lerp(1.75, 1.02, (y - base) / 6.7)
    skin(
      k,
      'paint',
      10,
      8,
      (u, v) => {
        const y = lerp(base + 0.05, 8.55, v)
        const w = arc(y) * (v > 0.9 ? Math.sqrt(1 - ((v - 0.9) * 6.4) ** 2) : 1)
        return polar(az + (lerp(-w, w, u) / R) * (180 / Math.PI), R + 0.03, y)
      },
      { color: '#0a0b0d' }
    )
    toward(k, az, () => {
      const hinge: V3 = [5.05, 7.15, 0]
      const foot: V3 = [8.25, 0.5, 0]
      const knee = mix(hinge, foot, 0.86)
      k.at([4.5, 7.35, 0], [0, 0, 0], () =>
        k.plate(
          'paint',
          [
            [-0.1, -0.75],
            [0.62, -0.4],
            [0.66, -0.1],
            [0, 0.95],
            [-0.1, 0.95],
          ],
          0.5,
          [0, 0, 0],
          { color: '#15161a', bevel: 0.04 }
        )
      )
      k.cyl('metal', 0.24, 0.24, 0.62, hinge, {
        rot: [Math.PI / 2, 0, 0],
        color: '#3b3e43',
        seg: 24,
      })
      k.tube('paint', hinge, knee, 0.27, { color: '#24262a', seg: 28 })
      k.tube('paint', mix(hinge, foot, 0.1), mix(hinge, foot, 0.46), 0.3, {
        color: '#1b1d20',
        seg: 28,
      })
      k.tube('paint', knee, foot, 0.23, { r2: 0.14, color: '#2c2e33', seg: 24 })
      k.tube('metal', mix(hinge, foot, 0.83), mix(hinge, foot, 0.89), 0.33, {
        color: '#3b3e43',
        seg: 28,
      })
      for (const t of [0.1, 0.46, 0.7])
        k.tube('metal', mix(hinge, foot, t), mix(hinge, foot, t + 0.012), 0.315, {
          color: '#4a4d52',
          seg: 28,
        })
      k.sides((s) => {
        k.tube('paint', knee, [3.95, 1.95, s * 1.95], 0.15, { color: '#24262a', seg: 18 })
        k.tube(
          'metal',
          mix(knee, [3.95, 1.95, s * 1.95], 0.45),
          mix(knee, [3.95, 1.95, s * 1.95], 0.5),
          0.18,
          { color: '#4a4d52', seg: 18 }
        )
      })
      k.lathe(
        'paint',
        [
          [0.02, 0],
          [0.8, 0],
          [1.02, 0.1],
          [0.99, 0.15],
          [0.3, 0.17],
          [0.24, 0.3],
          [0.16, 0.5],
        ],
        [8.25, 0, 0],
        { color: '#1b1d20', seg: 44 }
      )
    })
  }

  // Under the skirt: the thrust dome, three wide vacuum bells and three smaller ones.
  k.lathe(
    'metal',
    [
      [4.42, base + 0.02],
      [4.3, base + 0.5],
      [4.3, 3.0],
    ].reverse() as P2[],
    [0, 0, 0],
    { color: '#3b3e43', seg: 64 }
  )
  k.lathe(
    'metal',
    [
      [4.3, 3.0],
      [0.02, 3.2],
    ],
    [0, 0, 0],
    { color: '#3b3e43', seg: 48 }
  )
  for (let i = 0; i < 3; i++) {
    bell(k, 0.24, 1.15, 2.1, polar(i * 120 + 45, 2.45, 0.9), '#7d7a76')
    bell(k, 0.22, 0.64, 1.5, polar(i * 120 + 105, 1.05, 1.35), '#6b6864')
  }
}

// Blue Moon Mark 2, Blue Origin's crewed lander. 16 m tall is published. Everything else is
// measured off Blue Origin's 2028 rendering (NASA) with that height as the ruler: a 5.4 m
// cabin at the bottom, four tanks between radiators, a copper truss and the big hydrogen
// tank. Pads are 6.1 m out, and round, as on Blue Origin's full-size mockup. The engines are
// hidden in the picture; three bells inside the skirt are the plainest guess.
export function mk2(k: Kit) {
  const R = 2.7
  const COPPER = '#cf8a55'
  const GOLD = '#dba53a'

  // Skirt, bells, base plate and the blue band.
  k.lathe(
    'paint',
    [
      [1.12, 1.58],
      [1.05, 1.62],
      [0.98, 2.12],
    ],
    [0, 0, 0],
    { color: '#8b8e92', seg: 48 }
  )
  k.lathe(
    'metal',
    [
      [0.94, 2.1],
      [1.05, 1.6],
    ],
    [0, 0, 0],
    { color: TONE.darkGrey, seg: 48 }
  )
  for (let i = 0; i < 3; i++) bell(k, 0.1, 0.42, 0.85, polar(i * 120, 0.54, 1.42), TONE.titanium)
  k.lathe(
    'paint',
    [
      [0.9, 2.12],
      [2.5, 2.1],
      [2.76, 2.2],
      [2.76, 2.34],
      [2.72, 2.37],
    ],
    [0, 0, 0],
    { color: '#c9cac7', seg: 96 }
  )
  k.lathe(
    'paint',
    [
      [2.755, 2.35],
      [2.765, 2.37],
      [2.765, 2.56],
      [2.74, 2.58],
    ],
    [0, 0, 0],
    { color: '#0f2170', seg: 96 }
  )

  // Cabin: a white drum of separate panels, each a shade off its neighbours.
  k.lathe(
    'paint',
    [
      [R - 0.02, 2.5],
      [R - 0.02, 5.9],
    ],
    [0, 0, 0],
    { color: '#6d7074', seg: 72 }
  )
  const rows = [2.58, 3.4, 4.1, 4.8, 5.5, 5.88]
  for (let j = 0; j + 1 < rows.length; j++)
    for (let i = 0; i < 16; i++) {
      if ((i === 0 || i === 15) && j < 4) continue
      const a = i * 22.5
      const tone = 0.76 + 0.09 * hash(i, j, 4)
      const c = new THREE.Color().setRGB(tone, tone, tone * 0.985, THREE.SRGBColorSpace)
      skin(
        k,
        'paint',
        5,
        1,
        (u, v) =>
          polar(lerp(a + 0.14, a + 22.36, u), R, lerp(rows[j] + 0.007, rows[j + 1] - 0.007, v)),
        { color: `#${c.getHexString()}` }
      )
    }
  k.lathe(
    'paint',
    [
      [R, 5.86],
      [2.76, 5.9],
      [2.76, 5.98],
      [R, 6.0],
    ],
    [0, 0, 0],
    { color: TONE.offWhite, seg: 72 }
  )
  // Hatch: a heavy frame, a rounded door with its port and dogs, and the wall round it.
  skin(k, 'paint', 10, 1, (u, v) => polar(lerp(-22.3, 22.3, u), R, lerp(2.58, 5.49, v)), {
    color: '#cfd0cd',
  })
  k.at([0, 0, 0], [0, Math.PI / 2, 0], () => {
    k.plate(
      'paint',
      [
        [-0.64, 2.98],
        [0.64, 2.98],
        [0.64, 5.18],
        [-0.64, 5.18],
      ],
      0.3,
      [0, 0, R - 0.02],
      { color: '#c6c7c4', bevel: 0.03 }
    )
    const door = (w: number, h: number, c: number): P2[] => [
      [-w + c, -h],
      [w - c, -h],
      [w - c * 0.3, -h + c * 0.3],
      [w, -h + c],
      [w, h - c],
      [w - c * 0.3, h - c * 0.3],
      [w - c, h],
      [-w + c, h],
      [-w + c * 0.3, h - c * 0.3],
      [-w, h - c],
      [-w, -h + c],
      [-w + c * 0.3, -h + c * 0.3],
    ]
    k.plate('paint', door(0.5, 0.88, 0.2), 0.03, [0, 4.1, R + 0.135], { color: '#5d6064' })
    k.plate('paint', door(0.45, 0.83, 0.18), 0.09, [0, 4.1, R + 0.16], {
      color: TONE.white,
      bevel: 0.025,
    })
    k.cyl('metal', 0.09, 0.09, 0.03, [0, 4.4, R + 0.21], {
      rot: [Math.PI / 2, 0, 0],
      color: TONE.steel,
      seg: 24,
    })
    k.cyl('gloss', 0.065, 0.065, 0.034, [0, 4.4, R + 0.212], { rot: [Math.PI / 2, 0, 0], seg: 24 })
    k.box('metal', [0.26, 0.08, 0.05], [0.12, 4.05, R + 0.22], { color: TONE.darkGrey })
    k.cyl('metal', 0.035, 0.035, 0.03, [0, 3.62, R + 0.21], {
      rot: [Math.PI / 2, 0, 0],
      color: TONE.darkGrey,
      seg: 14,
    })
    k.sides((s) => {
      for (const y of [3.42, 3.9, 4.3, 4.78]) {
        k.box('metal', [0.09, 0.07, 0.07], [s * 0.53, y, R + 0.17], { color: TONE.steel })
        k.cyl('metal', 0.02, 0.02, 0.09, [s * 0.53, y, R + 0.21], {
          rot: [Math.PI / 2, 0, 0],
          color: TONE.darkGrey,
          seg: 10,
        })
      }
      k.path(
        'metal',
        [
          [s * 0.76, 3.3, R + 0.04],
          [s * 0.76, 3.34, R + 0.13],
          [s * 0.76, 4.2, R + 0.13],
          [s * 0.76, 4.24, R + 0.04],
        ],
        0.018,
        { color: TONE.steel, seg: 16, tight: 0.05 }
      )
    })
    // Lamps over the hatch, and the ladder to the ground.
    k.sides((s) =>
      k.cyl('metal', 0.04, 0.05, 0.12, [s * 0.5, 5.3, R + 0.08], {
        rot: [1.2, 0, 0],
        color: TONE.steel,
        seg: 14,
      })
    )
    const at = (t: number, x: number): V3 => [x, lerp(3.02, 0.04, t), lerp(R + 0.2, 4.0, t)]
    k.sides((s) => {
      k.beam('metal', at(0, s * 0.31), at(1, s * 0.31), 0.05, 0.09, { color: TONE.aluminium })
      k.box('metal', [0.11, 0.22, 0.14], [s * 0.31, 2.98, R + 0.17], { color: TONE.steel })
      k.tube('metal', at(0.32, s * 0.31), [s * 0.31, 2.3, R + 0.06], 0.02, {
        color: TONE.steel,
        seg: 8,
      })
      k.cyl('metal', 0.05, 0.06, 0.03, [s * 0.31, 0.015, 4.01], { color: TONE.steel, seg: 14 })
    })
    for (let i = 1; i < 11; i++)
      k.beam('metal', at(i / 11, -0.31), at(i / 11, 0.31), 0.03, 0.05, { color: TONE.aluminium })
  })
  // Handholds and vents round the cabin, and the round antenna by the front left leg.
  for (const az of [78, 112, 168, 192, 258, 282])
    toward(k, az, () =>
      k.path(
        'metal',
        [
          [R, 3.5, 0],
          [R + 0.08, 3.52, 0],
          [R + 0.08, 3.98, 0],
          [R, 4.0, 0],
        ],
        0.016,
        { color: TONE.steel, seg: 8, tight: 0.05 }
      )
    )
  for (const az of [90, 180, 270])
    wall(k, az, R, 4.45, () => {
      k.box('metal', [0.5, 0.36, 0.03], [0, 0, 0.0], { color: '#a9acaf' })
      for (let i = 0; i < 5; i++)
        k.box('paint', [0.44, 0.02, 0.02], [0, -0.12 + i * 0.06, 0.02], { color: TONE.darkGrey })
    })
  toward(k, -66, () => {
    k.tube('metal', [R, 5.55, 0], [3.02, 5.62, 0], 0.03, { color: TONE.steel, seg: 10 })
    k.dish('paint', 0.24, 0.07, [3.02, 5.62, 0], {
      rot: [0, 0, -Math.PI / 2 + 0.15],
      color: TONE.white,
      feed: false,
    })
  })

  // Tank bay: a tank in each opening, copper blanket round it, radiators over the posts.
  drum(
    k,
    'foil',
    [
      [1.15, 5.95],
      [1.15, 9.0],
    ],
    { color: '#5c3a22', seg: 24, rows: 1 }
  )
  for (const az of [0, 90, 180, 270]) {
    opening(k, 'foil', {
      r: 2.68,
      az,
      y: 7.44,
      hw: 45 * DEG * 2.68,
      hh: 1.56,
      cut: slot(1.06, 1.42, 0.24),
      inner: 1.3,
      n: [16, 16],
      rings: 3,
      fold: 0.05,
      color: COPPER,
      lip: '#6a4026',
    })
    toward(k, az, () => {
      tank(k, 'foil', 0.9, 2.56, [2.12, 7.42, 0], { color: '#e3b13e', dome: 0.62, seg: 36 })
      for (const y of [6.76, 8.08])
        band(k, 'foil', 0.9, y, 0.05, [2.12, 0, 0], { color: '#d09a30', seg: 36 })
      k.cyl('metal', 0.26, 0.2, 0.18, [2.12, 8.78, 0], { color: TONE.steel, seg: 28 })
      k.cyl('metal', 0.2, 0.26, 0.2, [2.12, 6.06, 0], { color: TONE.steel, seg: 28 })
      k.path(
        'metal',
        [
          [2.3, 8.82, 0.1],
          [2.62, 8.86, 0.34],
          [2.6, 8.7, 0.8],
        ],
        0.03,
        { color: TONE.steel, seg: 9 }
      )
    })
    wall(k, az + 45, 2.78, 7.42, () => {
      k.box('paint', [1.62, 3.14, 0.09], [0, 0, 0.05], { color: '#3d4044', chamfer: 0.015 })
      for (const [y, h] of [
        [-1.05, 0.98],
        [0, 1.02],
        [1.05, 0.98],
      ]) {
        k.box('paint', [1.56, h, 0.02], [0, y, 0.1], {
          color: y ? '#43464a' : '#4b4e53',
          chamfer: 0.006,
        })
        for (const x of [-0.2, 0.2])
          for (const d of [-0.05, 0.05])
            k.plate(
              'paint',
              [
                [-0.11, -0.012],
                [0.11, -0.012],
                [0.11, 0.012],
                [-0.11, 0.012],
              ],
              0.02,
              [x, y + d - 0.1, 0.113],
              { color: '#1a1b1e', bevel: 0 }
            )
      }
      for (const x of [-0.6, 0.6])
        for (const y of [-1.2, 1.2])
          k.box('metal', [0.1, 0.16, 0.16], [x, y, -0.04], { color: TONE.steel })
      k.path(
        'metal',
        [
          [-0.12, 1.56, 0.02],
          [-0.1, 1.72, 0.0],
          [0.0, 1.76, -0.02],
          [0.1, 1.7, 0],
          [0.12, 1.56, 0.02],
        ],
        0.025,
        { color: TONE.steel, seg: 8 }
      )
    })
  }

  // Truss ring: copper blanket behind eight gold A-frames.
  k.lathe(
    'metal',
    [
      [2.6, 8.98],
      [2.74, 9.0],
      [2.74, 9.08],
      [2.62, 9.1],
    ],
    [0, 0, 0],
    { color: '#b98350', seg: 72 }
  )
  drum(
    k,
    'foil',
    [
      [2.64, 9.06],
      [2.6, 10.44],
    ],
    { color: COPPER, fold: 0.08, perM: 1.2, seg: 72, rows: 7 }
  )
  for (let i = 0; i < 8; i++) {
    const [lo, hi] = [9.06, 10.4]
    for (const s of [-1, 1])
      k.beam('foil', polar(i * 45, 2.72, hi), polar(i * 45 + s * 20, 2.76, lo), 0.075, 0.05, {
        color: '#d9a55a',
      })
    toward(k, i * 45, () =>
      k.box('foil', [0.08, 0.14, 0.22], [2.71, hi - 0.03, 0], { color: '#d9a55a', chamfer: 0.02 })
    )
  }

  // The hydrogen tank under gold blanket: courses, hems, and a domed top.
  const T = 2.55
  k.lathe(
    'foil',
    [
      [2.58, 10.4],
      [2.66, 10.45],
      [2.66, 10.52],
      [2.58, 10.58],
    ],
    [0, 0, 0],
    { color: '#e8b94c', seg: 80 }
  )
  drum(
    k,
    'foil',
    [
      [T, 10.54],
      [T, 13.66],
    ],
    { color: GOLD, fold: 0.03, perM: 1.3, seg: 76, rows: 9 }
  )
  band(k, 'foil', T, 10.95, 0.07, [0, 0, 0], { color: '#e8b94c', seg: 80 })
  band(k, 'foil', T, 13.66, 0.09, [0, 0, 0], { color: '#e8b94c', seg: 80 })
  const dome: P2[] = Array.from({ length: 9 }, (_, i) => [
    T * Math.cos((i / 8) * 88 * DEG),
    13.66 + 1.5 * Math.sin((i / 8) * 88 * DEG),
  ])
  drum(k, 'foil', dome, { color: '#d99c38', fold: 0.05, perM: 1.1, seg: 64, rows: 1 })
  k.cyl('metal', 0.4, 0.5, 0.1, [0, 15.18, 0], { color: TONE.steel, seg: 32 })

  // Thruster pods on a gold frame over the dome, halfway between the legs.
  for (const az of [0, 90, 180, 270])
    toward(k, az, () => {
      k.box('foil', [0.34, 0.74, 0.4], [2.52, 15.62, 0], { color: '#dba53a', chamfer: 0.04 })
      k.box('metal', [0.1, 0.6, 0.34], [2.7, 15.62, 0], { color: '#6b5a3a' })
      for (const y of [15.4, 15.62, 15.84])
        bell(k, 0.035, 0.1, 0.2, [2.98, y, 0], TONE.darkGrey, [0, 0, Math.PI / 2])
      k.sides((s) =>
        bell(k, 0.03, 0.08, 0.16, [2.52, 15.62, s * 0.38], TONE.darkGrey, [
          (s * -Math.PI) / 2,
          0,
          0,
        ])
      )
      k.tube('foil', [2.5, 15.28, 0.1], [1.88, 14.48, 0.72], 0.04, { color: '#c98f35', seg: 10 })
      k.tube('foil', [2.5, 15.28, -0.1], [1.88, 14.48, -0.72], 0.04, { color: '#c98f35', seg: 10 })
      k.tube('foil', [2.56, 15.28, 0], [2.5, 13.75, 0], 0.035, { color: '#c98f35', seg: 10 })
      k.beam('foil', [2.38, 15.74, 0], [0, 15.42, 0], 0.09, 0.07, { color: '#d9a55a' })
      k.beam('foil', [2.4, 15.78, -0.14], [0.14, 15.78, -2.4], 0.08, 0.08, { color: '#d9a55a' })
      k.box('metal', [0.18, 0.1, 0.24], [2.7, 15.16, 0.22], { color: TONE.darkGrey })
      k.box('glow', [0.14, 0.02, 0.2], [2.72, 15.1, 0.22])
    })

  // Solar wings standing off either flank: two leaves each, toward the front.
  k.sides((s) => {
    const az = s * -84
    k.at(polar(az, 2.98, 10.6), [0, -s * 45 * DEG + Math.PI / 2, 0], () => {
      for (const y of [-0.76, 0.76])
        k.panel([1.24, 1.48], [0, y, 0], {
          t: 0.04,
          color: '#14245c',
          frame: TONE.offWhite,
          back: '#3b3e43',
        })
      for (const y of [-1.3, 0, 1.3])
        k.box('metal', [0.1, 0.09, 0.08], [0.2, y, -0.05], { color: TONE.steel })
    })
    for (const y of [9.35, 10.6, 11.85]) {
      k.tube('metal', polar(az, 2.5, y), polar(az, 2.96, y), 0.035, { color: TONE.steel, seg: 10 })
      k.tube('metal', polar(az, 2.5, y - 0.2), polar(az, 2.94, y), 0.022, {
        color: TONE.steel,
        seg: 8,
      })
    }
  })

  // Legs: white, jointed at a knee held off the cabin, with two long braces low down.
  for (const az of [45, 135, 225, 315])
    toward(k, az, () => {
      const W = TONE.white
      const foot: V3 = [6.1, 0.22, 0]
      const knee: V3 = [4.2, 3.35, 0]
      const hip: V3 = [3.1, 5.2, 0]
      k.tube('paint', foot, knee, 0.15, { r2: 0.17, color: W, seg: 24 })
      k.tube('paint', knee, mix(knee, hip, 0.62), 0.125, { color: W, seg: 22 })
      k.tube('paint', mix(knee, hip, 0.62), hip, 0.095, { color: '#c9cac7', seg: 20 })
      for (const t of [0.04, 0.3, 0.62, 0.9])
        k.tube('paint', mix(foot, knee, t), mix(foot, knee, t + 0.02), 0.18, {
          color: '#b9bab7',
          seg: 16,
        })
      k.sphere('paint', 0.2, knee, { color: W, seg: 14 })
      k.at([2.7, 5.5, 0], [0, 0, 0], () =>
        k.plate(
          'paint',
          [
            [-0.05, 0.4],
            [0.18, 0.4],
            [0.62, -0.5],
            [0.4, -0.58],
            [-0.05, -0.2],
          ],
          0.34,
          [0, 0, 0],
          { color: '#c9cac7', bevel: 0.02 }
        )
      )
      k.sides((s) => {
        const base: V3 = [2.72, 2.42, s * 0.55]
        k.tube('paint', knee, base, 0.075, { color: W, seg: 16 })
        k.tube('metal', mix(knee, base, 0.48), mix(knee, base, 0.6), 0.1, {
          color: TONE.steel,
          seg: 16,
        })
        const low: V3 = [2.5, 2.16, s * 1.05]
        k.tube('paint', mix(foot, knee, 0.05), low, 0.105, { color: W, seg: 18 })
        k.tube('paint', mix(foot, low, 0.52), mix(foot, low, 0.545), 0.13, {
          color: '#b9bab7',
          seg: 18,
        })
        k.box('metal', [0.2, 0.16, 0.2], [2.56, 2.2, s * 1.03], { color: TONE.steel })
        k.box('metal', [0.14, 0.2, 0.16], [2.76, 2.45, s * 0.55], { color: TONE.steel })
      })
      k.cyl('metal', 0.08, 0.1, 0.16, [6.1, 0.18, 0], { color: TONE.steel, seg: 20 })
      pad(k, 0.38, 6.1, { color: '#a7a9ab', h: 0.09, f: 'paint' })
    })
}

// Chang'e-7's lander, CNSA. No dimensions are published; it is drawn 4.8 m across opposite
// pads, the size of the Chang'e-3 to 6 landers whose layout it follows here: a gold-blanketed
// eight-sided bus on four legs, each one main strut with two braces, a throttled main engine
// and a rover's two rails down the front. Its designers do say that the solar wings stand
// upright, for the low polar sun; their size is not published.
export function change7(k: Kit) {
  const GOLD = '#e4ae48'
  const [lo, hi] = [0.86, 1.86]
  const [ap, c] = [0.86, 0.5] // half width over the flats, and half a main face
  const ring = (g: number): P2[] => [
    [ap + g, c],
    [c, ap + g],
    [-c, ap + g],
    [-ap - g, c],
    [-ap - g, -c],
    [-c, -ap - g],
    [c, -ap - g],
    [ap + g, -c],
  ]

  const deck = (y: number, t: number, g: number, f: Finish, color: string) =>
    k.at([0, y, 0], [Math.PI / 2, 0, 0], () => k.plate(f, ring(g), t, [0, 0, 0], { color }))
  deck((lo + hi) / 2, hi - lo - 0.02, -0.02, 'foil', '#7a5418')
  const pts = ring(0.005)
  for (let i = 0; i < 8; i++) {
    const [a, b] = [pts[i], pts[(i + 1) % 8]]
    // Seen from outside, the corner further round (toward +Z) is on the left.
    const q = (p: P2, y: number): V3 => [p[0], y, p[1]]
    const main = i % 2 === 1
    for (const [y0, y1] of [
      [lo, 1.32],
      [1.34, hi],
    ])
      quilt(k, 'foil', [q(b, y1), q(a, y1), q(a, y0), q(b, y0)], {
        color: main ? GOLD : '#d69f3c',
        puff: 0.03,
        fold: 0.022,
        perM: 4,
        n: main ? 12 : 7,
        m: 7,
      })
    k.beam('foil', q(a, lo), q(a, hi), 0.03, 0.03, { color: '#e6b457' })
  }
  deck(hi + 0.01, 0.05, 0.03, 'paint', TONE.offWhite)
  deck(lo - 0.01, 0.05, 0.03, 'metal', TONE.steel)
  deck(hi + 0.038, 0.012, -0.05, 'foil', '#c9962f')

  // Radiators and instrument windows set into the blanket.
  for (const az of [90, 180, 270])
    wall(k, az, ap + 0.03, 1.38, () => {
      k.box('paint', [0.62, 0.5, 0.03], [0, 0.1, 0], { color: az === 180 ? '#17181b' : TONE.white })
      for (const x of [-0.27, 0.27])
        for (const y of [-0.11, 0.31])
          k.cyl('metal', 0.012, 0.012, 0.012, [x, y, 0.018], {
            rot: [Math.PI / 2, 0, 0],
            color: TONE.steel,
            seg: 8,
          })
      k.box('foil', [0.22, 0.16, 0.12], [0.3, -0.36, 0.04], { color: GOLD, chamfer: 0.03 })
    })
  wall(k, 0, ap + 0.02, 1.2, () => {
    k.box('paint', [0.3, 0.22, 0.05], [-0.33, 0.44, 0.01], { color: TONE.black })
    k.cyl('gloss', 0.045, 0.045, 0.05, [-0.38, 0.45, 0.03], { rot: [Math.PI / 2, 0, 0], seg: 20 })
    k.cyl('gloss', 0.03, 0.03, 0.05, [-0.27, 0.45, 0.03], { rot: [Math.PI / 2, 0, 0], seg: 18 })
    k.box('metal', [0.18, 0.12, 0.08], [0.36, -0.2, 0.03], { color: TONE.steel })
  })

  // Four propellant tank ends below the bus, the main bell, and small engines round it.
  for (const az of [45, 135, 225, 315]) {
    k.sphere('foil', 0.33, polar(az, 0.5, 0.86), { scale: [1, 0.72, 1], color: '#b98426', seg: 26 })
    toward(k, az, () => {
      for (const z of [-0.16, 0, 0.16]) bell(k, 0.014, 0.036, 0.09, [0.92, 0.7, z], TONE.steel)
      k.box('metal', [0.1, 0.05, 0.44], [0.9, 0.82, 0], { color: TONE.darkGrey })
    })
  }
  bell(k, 0.07, 0.3, 0.52, [0, 0.27, 0], '#8d8a84')
  k.lathe(
    'foil',
    [
      [0.26, 0.72],
      [0.36, 0.86],
    ],
    [0, 0, 0],
    { color: '#c9962f', seg: 32 }
  )

  // Legs.
  for (const az of [45, 135, 225, 315])
    toward(k, az, () => {
      const foot: V3 = [2.17, 0.14, 0]
      const hip: V3 = [0.98, 1.6, 0]
      const j = mix(hip, foot, 0.62)
      k.tube('foil', hip, j, 0.068, { color: GOLD, seg: 22 })
      k.tube('foil', j, mix(hip, foot, 0.68), 0.082, { color: '#e6b457', seg: 22 })
      k.tube('metal', mix(hip, foot, 0.68), foot, 0.045, { color: TONE.steel, seg: 18 })
      k.box('metal', [0.14, 0.14, 0.16], [0.97, 1.61, 0], { color: TONE.steel })
      k.sides((s) => {
        k.tube('foil', j, [0.86, 0.9, s * 0.38], 0.034, { color: '#c48a2b', seg: 14 })
        k.box('metal', [0.08, 0.08, 0.08], [0.87, 0.9, s * 0.37], { color: TONE.steel })
      })
      pad(k, 0.23, 2.17, { color: TONE.aluminium, h: 0.06 })
      k.sphere('metal', 0.055, foot, { color: TONE.steel, seg: 14 })
    })

  // Two solar wings on edge, one each side, faces to the horizon.
  k.sides((s) => {
    const z0 = s * (ap + 0.04)
    k.cyl('metal', 0.06, 0.06, 0.16, [0, 1.72, s * (ap + 0.08)], {
      rot: [Math.PI / 2, 0, 0],
      color: TONE.steel,
      seg: 20,
    })
    k.tube('metal', [0, 1.72, z0], [0, 1.72, s * 1.24], 0.035, { color: TONE.steel, seg: 14 })
    k.at([0, 1.98, s * 1.76], [0, Math.PI / 2, 0], () => {
      for (const y of [-0.38, 0.38])
        k.panel([1.06, 0.74], [0, y, 0], {
          t: 0.028,
          color: '#0b1434',
          frame: '#b9bcc0',
          both: true,
        })
      for (const x of [-0.46, 0.46])
        k.box('metal', [0.05, 0.08, 0.05], [x, 0, 0], { color: TONE.steel })
    })
    for (const y of [1.45, 2.4])
      k.tube('metal', [0, 1.72, s * 1.02], [0, y, s * 1.24], 0.018, { color: TONE.steel, seg: 8 })
  })

  // Deck: Earth dish on a two-axis mount, panoramic camera mast, payload boxes, whips.
  k.cyl('metal', 0.09, 0.12, 0.16, [-0.38, 1.98, -0.42], { color: TONE.steel, seg: 22 })
  k.box('metal', [0.12, 0.18, 0.16], [-0.38, 2.14, -0.42], { color: TONE.darkGrey })
  k.at([-0.36, 2.24, -0.42], [0, 0.7, 0], () =>
    k.dish('paint', 0.32, 0.1, [0.06, 0.02, 0], {
      rot: [0, 0, -1.25],
      color: TONE.white,
      back: '#b9bcc0',
    })
  )
  k.cyl('paint', 0.035, 0.045, 0.62, [0.5, 2.2, 0.36], { color: TONE.offWhite, seg: 16 })
  k.box('paint', [0.09, 0.05, 0.3], [0.5, 2.53, 0.36], { color: TONE.white })
  k.sides((s) => {
    k.box('paint', [0.13, 0.1, 0.1], [0.52, 2.59, 0.36 + s * 0.1], { color: TONE.offWhite })
    k.cyl('gloss', 0.03, 0.03, 0.03, [0.595, 2.59, 0.36 + s * 0.1], {
      rot: [0, 0, Math.PI / 2],
      seg: 16,
    })
  })
  k.box('foil', [0.46, 0.3, 0.42], [-0.34, 2.05, 0.38], { color: GOLD, chamfer: 0.05 })
  k.box('paint', [0.3, 0.16, 0.34], [0.24, 1.98, -0.46], { color: TONE.offWhite })
  k.sphere('foil', 0.13, [0.02, 2.0, 0.6], { color: '#e6b457', seg: 24 })
  k.sphere('foil', 0.13, [0.02, 2.0, 0.3], { color: '#e6b457', seg: 24 })
  for (const [x, z, h] of [
    [-0.7, 0.1, 0.8],
    [0.68, -0.38, 0.5],
  ])
    k.cyl('metal', 0.007, 0.011, h, [x, 1.9 + h / 2, z], { color: TONE.steel, seg: 8 })
  k.cyl('paint', 0.045, 0.06, 0.14, [-0.62, 1.96, -0.1], {
    rot: [0.3, 0, 0.3],
    color: TONE.black,
    seg: 18,
  })

  // Rover rails from the deck edge to the ground, with cross ties.
  const [head, toe]: V3[] = [
    [0.9, 1.9, 0],
    [2.22, 0.03, 0],
  ]
  k.sides((s) => {
    const z = s * 0.28
    k.beam('metal', [head[0], head[1], z], [toe[0], toe[1], z], 0.05, 0.12, {
      color: TONE.aluminium,
    })
    for (const q of [-0.07, 0.07])
      k.beam(
        'metal',
        [head[0] + 0.02, head[1] + 0.03, z + q],
        [toe[0] + 0.02, toe[1] + 0.03, z + q],
        0.05,
        0.012,
        { color: TONE.steel }
      )
    k.box('metal', [0.14, 0.09, 0.16], [0.88, 1.89, z], { color: TONE.steel })
  })
  for (const t of [0.25, 0.6, 0.9]) {
    const p = mix(head, toe, t)
    k.tube('metal', [p[0], p[1], -0.28], [p[0], p[1], 0.28], 0.016, { color: TONE.steel, seg: 8 })
  }
}

// ULTRA, ispace's one lander since March 2026 (it replaced APEX 1.0). 3.6 m tall and 3.3 m
// wide over the legs are published (ispace spacecraft page). The layout follows ispace's
// rendering as noted for the earlier model here: gold bays between ribs narrowing down to
// one engine, a crown of black solar slabs of uneven height, a dish on a short truss, and
// four black legs with bright dampers. Sizes of those parts are read off it, not published.
export function ultra(k: Kit) {
  const O = 22.5 // corners of the eight-sided body sit between the faces
  const [y0, y1, r0, r1] = [0.8, 1.62, 0.48, 0.97]
  const GOLD = '#d9a440'

  // Tank bays: one quilt per face, bright ribs on the corners, tanks showing as bulges.
  prism(k, 'foil', 8, [r0 - 0.03, y0], [r1 - 0.03, y1], O, { color: '#6b4d1a' })
  for (let i = 0; i < 8; i++) {
    const [a, b] = [i * 45 - O, i * 45 + O]
    const mid = 1.2
    const rm = lerp(r0, r1, (mid - y0) / (y1 - y0))
    quilt(k, 'foil', [polar(a, r1, y1), polar(b, r1, y1), polar(b, rm, mid), polar(a, rm, mid)], {
      color: i % 2 ? GOLD : '#d09a36',
      puff: 0.05,
      fold: 0.022,
      perM: 4,
      n: 10,
      m: 7,
    })
    quilt(k, 'foil', [polar(a, rm, mid), polar(b, rm, mid), polar(b, r0, y0), polar(a, r0, y0)], {
      color: i % 2 ? '#c48d30' : GOLD,
      puff: 0.03,
      fold: 0.02,
      perM: 4,
      n: 8,
      m: 6,
    })
    k.beam('metal', polar(b, r0 + 0.01, y0 - 0.02), polar(b, r1 + 0.015, y1), 0.05, 0.045, {
      color: TONE.aluminium,
    })
    k.beam('metal', polar(a, rm + 0.012, mid), polar(b, rm + 0.012, mid), 0.03, 0.03, {
      color: TONE.aluminium,
    })
  }
  prism(k, 'metal', 8, [r1 + 0.04, y1 - 0.02], [r1 + 0.04, y1 + 0.05], O, { color: TONE.steel })
  prism(k, 'metal', 8, [r0 + 0.03, y0 - 0.06], [r0 + 0.05, y0 + 0.01], O, { color: TONE.steel })

  // Bus: grey panels with a bolted lip, equipment on the open faces.
  prism(k, 'paint', 8, [0.88, y1], [0.88, 2.06], O, { color: '#4a4d52' })
  for (let i = 0; i < 8; i++)
    wall(k, i * 45, 0.88 * Math.cos(O * DEG), 1.85, () => {
      k.box('paint', [0.62, 0.36, 0.018], [0, 0, 0.004], {
        color: i % 2 ? '#8f9296' : '#a3a6a9',
        chamfer: 0.005,
      })
      for (const x of [-0.27, 0.27])
        for (const y of [-0.14, 0.14])
          k.cyl('metal', 0.01, 0.01, 0.01, [x, y, 0.018], {
            rot: [Math.PI / 2, 0, 0],
            color: TONE.steel,
            seg: 8,
          })
    })
  prism(k, 'paint', 8, [0.94, 2.05], [0.92, 2.1], O, { color: TONE.offWhite })
  prism(k, 'foil', 8, [0.86, 2.1], [0.84, 2.115], O, { color: GOLD })

  // The solar crown: black slabs standing on end, lowest at the front.
  const slabs: [number, number, number][] = [
    [0, 0.68, 2.42],
    [1, 0.74, 2.92],
    [3, 0.74, 2.66],
    [4, 0.68, 2.54],
    [5, 0.74, 2.92],
    [7, 0.74, 2.66],
  ]
  for (const [i, w, top] of slabs)
    wall(k, i * 45, 1.0, 1.7, () => {
      const h = top - 1.7
      k.box('paint', [w, h, 0.05], [0, h / 2, 0], { color: '#101114', chamfer: 0.008 })
      k.sides((s) =>
        k.box('metal', [0.014, h, 0.058], [s * (w / 2), h / 2, 0], { color: TONE.steel })
      )
      k.box('metal', [w, 0.014, 0.058], [0, h, 0], { color: TONE.steel })
      cellGrid(
        k,
        [-w / 2 + 0.03, w / 2 - 0.03],
        [0.03, h - 0.03],
        Math.round(w / 0.085),
        Math.round(h / 0.06),
        0.0265,
        { color: '#0a0e1c', gap: 0.004, clip: 0.01 }
      )
      // Frame behind, and the feet that carry it off the bus.
      k.sides((s) => {
        k.beam(
          'metal',
          [s * w * 0.36, 0.03, -0.045],
          [s * w * 0.36, h - 0.04, -0.045],
          0.03,
          0.04,
          { color: TONE.steel }
        )
        k.box('metal', [0.06, 0.06, 0.22], [s * w * 0.36, 0.24, -0.12], { color: TONE.steel })
        if (h > 0.9)
          k.tube('metal', [s * w * 0.36, h * 0.8, -0.05], [s * w * 0.3, 0.4, -0.32], 0.012, {
            color: TONE.steel,
            seg: 8,
          })
      })
      k.box('metal', [w * 0.7, 0.03, 0.03], [0, h * 0.6, -0.045], { color: TONE.steel })
    })
  // Attitude thrusters on short outriggers through the two gaps in the crown.
  for (const az of [90, 270])
    toward(k, az, () => {
      k.sides((s) =>
        k.tube('metal', [0.8, 1.86 + s * 0.08, s * 0.08], [1.18, 1.92, 0], 0.02, {
          color: TONE.aluminium,
          seg: 10,
        })
      )
      thrusters(
        k,
        [1.22, 1.92, 0],
        [
          [0, 1, 0],
          [0, -1, 0],
          [0, 0, 1],
          [0, 0, -1],
          [1, 0, 0],
        ],
        0.13,
        '#b9bcc0'
      )
      k.box('paint', [0.05, 0.22, 0.3], [0.86, 1.86, 0.26], { color: TONE.offWhite })
    })

  // Deck kit and the truss the dish stands on.
  k.box('paint', [0.3, 0.2, 0.34], [-0.42, 2.22, 0.26], { color: TONE.offWhite })
  k.box('foil', [0.26, 0.18, 0.26], [0.4, 2.2, 0.3], { color: GOLD, chamfer: 0.04 })
  k.box('metal', [0.2, 0.12, 0.3], [-0.34, 2.18, -0.42], { color: TONE.steel })
  k.at([0.42, 2.2, -0.32], [0.35, 0, 0.3], () => {
    k.cyl('paint', 0.075, 0.09, 0.22, [0, 0, 0], { color: '#17181b', seg: 20 })
    k.cyl('metal', 0.06, 0.06, 0.03, [0, -0.1, 0], { color: TONE.steel, seg: 18 })
  })
  k.path(
    'rubber',
    [
      [-0.4, 2.13, 0.1],
      [-0.2, 2.15, -0.04],
      [0.1, 2.13, 0.14],
      [0.36, 2.15, 0.2],
    ],
    0.012,
    { color: TONE.darkGrey }
  )
  const pivot: V3 = [0, 3.12, 0]
  k.tube('metal', [0, 2.1, 0], pivot, 0.035, { color: TONE.aluminium, seg: 16 })
  for (let i = 0; i < 3; i++) {
    k.tube('metal', polar(i * 120 + 20, 0.32, 2.11), [0, 2.94, 0], 0.018, {
      color: TONE.steel,
      seg: 8,
    })
    k.tube('metal', polar(i * 120 + 20, 0.17, 2.5), polar(i * 120 + 140, 0.17, 2.5), 0.01, {
      color: TONE.steel,
      seg: 6,
    })
  }
  k.box('metal', [0.14, 0.14, 0.14], pivot, { color: TONE.darkGrey })
  k.at(pivot, [0, 0.6, 0], () =>
    k.dish('paint', 0.42, 0.13, [0.07, 0.02, 0], {
      rot: [0, 0, -1.3],
      color: TONE.white,
      back: '#a9acaf',
    })
  )
  k.cyl('metal', 0.006, 0.009, 0.7, [-0.66, 2.45, 0], { color: TONE.steel, seg: 8 })

  // Engine.
  bell(k, 0.07, 0.29, 0.46, [0, 0.3, 0], '#8d8a84')
  k.cyl('foil', 0.3, 0.2, 0.08, [0, 0.75, 0], { color: GOLD, seg: 28 })

  // Legs: black tube, bright damper let into its lower half, two braces, flat pad.
  for (const az of [22.5, 112.5, 202.5, 292.5])
    toward(k, az, () => {
      const foot: V3 = [1.43, 0.09, 0]
      const hip: V3 = [0.79, 1.36, 0]
      const j = mix(hip, foot, 0.56)
      k.tube('rubber', hip, foot, 0.05, { r2: 0.036, color: '#0b0c0e', seg: 20 })
      k.tube('metal', mix(hip, foot, 0.46), mix(hip, foot, 0.78), 0.062, {
        color: TONE.aluminium,
        seg: 22,
      })
      for (const t of [0.44, 0.77])
        k.tube('metal', mix(hip, foot, t), mix(hip, foot, t + 0.03), 0.072, {
          color: TONE.steel,
          seg: 22,
        })
      k.box('metal', [0.12, 0.12, 0.12], [0.8, 1.36, 0], { color: TONE.steel })
      k.sides((s) => {
        k.tube('rubber', j, [0.54, 0.92, s * 0.24], 0.024, { color: '#0b0c0e', seg: 12 })
        k.box('metal', [0.07, 0.07, 0.07], [0.54, 0.92, s * 0.24], { color: TONE.steel })
      })
      pad(k, 0.22, 1.43, { color: TONE.steel, h: 0.045 })
      k.sphere('metal', 0.045, foot, { color: TONE.steel, seg: 14 })
    })
}

export const LANDERS: Record<string, { build: (k: Kit) => void; sizeM: number }> = {
  'blue-origin-blue-moon-mk1': { build: mk1, sizeM: 8.74 },
  'astrobotic-griffin': { build: griffin, sizeM: 4.5 },
  'spacex-starship-hls': { build: starship, sizeM: 52 },
  'blue-origin-blue-moon-mk2': { build: mk2, sizeM: 16 },
  'cnsa-change-7': { build: change7, sizeM: 4.8 },
  'ispace-apex': { build: ultra, sizeM: 3.6 },
  'ispace-night': { build: ultra, sizeM: 3.6 },
  'firefly-blue-ghost': { build: blueGhost, sizeM: 3.5 },
  'firefly-night': { build: blueGhost, sizeM: 3.5 },
  'im-nova-c': { build: (k) => novaC(k), sizeM: 5.7 },
  'im-4-volatiles': { build: (k) => novaC(k, true), sizeM: 5.7 },
}
