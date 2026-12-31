// Parts for building a machine that looks manufactured.
//
// A machine is a function that lays parts into a Kit, in real metres with +Y up and
// +X forward. Every part names a FINISH (paint, bare metal, foil, solar cells) rather
// than a material, and everything sharing a finish is merged into one mesh, so a rover
// with three hundred parts is six or seven draws instead of three hundred.
//
// Two things the kit does to every part, because their absence is what makes a render
// look like a toy:
//
//   EDGES ARE BROKEN. No machined box has a perfectly sharp corner, and under one hard
//   sun the bright line along a chamfer is most of what says "metal" or "panel". Boxes
//   come chamfered.
//
//   DUST IS IN THE VERTICES. Wheels and feet are grey with it and the mast is clean,
//   and because the coat fades with height it has to be a gradient across a part, not
//   one tone per part.
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { REGOLITH_MATERIAL_NAME } from './surfaceDetail'

export type V3 = [number, number, number]
export type Finish =
  | 'paint' // thermal paint, composite, plastic: matt to satin
  | 'gloss' // glazing, camera glass, enamel
  | 'metal' // bare aluminium or steel
  | 'mesh' // bare metal cloth and perforated sheet
  | 'foil' // insulation blanket; colour decides gold, amber, silver or black
  | 'cells' // solar cells, front face only; use panel()
  | 'rubber' // cable, tyre, fabric
  | 'soil' // made of the ground: berm, sintered pad, spoil
  | 'glow' // lamps, always lit

const FINISH: Record<Finish, { metalness: number; roughness: number; side?: THREE.Side }> = {
  paint: { metalness: 0, roughness: 0.56 },
  gloss: { metalness: 0.4, roughness: 0.12 },
  metal: { metalness: 0.92, roughness: 0.36 },
  mesh: { metalness: 0.8, roughness: 0.5, side: THREE.DoubleSide },
  foil: { metalness: 1, roughness: 0.27, side: THREE.DoubleSide },
  cells: { metalness: 0.35, roughness: 0.22 },
  rubber: { metalness: 0, roughness: 0.92 },
  soil: { metalness: 0, roughness: 1, side: THREE.DoubleSide },
  glow: { metalness: 0, roughness: 0.6 },
}

// The colours flight hardware actually comes in. Whites stop at what the best white
// thermal paint reflects; anything brighter clips.
export const TONE = {
  white: '#dcddda',
  offWhite: '#c3c4c0',
  grey: '#8d9196',
  darkGrey: '#3b3e43',
  black: '#191a1d',
  aluminium: '#c9ccd0',
  steel: '#a7abb0',
  titanium: '#85827e',
  copper: '#b87a4b',
  gold: '#d99a2f',
  amber: '#c9701f',
  silver: '#d9dbde',
  blackFoil: '#2b2b2e',
  cell: '#0d1428',
  cellBlue: '#16265c',
  yellow: '#d6a617',
  red: '#a3261c',
  glass: '#0a0c10',
  goldVisor: '#a5792c',
  lamp: '#eaf2ff',
  soil: '#8f8b82',
} as const

const DEFAULT_TONE: Record<Finish, string> = {
  paint: TONE.white,
  gloss: TONE.glass,
  metal: TONE.aluminium,
  mesh: TONE.steel,
  foil: TONE.gold,
  cells: TONE.cell,
  rubber: TONE.black,
  soil: TONE.soil,
  glow: TONE.lamp,
}

// Dust as it is on the hardware: thick at grade, gone by eye height.
const DUST = new THREE.Color('#403c37')
const DUST_FULL_M = 0.05
const DUST_CLEAR_M = 1.9
const DUST_MAX = 0.55

// The lightness (linear HSL) at which a soil part is drawn at exactly the ground's tone.
const SOIL_SWATCH_L = 0.34
const HSL = { h: 0, s: 0, l: 0 }

type PartOpts = { color?: string; rot?: V3; dust?: number }

const E = new THREE.Euler()
const Q = new THREE.Quaternion()
const P = new THREE.Vector3()
const ONE = new THREE.Vector3(1, 1, 1)
const UP = new THREE.Vector3(0, 1, 0)

const place = (pos: V3, rot: V3 = [0, 0, 0]) =>
  new THREE.Matrix4().compose(P.set(...pos), Q.setFromEuler(E.set(rot[0], rot[1], rot[2])), ONE)

const boxCache = new Map<string, THREE.BufferGeometry>()

/**
 * The frame round a panel's cells: a slab with its face cut away inside `margin`. Nothing
 * lies behind the cells, because from across the base the depth buffer cannot tell a face
 * from one a millimetre in front of it, and white frame flickered through the blue.
 */
function panelFrame(w: number, h: number, t: number, margin: number, both: boolean) {
  const pos: number[] = []
  const nor: number[] = []
  const quad = (c: [number, number, number][], n: [number, number, number]) => {
    for (const i of [0, 1, 2, 0, 2, 3]) pos.push(...c[i]), nor.push(...n)
  }
  const [x, y, z] = [w / 2, h / 2, t / 2]
  const [u, v] = [x - margin, y - margin]
  const ring = (s: 1 | -1) => {
    const at = (a: number, b: number): [number, number, number] => [a * s, b, z * s]
    const n: [number, number, number] = [0, 0, s]
    quad([at(-x, -y), at(x, -y), at(u, -v), at(-u, -v)], n)
    quad([at(x, -y), at(x, y), at(u, v), at(u, -v)], n)
    quad([at(x, y), at(-x, y), at(-u, v), at(u, v)], n)
    quad([at(-x, y), at(-x, -y), at(-u, -v), at(-u, v)], n)
  }
  ring(1)
  if (both) ring(-1)
  else
    quad(
      [
        [x, -y, -z],
        [-x, -y, -z],
        [-x, y, -z],
        [x, y, -z],
      ],
      [0, 0, -1]
    )
  for (const s of [1, -1] as const) {
    quad(
      [
        [x * s, -y, z * s],
        [x * s, -y, -z * s],
        [x * s, y, -z * s],
        [x * s, y, z * s],
      ],
      [s, 0, 0]
    )
    quad(
      [
        [-x * s, y * s, z],
        [x * s, y * s, z],
        [x * s, y * s, -z],
        [-x * s, y * s, -z],
      ],
      [0, s, 0]
    )
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  return g
}

/** A box with broken edges. UVs run in the box's own units across each face. */
export function chamferedBox(
  w: number,
  h: number,
  d: number,
  chamfer = Math.min(w, h, d) * 0.12
): THREE.BufferGeometry {
  const key = [w, h, d, chamfer].map((n) => n.toPrecision(5)).join(':')
  const hit = boxCache.get(key)
  if (hit) return hit
  const c = Math.max(0, Math.min(chamfer, Math.min(w, h, d) * 0.49))
  const half = [w / 2, h / 2, d / 2]
  const pos: number[] = []
  const nor: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const quad = (pts: number[][], n: number[], uvs?: number[][]) => {
    const at = pos.length / 3
    pts.forEach((p, i) => {
      pos.push(...p)
      nor.push(...n)
      uv.push(...(uvs ? uvs[i] : [0, 0]))
    })
    for (let i = 2; i < pts.length; i++) idx.push(at, at + i - 1, at + i)
  }
  const wind = (pts: number[][], n: number[]) => {
    const [a, b, e] = pts
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const v = [e[0] - a[0], e[1] - a[1], e[2] - a[2]]
    const dot =
      (u[1] * v[2] - u[2] * v[1]) * n[0] +
      (u[2] * v[0] - u[0] * v[2]) * n[1] +
      (u[0] * v[1] - u[1] * v[0]) * n[2]
    return dot >= 0 ? pts : [...pts].reverse()
  }
  for (let a = 0; a < 3; a++) {
    const b = (a + 1) % 3
    const e = (a + 2) % 3
    for (const s of [1, -1]) {
      const n = [0, 0, 0]
      n[a] = s
      // Which of the other two axes runs across the face and which runs up it, the
      // way three's own box maps them, so an existing texture lands unturned.
      const [uAxis, uSign] = a === 0 ? [2, -s] : a === 1 ? [0, 1] : [0, s]
      const [vAxis, vSign] = a === 1 ? [2, -s] : [1, 1]
      const pts = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([p, q]) => {
        const v = [0, 0, 0]
        v[a] = s * half[a]
        v[b] = p * (half[b] - c)
        v[e] = q * (half[e] - c)
        return v
      })
      const ordered = wind(pts, n)
      quad(
        ordered,
        n,
        ordered.map((v) => [
          (v[uAxis] * uSign) / (2 * half[uAxis]) + 0.5,
          (v[vAxis] * vSign) / (2 * half[vAxis]) + 0.5,
        ])
      )
    }
    if (!c) continue
    // The four edges that run along `a`, then (once) the eight corners.
    for (const sb of [1, -1])
      for (const se of [1, -1]) {
        const n = [0, 0, 0]
        n[b] = sb * Math.SQRT1_2
        n[e] = se * Math.SQRT1_2
        const v = (t: number, onB: boolean) => {
          const o = [0, 0, 0]
          o[a] = t * (half[a] - c)
          o[b] = sb * (half[b] - (onB ? 0 : c))
          o[e] = se * (half[e] - (onB ? c : 0))
          return o
        }
        quad(wind([v(-1, true), v(1, true), v(1, false), v(-1, false)], n), n)
      }
  }
  if (c)
    for (const x of [1, -1])
      for (const y of [1, -1])
        for (const z of [1, -1]) {
          const n = [x, y, z].map((k) => k / Math.sqrt(3))
          quad(
            wind(
              [
                [x * half[0], y * (half[1] - c), z * (half[2] - c)],
                [x * (half[0] - c), y * half[1], z * (half[2] - c)],
                [x * (half[0] - c), y * (half[1] - c), z * half[2]],
              ],
              n
            ),
            n
          )
        }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  boxCache.set(key, g)
  return g
}

/** `<boxGeometry args>` with broken edges, shared between every box of one size. */
export function Box({ args }: { args: [number, number, number] }) {
  return <primitive object={chamferedBox(...args)} attach="geometry" dispose={null} />
}

export class Kit {
  private parts = new Map<Finish, THREE.BufferGeometry[]>()
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()]

  /** Everything laid inside `fn` is moved and turned as one piece. */
  at(pos: V3, rot: V3, fn: () => void) {
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(place(pos, rot)))
    fn()
    this.stack.pop()
    return this
  }

  /** `n` copies of `fn` round the vertical axis. `from` is the first one's angle. */
  around(n: number, fn: (i: number, angle: number) => void, from = 0) {
    for (let i = 0; i < n; i++) {
      const a = from + (i / n) * Math.PI * 2
      this.at([0, 0, 0], [0, a, 0], () => fn(i, a))
    }
    return this
  }

  /** `fn` on both sides of the machine's centreline: `s` is +1 for +Z, -1 for -Z. */
  sides(fn: (s: 1 | -1) => void) {
    fn(1)
    fn(-1)
    return this
  }

  /** Any geometry. It is copied, so a shared one can be passed. */
  add(finish: Finish, geo: THREE.BufferGeometry, m: THREE.Matrix4, o: PartOpts = {}) {
    const g = geo.clone()
    g.applyMatrix4(m)
    g.applyMatrix4(this.stack[this.stack.length - 1])
    for (const name of Object.keys(g.attributes))
      if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name)
    const pos = g.attributes.position
    if (!g.attributes.normal) g.computeVertexNormals()
    if (!g.attributes.uv)
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.count * 2), 2))
    if (!g.index) g.setIndex([...Array(pos.count).keys()])
    g.clearGroups()

    const base = new THREE.Color(o.color ?? DEFAULT_TONE[finish])
    if (finish === 'soil') {
      // Lit by the ground's own BRDF, where a colour is a TINT on the soil's albedo:
      // the same hue, and lighter or darker than plain soil by as much as it was given.
      base.getHSL(HSL)
      const tone = THREE.MathUtils.clamp(HSL.l / SOIL_SWATCH_L, 0.68, 1.4)
      base.multiplyScalar(tone / Math.max(HSL.l, 1e-3))
    }
    const coat = finish === 'glow' || finish === 'soil' ? 0 : o.dust ?? 1
    const col = new Float32Array(pos.count * 3)
    const c = new THREE.Color()
    for (let i = 0; i < pos.count; i++) {
      const t = THREE.MathUtils.clamp(
        (pos.getY(i) - DUST_FULL_M) / (DUST_CLEAR_M - DUST_FULL_M),
        0,
        1
      )
      c.copy(base).lerp(DUST, coat * DUST_MAX * (1 - t) * (1 - t))
      c.toArray(col, i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    const list = this.parts.get(finish)
    if (list) list.push(g)
    else this.parts.set(finish, [g])
    return this
  }

  box(f: Finish, size: V3, pos: V3, o: PartOpts & { chamfer?: number } = {}) {
    return this.add(f, chamferedBox(...size, o.chamfer), place(pos, o.rot), o)
  }

  /** Upright unless turned. */
  cyl(
    f: Finish,
    rTop: number,
    rBottom: number,
    h: number,
    pos: V3,
    o: PartOpts & { seg?: number; open?: boolean; arc?: number } = {}
  ) {
    const g = new THREE.CylinderGeometry(
      rTop,
      rBottom,
      h,
      o.seg ?? 24,
      1,
      o.open ?? false,
      0,
      o.arc ?? Math.PI * 2
    )
    return this.add(f, g, place(pos, o.rot), o)
  }

  /** A round member between two points. */
  tube(f: Finish, a: V3, b: V3, r: number, o: PartOpts & { r2?: number; seg?: number } = {}) {
    const from = new THREE.Vector3(...a)
    const axis = new THREE.Vector3(...b).sub(from)
    const len = axis.length()
    if (len < 1e-6) return this
    const g = new THREE.CylinderGeometry(o.r2 ?? r, r, len, o.seg ?? 12)
    const m = new THREE.Matrix4().compose(
      from.addScaledVector(axis, 0.5),
      new THREE.Quaternion().setFromUnitVectors(UP, axis.clone().divideScalar(len)),
      ONE
    )
    return this.add(f, g, m, o)
  }

  /** A square or flat bar between two points: `w` across, `t` thick. */
  beam(f: Finish, a: V3, b: V3, w: number, t: number, o: PartOpts = {}) {
    const from = new THREE.Vector3(...a)
    const axis = new THREE.Vector3(...b).sub(from)
    const len = axis.length()
    if (len < 1e-6) return this
    const m = new THREE.Matrix4().compose(
      from.addScaledVector(axis, 0.5),
      new THREE.Quaternion().setFromUnitVectors(UP, axis.clone().divideScalar(len)),
      ONE
    )
    return this.add(f, chamferedBox(w, len, t), m, o)
  }

  /** A bent tube, cable or handrail through the points. */
  path(f: Finish, pts: V3[], r: number, o: PartOpts & { seg?: number; tight?: number } = {}) {
    const curve = new THREE.CatmullRomCurve3(
      pts.map((p) => new THREE.Vector3(...p)),
      false,
      'catmullrom',
      o.tight ?? 0.3
    )
    return this.add(
      f,
      new THREE.TubeGeometry(curve, o.seg ?? pts.length * 6, r, 8),
      new THREE.Matrix4(),
      o
    )
  }

  sphere(
    f: Finish,
    r: number,
    pos: V3,
    o: PartOpts & { scale?: V3; seg?: number; top?: number } = {}
  ) {
    const seg = o.seg ?? 28
    const g = new THREE.SphereGeometry(
      r,
      seg,
      Math.ceil(seg * 0.6),
      0,
      Math.PI * 2,
      0,
      o.top ?? Math.PI
    )
    if (o.scale) g.scale(...o.scale)
    return this.add(f, g, place(pos, o.rot), o)
  }

  /** A turned part: `[radius, height]` from the bottom up. */
  lathe(f: Finish, profile: [number, number][], pos: V3, o: PartOpts & { seg?: number } = {}) {
    const g = new THREE.LatheGeometry(
      profile.map(([r, y]) => new THREE.Vector2(r, y)),
      o.seg ?? 40
    )
    return this.add(f, g, place(pos, o.rot), o)
  }

  torus(
    f: Finish,
    r: number,
    tube: number,
    pos: V3,
    o: PartOpts & { seg?: number; arc?: number } = {}
  ) {
    const g = new THREE.TorusGeometry(r, tube, 8, o.seg ?? 40, o.arc ?? Math.PI * 2)
    return this.add(f, g, place(pos, o.rot), o)
  }

  /**
   * A flat outline with thickness and broken edges: `outline` is [x, y] metres, the
   * plate is `t` thick, centred on z = 0. `holes` cuts lightening holes and windows.
   */
  plate(
    f: Finish,
    outline: [number, number][],
    t: number,
    pos: V3,
    o: PartOpts & { holes?: [number, number][][]; bevel?: number } = {}
  ) {
    const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)))
    for (const h of o.holes ?? [])
      shape.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))))
    const b = o.bevel ?? Math.min(t * 0.25, 0.012)
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(t - 2 * b, 1e-4),
      bevelEnabled: b > 0,
      bevelThickness: b,
      bevelSize: b,
      bevelOffset: -b,
      bevelSegments: 1,
    })
    g.translate(0, 0, -Math.max(t - 2 * b, 1e-4) / 2)
    return this.add(f, g, place(pos, o.rot), o)
  }

  /**
   * A solar panel: cells facing local +Z in a frame, substrate behind. Turn it with
   * `rot`; the default stands upright facing +Z.
   */
  panel(
    [w, h]: [number, number],
    pos: V3,
    o: PartOpts & {
      t?: number
      frame?: string
      back?: string
      both?: boolean
      margin?: number
    } = {}
  ) {
    const t = o.t ?? Math.max(0.012, Math.min(w, h) * 0.02)
    const margin = o.margin ?? Math.min(w, h) * 0.035
    return this.at(pos, o.rot ?? [0, 0, 0], () => {
      this.add('paint', panelFrame(w, h, t, margin, !!o.both), new THREE.Matrix4(), {
        color: o.frame ?? TONE.offWhite,
        dust: o.dust,
      })
      const face = (z: number, turn: number) => {
        const g = new THREE.PlaneGeometry(w - 2 * margin, h - 2 * margin)
        const uv = g.attributes.uv
        for (let i = 0; i < uv.count; i++)
          uv.setXY(i, uv.getX(i) * (w - 2 * margin), uv.getY(i) * (h - 2 * margin))
        this.add('cells', g, place([0, 0, z], [0, turn, 0]), { color: o.color, dust: o.dust })
      }
      face(t / 2 - 0.001, 0)
      if (o.both) face(-t / 2 + 0.001, Math.PI)
      else if (o.back)
        this.box('paint', [w - margin, h - margin, 0.004], [0, 0, -t / 2 - 0.002], {
          color: o.back,
          dust: o.dust,
        })
    })
  }

  /**
   * One flat four-sided face looking along local +Z at depth `z`, corners given
   * clockwise from the top left. Its UVs are metres, so `cells` lays out true to size.
   */
  trapezoid(
    f: Finish,
    tl: [number, number],
    tr: [number, number],
    br: [number, number],
    bl: [number, number],
    z: number,
    o: PartOpts = {}
  ) {
    const g = new THREE.BufferGeometry()
    const pts = [tl, tr, br, bl]
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        pts.flatMap(([x, y]) => [x, y, z]),
        3
      )
    )
    g.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(
        pts.flatMap(() => [0, 0, 1]),
        3
      )
    )
    g.setAttribute('uv', new THREE.Float32BufferAttribute(pts.flat(), 2))
    g.setIndex([0, 3, 2, 0, 2, 1])
    return this.add(f, g, new THREE.Matrix4(), o)
  }

  /** A dish opening along local +Y, its rim at height `depth`. */
  dish(
    f: Finish,
    r: number,
    depth: number,
    pos: V3,
    o: PartOpts & { feed?: boolean; back?: string } = {}
  ) {
    return this.at(pos, o.rot ?? [0, 0, 0], () => {
      const curve = (scale: number, lift: number): [number, number][] =>
        Array.from({ length: 9 }, (_, i) => {
          const k = i / 8
          return [Math.max(1e-4, k * r * scale), k * k * depth + lift]
        })
      // LatheGeometry's faces point outward for a rising profile, so the bowl's inside
      // is the same profile walked back down.
      this.lathe(f, curve(1, 0), [0, 0, 0], { color: o.back ?? o.color, dust: o.dust })
      this.lathe(f, curve(0.995, r * 0.012).reverse(), [0, 0, 0], { color: o.color, dust: o.dust })
      this.torus(f, r, r * 0.014, [0, depth, 0], {
        rot: [Math.PI / 2, 0, 0],
        color: o.color,
        dust: o.dust,
      })
      if (o.feed !== false) {
        const tip = depth + r * 0.55
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2
          this.tube(
            'metal',
            [Math.cos(a) * r * 0.72, depth * 0.52, Math.sin(a) * r * 0.72],
            [0, tip, 0],
            r * 0.013,
            { color: TONE.darkGrey, seg: 6 }
          )
        }
        this.cyl('metal', r * 0.055, r * 0.1, r * 0.12, [0, tip, 0], {
          color: TONE.offWhite,
          seg: 14,
        })
      }
    })
  }

  /**
   * A wheel standing on the ground at (x, z), axle along Z, outer face toward the
   * nearer side. `rim` is a drum with grousers; `mesh` is a woven or sprung tyre;
   * `slats` is an open wheel of paddles.
   */
  wheel(
    x: number,
    z: number,
    r: number,
    w: number,
    o: {
      style?: 'rim' | 'mesh' | 'slats'
      spokes?: number
      /** How far each spoke leans round the hub between axle and rim, radians. */
      sweep?: number
      spokeW?: number
      grousers?: number
      grouserH?: number
      color?: string
      tread?: string
      spoke?: string
      hub?: number
      finish?: Finish
      y?: number
    } = {}
  ) {
    const face = z >= 0 ? 1 : -1
    const style = o.style ?? 'rim'
    const finish = o.finish ?? 'metal'
    const color = o.color ?? TONE.aluminium
    const gh = o.grouserH ?? r * 0.05
    const n = o.grousers ?? 24
    // Grousers reach the stated radius; the drum stops short of it by their height.
    const rr = r - gh
    const t = Math.max(0.0015, r * 0.02)
    return this.at([x, (o.y ?? 0) + r, z], [Math.PI / 2, 0, 0], () => {
      if (style === 'rim' || style === 'mesh') {
        const f: Finish = style === 'mesh' ? 'mesh' : finish
        const bulge = style === 'mesh' ? r * 0.05 : 0
        const half = w / 2
        this.lathe(
          f,
          [
            [rr - r * 0.09, -half],
            [rr - bulge, -half],
            [rr, -half * 0.5],
            [rr, half * 0.5],
            [rr - bulge, half],
            [rr - r * 0.09, half],
          ],
          [0, 0, 0],
          { color: o.tread ?? color, seg: 48 }
        )
        // The inside of the drum, seen through the spokes.
        this.lathe(
          f,
          [
            [rr - t, half],
            [rr - t, -half],
          ],
          [0, 0, 0],
          { color: o.tread ?? color, seg: 48 }
        )
      } else {
        for (const s of [1, -1])
          this.torus(finish, rr - t, t * 1.4, [0, (s * w) / 2, 0], {
            rot: [Math.PI / 2, 0, 0],
            color,
            seg: 48,
          })
      }
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2
        const depth = style === 'slats' ? r * 0.09 : gh + t
        this.box(
          style === 'mesh' ? 'mesh' : finish,
          [depth, w * (style === 'mesh' ? 0.96 : 1.02), Math.max(0.0015, r * 0.022)],
          [Math.cos(a) * (r - depth / 2), 0, Math.sin(a) * (r - depth / 2)],
          { rot: [0, -a, 0], color: o.tread ?? color }
        )
      }
      const spokes = o.spokes ?? 10
      const hub = o.hub ?? r * 0.17
      const sw = o.spokeW ?? r * 0.055
      const y = face * w * 0.28
      for (let i = 0; i < spokes; i++) {
        const a = (i / spokes) * Math.PI * 2
        const lean = o.sweep ?? 0
        const pts: V3[] = []
        for (let k = 0; k <= 4; k++) {
          const q = k / 4
          const rad = hub * 0.8 + (rr - t - hub * 0.8) * q
          const ang = a + lean * q * q
          pts.push([Math.cos(ang) * rad, y, Math.sin(ang) * rad])
        }
        if (lean) {
          for (let k = 0; k < 4; k++)
            this.beam(finish, pts[k], pts[k + 1], sw * 0.4, sw, { color: o.spoke ?? color })
        } else this.beam(finish, pts[0], pts[4], sw * 0.4, sw, { color: o.spoke ?? color })
      }
      this.cyl(finish, hub, hub, w * 0.5, [0, face * w * 0.1, 0], {
        color: o.spoke ?? color,
        seg: 20,
      })
      this.cyl('metal', hub * 0.62, hub * 0.72, w * 0.12, [0, face * w * 0.4, 0], {
        color: TONE.darkGrey,
        seg: 18,
      })
    })
  }

  build(): Map<Finish, THREE.BufferGeometry> {
    const out = new Map<Finish, THREE.BufferGeometry>()
    for (const [finish, list] of this.parts) {
      const g = mergeGeometries(list, false)
      list.forEach((p) => p.dispose())
      if (g) out.set(finish, g)
    }
    this.parts.clear()
    return out
  }
}

const built = new Map<string, Map<Finish, THREE.BufferGeometry>>()

/**
 * A machine. `name` keys its geometry, which is built once and shared by every copy on
 * the page; materials belong to each copy, because the anchor weathers and dims them.
 */
export function Machine({ name, build }: { name: string; build: (k: Kit) => void }) {
  const parts = useMemo(() => {
    const hit = built.get(name)
    if (hit && process.env.NODE_ENV === 'production') return hit
    const kit = new Kit()
    build(kit)
    const done = kit.build()
    built.set(name, done)
    return done
  }, [name, build])
  // Made here rather than as JSX elements: the anchor's material pass keeps its own notes
  // in userData, and a userData prop would be replaced by a fresh one on every render.
  const materials = useMemo(
    () => new Map([...parts.keys()].map((finish) => [finish, kitMaterial(finish)])),
    [parts]
  )
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials])
  return (
    <group>
      {[...parts].map(([finish, geometry]) => (
        <mesh
          key={finish}
          name={`${name}:${finish}`}
          geometry={geometry}
          material={materials.get(finish)}
        />
      ))}
    </group>
  )
}

function kitMaterial(finish: Finish): THREE.MeshStandardMaterial {
  const f = FINISH[finish]
  const m = new THREE.MeshStandardMaterial({
    name: finish === 'soil' ? REGOLITH_MATERIAL_NAME : finish,
    vertexColors: true,
    metalness: f.metalness,
    roughness: f.roughness,
    side: f.side ?? THREE.FrontSide,
  })
  if (finish === 'cells') m.defines = { ...m.defines, CELL_W: '0.08', CELL_H: '0.04' }
  if (finish === 'glow') {
    m.emissive.set(TONE.lamp)
    m.emissiveIntensity = 1.6
    m.toneMapped = false
  }
  m.userData.kit = true
  m.userData.finish = finish
  return m
}
