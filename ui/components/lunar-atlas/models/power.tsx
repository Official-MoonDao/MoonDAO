// Power, heat and communications hardware. Real metres, +X is the side to look at.
import * as THREE from 'three'
import { Kit, TONE, type Finish, type V3 } from '../hardwareKit'

const HALF = Math.PI / 2
const GREEN_GREY = '#7d8482'
const GRAPHITE = '#17181a'
const HARNESS = '#123a78'
const ARRAY_BLUE = '#0f1b45'

type Build = (k: Kit) => void

/** Tip a part's upright axis over to point along +X, or along +Z. */
const TO_X: V3 = [0, 0, -HALF]
const TO_Z: V3 = [HALF, 0, 0]

/**
 * The kit lays dust up to eye height, which would bury a unit the size of a shoebox.
 * These sit on a deck or a bench, so they carry one light, even film instead.
 */
const benchClean =
  (build: Build, film = 0.18): Build =>
  (k) => {
    const add = k.add
    k.add = (f, g, m, o = {}) => add.call(k, f, g, m, { ...o, dust: o.dust ?? film })
    build(k)
    k.add = add
  }

/** Repeatable scatter in [-1, 1], so a machine is the same machine on every visit. */
const jitter = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return (s - Math.floor(s)) * 2 - 1
}

const shade = (hex: string, by: number) =>
  `#${new THREE.Color(hex).multiplyScalar(1 + by).getHexString()}`

const ring = (n: number, r: number, turn = 0): [number, number][] =>
  Array.from({ length: n }, (_, i) => {
    const a = turn + (i / n) * Math.PI * 2
    return [Math.cos(a) * r, Math.sin(a) * r]
  })

/** A flat-sided drum standing on `y`: a hexagonal bus, an octagonal deck. */
function prism(
  k: Kit,
  f: Finish,
  outline: [number, number][],
  y0: number,
  y1: number,
  o: { color?: string; bevel?: number; holes?: [number, number][][]; dust?: number } = {}
) {
  k.plate(f, outline, y1 - y0, [0, (y0 + y1) / 2, 0], { ...o, rot: [-HALF, 0, 0] })
}

/** Bent tubing: straight runs joined by bends of radius `bend`, the way a line is laid. */
function pipe(
  k: Kit,
  f: Finish,
  pts: V3[],
  r: number,
  bend: number,
  o: { color?: string; seg?: number } = {}
) {
  const p = pts.map((v) => new THREE.Vector3(...v))
  const seg = o.seg ?? 10
  let from = p[0]
  for (let i = 1; i < p.length; i++) {
    const last = i === p.length - 1
    const reach = last
      ? 0
      : Math.min(bend, p[i].distanceTo(p[i - 1]) * 0.49, p[i].distanceTo(p[i + 1]) * 0.49)
    const to = p[i].clone().lerp(p[i - 1], reach / p[i].distanceTo(p[i - 1]))
    k.tube(f, from.toArray(), to.toArray(), r, { color: o.color, seg })
    if (last) break
    const out = p[i].clone().lerp(p[i + 1], reach / p[i].distanceTo(p[i + 1]))
    const g = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(to, p[i], out), 7, r, seg)
    k.add(f, g, new THREE.Matrix4(), { color: o.color })
    from = out
  }
}

/** A circle of hex-headed bolts facing up. */
function bolts(k: Kit, n: number, r: number, y: number, s: number, color: string = TONE.steel) {
  k.around(n, () => k.cyl('metal', s, s, s * 1.1, [r, y + s * 0.5, 0], { seg: 6, color }))
}

/** A circular connector standing on a face that looks along local +Y. */
function plug(k: Kit, pos: V3, rot: V3, r: number, color: string = GREEN_GREY) {
  k.at(pos, rot, () => {
    k.box('metal', [r * 2.7, r * 0.3, r * 2.7], [0, r * 0.15, 0], { color })
    k.cyl('metal', r, r, r * 1.3, [0, r * 0.9, 0], { seg: 16, color })
    k.torus('metal', r, r * 0.12, [0, r * 1.1, 0], { rot: [HALF, 0, 0], seg: 18, color })
    k.cyl('rubber', r * 0.6, r * 0.8, r * 1.1, [0, r * 2, 0], { seg: 12, color: TONE.black })
  })
}

/** Finned lid: `n` upright ribs across a base plate, looking along local +Y. */
function finPlate(
  k: Kit,
  [w, d]: [number, number],
  fin: number,
  n: number,
  pos: V3,
  rot: V3 = [0, 0, 0],
  color: string = TONE.white
) {
  k.at(pos, rot, () => {
    const t = Math.min(w, d) * 0.022
    k.box('paint', [w, t * 1.4, d], [0, t * 0.7, 0], { color })
    for (let i = 0; i < n; i++)
      k.box('paint', [w * 0.94, fin, t], [0, t * 1.4 + fin / 2, (i / (n - 1) - 0.5) * d * 0.92], {
        color: shade(color, jitter(i) * 0.04),
      })
  })
}

/** Aluminium T-slot extrusion between two points along one axis. */
function extrusion(k: Kit, a: V3, b: V3, w: number) {
  k.beam('metal', a, b, w, w, { color: TONE.silver })
  const along = [0, 1, 2].find((i) => Math.abs(a[i] - b[i]) > 1e-4) ?? 0
  for (const axis of [0, 1, 2].filter((i) => i !== along))
    for (const s of [1, -1]) {
      const off = (p: V3): V3 => {
        const q: V3 = [...p]
        q[axis] += s * w * 0.49
        return q
      }
      k.beam('metal', off(a), off(b), w * 0.22, w * 0.06, { color: TONE.darkGrey })
    }
}

// Zeno Power Harmonia. An americium-241 heat source driving Stirling convertors, sized
// to fit an Intuitive Machines lander; ground demonstration due early 2027 (Zeno, ANS).
// SIZE AND SHAPE ARE NOT PUBLISHED, and no picture of it was found. This is the plain
// layout such a generator takes: the insulated heat source in a finned housing, two
// free-piston convertors facing each other across it so their vibration cancels, and a
// controller underneath, on a bolt-down frame. Drawn 1.1 m long.
function harmonia(k: Kit) {
  const y = 0.37
  // Deck frame on four isolators.
  prism(
    k,
    'metal',
    [
      [-0.21, -0.44],
      [-0.17, -0.48],
      [0.17, -0.48],
      [0.21, -0.44],
      [0.21, 0.44],
      [0.17, 0.48],
      [-0.17, 0.48],
      [-0.21, 0.44],
    ],
    0.045,
    0.063,
    {
      color: TONE.steel,
      holes: [
        [
          [-0.13, -0.09],
          [0.13, -0.09],
          [0.13, 0.09],
          [-0.13, 0.09],
        ],
      ],
    }
  )
  for (const x of [-0.165, 0.165])
    for (const z of [-0.41, 0, 0.41]) {
      k.cyl('metal', 0.034, 0.04, 0.012, [x, 0.006, z], { seg: 18, color: TONE.darkGrey })
      k.cyl('rubber', 0.026, 0.026, 0.034, [x, 0.028, z], { seg: 16 })
      k.cyl('metal', 0.011, 0.011, 0.012, [x, 0.069, z], { seg: 6, color: TONE.steel })
    }
  // Two bulkheads that carry the housing by its end flanges.
  const bulkhead: [number, number][] = [
    [-0.18, 0.06],
    [0.18, 0.06],
    [0.18, 0.1],
  ]
  for (let i = 0; i <= 20; i++) {
    const a = -0.35 + (i / 20) * (Math.PI + 0.7)
    bulkhead.push([Math.cos(a) * 0.215, y + Math.sin(a) * 0.215])
  }
  bulkhead.push([-0.18, 0.1])
  k.sides((s) => {
    k.plate('metal', bulkhead, 0.014, [0, 0, s * 0.172], {
      color: TONE.aluminium,
      holes: [
        ring(28, 0.15).map(([a, b]) => [a, b + y]),
        [
          [-0.11, 0.1],
          [-0.02, 0.1],
          [-0.02, 0.17],
          [-0.11, 0.2],
        ],
        [
          [0.02, 0.1],
          [0.11, 0.1],
          [0.11, 0.2],
          [0.02, 0.17],
        ],
      ],
    })
    // Feet of the bulkhead, and the lifting eye on its crown.
    for (const x of [-0.12, 0.12])
      k.box('metal', [0.07, 0.012, 0.05], [x, 0.069, s * 0.195], { color: TONE.steel })
    k.torus('metal', 0.02, 0.005, [0, y + 0.228, s * 0.172], { rot: [0, HALF, 0], seg: 20 })
  })

  k.at([0, y, 0], TO_Z, () => {
    // Heat source housing: thin fins run its length.
    k.lathe(
      'metal',
      [
        [0.13, -0.165],
        [0.142, -0.15],
        [0.142, 0.15],
        [0.13, 0.165],
      ],
      [0, 0, 0],
      { color: GREEN_GREY, seg: 48 }
    )
    k.around(28, (i) =>
      k.box('metal', [0.062, 0.31, 0.005], [0.17, 0, 0], {
        color: shade(TONE.aluminium, jitter(i) * 0.05),
      })
    )
    for (const s of [1, -1] as const) {
      const at = (v: number) => s * v
      k.at([0, 0, 0], [s > 0 ? 0 : Math.PI, 0, 0], () => {
        bolts(k, 20, 0.19, 0.179, 0.0065)
        // Blanket collar over the hot end, tied down at both edges.
        k.lathe(
          'foil',
          [
            [0.15, 0.178],
            [0.156, 0.2],
            [0.146, 0.228],
            [0.118, 0.25],
            [0.082, 0.262],
            [0.06, 0.264],
          ],
          [0, 0, 0],
          { color: TONE.gold, seg: 40 }
        )
        k.torus('metal', 0.152, 0.003, [0, 0.186, 0], { rot: [HALF, 0, 0], color: TONE.steel })
        k.torus('metal', 0.084, 0.003, [0, 0.258, 0], { rot: [HALF, 0, 0], color: TONE.steel })
        k.cyl('metal', 0.052, 0.052, 0.04, [0, 0.278, 0], { color: TONE.titanium })
        // Cold-side flange and the stack of radiator discs clamped to it.
        k.cyl('metal', 0.108, 0.108, 0.014, [0, 0.297, 0], { color: TONE.copper, seg: 40 })
        bolts(k, 12, 0.098, 0.304, 0.005)
        for (let i = 0; i < 5; i++)
          k.cyl('paint', 0.132, 0.132, 0.0035, [0, 0.32 + i * 0.015, 0], {
            seg: 44,
            color: shade(TONE.white, jitter(i + 4) * 0.05),
          })
        // The convertor's pressure vessel, domed, with its girth weld.
        k.lathe(
          'metal',
          [
            [0.062, 0.3],
            [0.062, 0.396],
            [0.069, 0.4],
            [0.069, 0.505],
            [0.065, 0.521],
            [0.052, 0.533],
            [0.03, 0.541],
            [0.001, 0.543],
          ],
          [0, 0, 0],
          { color: TONE.steel, seg: 44 }
        )
        k.torus('metal', 0.0693, 0.0025, [0, 0.452, 0], { rot: [HALF, 0, 0], color: '#6f6a63' })
        k.cyl('metal', 0.018, 0.02, 0.012, [0, 0.544, 0], { seg: 16, color: TONE.darkGrey })
      })
      // Power leads from the alternator, down to the controller.
      k.at([0, at(0.47), 0], [0, 0, 0], () => plug(k, [0.064, 0, 0], TO_X, 0.012, TONE.darkGrey))
    }
  })
  // Controller under one convertor, heater and sensor box under the other.
  k.box('paint', [0.25, 0.125, 0.24], [0.02, 0.126, 0.33], { color: TONE.offWhite })
  finPlate(k, [0.11, 0.22], 0.022, 9, [0.146, 0.128, 0.33], TO_X, TONE.offWhite)
  k.box('metal', [0.26, 0.008, 0.25], [0.02, 0.19, 0.33], { color: GREEN_GREY })
  k.box('paint', [0.2, 0.085, 0.19], [0.0, 0.106, -0.34], { color: TONE.grey })
  k.box('metal', [0.21, 0.006, 0.2], [0.0, 0.15, -0.34], { color: GREEN_GREY })
  for (const z of [-0.4, -0.34, -0.28]) plug(k, [0.1, 0.105, z], TO_X, 0.011)
  for (const z of [0.25, 0.41]) plug(k, [-0.105, 0.13, z], [0, 0, HALF], 0.012)
  k.path(
    'rubber',
    [
      [0.1, y, 0.47],
      [0.16, y - 0.04, 0.475],
      [0.17, 0.26, 0.47],
      [0.12, 0.225, 0.44],
      [0.08, 0.215, 0.4],
    ],
    0.007
  )
  k.cyl('metal', 0.012, 0.014, 0.02, [0.078, 0.2, 0.398], { seg: 14, color: TONE.darkGrey })
  k.path(
    'rubber',
    [
      [0.1, y, -0.47],
      [0.165, y - 0.05, -0.47],
      [0.17, 0.2, -0.45],
      [0.135, 0.11, -0.4],
    ],
    0.007
  )
  k.path(
    'rubber',
    [
      [0.13, 0.105, -0.28],
      [0.185, 0.09, -0.2],
      [0.19, 0.082, 0],
      [0.185, 0.085, 0.16],
      [0.14, 0.1, 0.22],
    ],
    0.006,
    { color: HARNESS }
  )
}

// Astrobotic NITE, first made by Masten. Oxidising a metal gives heat, and hydrogen for
// a fuel cell: 1,900 Wh/kg (Astrobotic fact sheet). A photograph of an early unit beside
// a soda can exists, but it could not be opened here, and NO SIZE OR LAYOUT IS PUBLISHED
// for the system. Built from its named parts: an insulated reactor, an oxidiser tank
// with a pump and valves, a fuel cell and a controller. The plate is drawn 1.0 m long.
function nite(k: Kit) {
  const deck = 0.075
  // Honeycomb payload plate, edge closed, with its row of inserts.
  k.box('paint', [0.66, 0.028, 1.0], [0, deck - 0.014, 0], { color: TONE.offWhite, chamfer: 0.004 })
  k.box('metal', [0.662, 0.014, 1.002], [0, deck - 0.014, 0], { color: TONE.steel, chamfer: 0.002 })
  for (const x of [-0.3, 0.3])
    for (let i = 0; i < 9; i++)
      k.cyl('metal', 0.009, 0.009, 0.005, [x, deck + 0.002, -0.46 + i * 0.115], { seg: 6 })
  for (const x of [-0.27, 0.27])
    for (const z of [-0.43, 0.43]) {
      k.cyl('metal', 0.022, 0.022, 0.05, [x, 0.03, z], { seg: 18, color: TONE.darkGrey })
      k.cyl('metal', 0.038, 0.042, 0.012, [x, 0.006, z], { seg: 20, color: TONE.steel })
    }

  // Reactor canister: blanket over the vessel, straps round it, bolted head on top.
  const rz = -0.25
  k.at([-0.04, deck, rz], [0, 0, 0], () => {
    k.cyl('metal', 0.19, 0.2, 0.018, [0, 0.009, 0], { seg: 40, color: TONE.steel })
    bolts(k, 12, 0.182, 0.018, 0.006)
    k.lathe(
      'foil',
      [
        [0.15, 0.02],
        [0.176, 0.05],
        [0.18, 0.14],
        [0.174, 0.25],
        [0.179, 0.36],
        [0.172, 0.43],
        [0.14, 0.455],
        [0.1, 0.46],
      ],
      [0, 0, 0],
      { color: TONE.silver, seg: 40 }
    )
    for (const h of [0.1, 0.25, 0.4])
      k.torus('metal', 0.177, 0.0045, [0, h, 0], { rot: [HALF, 0, 0], color: TONE.darkGrey })
    k.box('foil', [0.006, 0.37, 0.026], [0.176, 0.24, 0], { color: TONE.offWhite })
    k.cyl('metal', 0.115, 0.115, 0.02, [0, 0.468, 0], { seg: 36, color: TONE.titanium })
    k.cyl('metal', 0.115, 0.115, 0.018, [0, 0.489, 0], { seg: 36, color: TONE.steel })
    bolts(k, 14, 0.1, 0.498, 0.0065)
    k.lathe(
      'metal',
      [
        [0.07, 0.497],
        [0.062, 0.512],
        [0.03, 0.523],
        [0.001, 0.525],
      ],
      [0, 0, 0],
      { color: TONE.titanium }
    )
    k.cyl('metal', 0.014, 0.016, 0.05, [0, 0.545, 0], { seg: 14, color: TONE.steel })
    for (const a of [0.6, 2.4, 4.3])
      k.cyl('metal', 0.007, 0.007, 0.04, [Math.cos(a) * 0.045, 0.53, Math.sin(a) * 0.045], {
        seg: 10,
        color: TONE.copper,
      })
    // Heat is carried away by flat copper heat pipes under the foot ring.
    for (const x of [-0.12, -0.06, 0, 0.06, 0.12])
      k.box('metal', [0.022, 0.009, 0.3], [x, 0.005, 0.26], { color: TONE.copper })
  })

  // Oxidiser tank in a ring frame on six struts.
  const tz = 0.27
  const ty = deck + 0.275
  k.at([-0.06, 0, tz], [0, 0, 0], () => {
    k.sphere('metal', 0.168, [0, ty, 0], { color: TONE.titanium, seg: 40 })
    k.lathe(
      'metal',
      [
        [0.166, -0.012],
        [0.19, -0.012],
        [0.19, 0.012],
        [0.166, 0.012],
      ],
      [0, ty, 0],
      { color: TONE.aluminium }
    )
    bolts(k, 18, 0.18, ty + 0.012, 0.005)
    k.torus('metal', 0.1, 0.0025, [0, ty + 0.136, 0], { rot: [HALF, 0, 0], color: '#6f6a63' })
    for (let i = 0; i < 6; i++) {
      const a = (Math.floor(i / 2) / 3) * Math.PI * 2 + 0.5
      const f = a + (i % 2 ? 0.55 : -0.55)
      const foot: V3 = [Math.cos(f) * 0.2, deck + 0.012, Math.sin(f) * 0.2]
      k.tube('metal', foot, [Math.cos(a) * 0.186, ty - 0.012, Math.sin(a) * 0.186], 0.0085, {
        seg: 10,
        color: TONE.darkGrey,
      })
      k.box('metal', [0.04, 0.012, 0.04], [foot[0], deck + 0.006, foot[2]], { color: TONE.steel })
    }
    // Fill valve above, outlet below.
    k.cyl('metal', 0.024, 0.03, 0.02, [0, ty + 0.172, 0], { seg: 18, color: TONE.steel })
    k.cyl('metal', 0.012, 0.012, 0.05, [0, ty + 0.2, 0], { seg: 12, color: TONE.steel })
    k.cyl('metal', 0.02, 0.024, 0.05, [0, ty - 0.185, 0], { seg: 16, color: TONE.steel })
  })

  // Feed system between the two: pump, two solenoid valves, relief valve.
  k.box('metal', [0.13, 0.05, 0.05], [0.13, deck + 0.075, 0.03], { color: TONE.aluminium })
  k.box('metal', [0.02, 0.055, 0.04], [0.13, deck + 0.026, 0.03], { color: TONE.steel })
  for (const x of [0.095, 0.165]) {
    k.cyl('metal', 0.017, 0.017, 0.05, [x, deck + 0.125, 0.03], { seg: 18, color: TONE.black })
    k.cyl('metal', 0.02, 0.02, 0.008, [x, deck + 0.104, 0.03], { seg: 18, color: TONE.steel })
  }
  k.cyl('metal', 0.032, 0.032, 0.09, [0.05, deck + 0.075, 0.03], {
    rot: TO_X,
    seg: 24,
    color: TONE.steel,
  })
  k.box('metal', [0.05, 0.045, 0.05], [0.05, deck + 0.022, 0.03], { color: TONE.steel })
  const line = (pts: V3[], r = 0.006, color: string = TONE.steel) =>
    pipe(k, 'metal', pts, r, 0.035, { color })
  // Oxidiser: tank outlet to the pump, through the valves, up to the reactor head.
  line([
    [-0.06, ty - 0.2, tz],
    [-0.06, deck + 0.035, tz],
    [-0.06, deck + 0.035, 0.09],
    [0.0, deck + 0.075, 0.03],
    [0.03, deck + 0.075, 0.03],
  ])
  line([
    [0.19, deck + 0.075, 0.03],
    [0.235, deck + 0.075, 0.03],
    [0.235, deck + 0.075, rz + 0.13],
    [0.19, deck + 0.14, rz + 0.07],
    [0.165, deck + 0.61, rz + 0.04],
    [-0.04, deck + 0.61, rz],
    [-0.04, deck + 0.55, rz],
  ])
  for (const h of [0.2, 0.4])
    k.box('metal', [0.03, 0.012, 0.03], [0.165, deck + h, rz + 0.05], { color: TONE.darkGrey })
  // Pressurant, tank crown back down to the valve block.
  line(
    [
      [-0.06, ty + 0.2, tz],
      [-0.06, ty + 0.255, tz],
      [0.13, ty + 0.255, tz - 0.05],
      [0.13, ty - 0.02, 0.05],
      [0.13, deck + 0.15, 0.03],
    ],
    0.0045
  )

  // Fuel cell, with cooling fins, fed by the reactor's hydrogen.
  k.box('paint', [0.17, 0.15, 0.24], [0.215, deck + 0.085, 0.335], { color: TONE.grey })
  for (let i = 0; i < 8; i++)
    k.box('metal', [0.178, 0.156, 0.007], [0.215, deck + 0.085, 0.24 + i * 0.027], {
      color: TONE.aluminium,
    })
  k.box('metal', [0.19, 0.012, 0.25], [0.215, deck + 0.008, 0.335], { color: TONE.steel })
  k.box('metal', [0.186, 0.014, 0.25], [0.215, deck + 0.167, 0.335], { color: TONE.darkGrey })
  // Hydrogen and steam from the reactor head, lagged, over to the cell.
  line(
    [
      [-0.055, deck + 0.52, rz + 0.045],
      [-0.055, deck + 0.565, rz + 0.045],
      [0.06, deck + 0.565, rz + 0.22],
      [0.215, deck + 0.33, 0.13],
      [0.215, deck + 0.33, 0.3],
      [0.215, deck + 0.17, 0.3],
    ],
    0.0085,
    TONE.copper
  )
  k.cyl('metal', 0.02, 0.022, 0.014, [0.215, deck + 0.18, 0.3], { seg: 16, color: TONE.steel })
  // Controller and its harness.
  k.box('paint', [0.16, 0.1, 0.2], [0.215, deck + 0.06, -0.3], { color: TONE.offWhite })
  k.box('metal', [0.17, 0.008, 0.21], [0.215, deck + 0.112, -0.3], { color: GREEN_GREY })
  for (const z of [-0.36, -0.3, -0.24]) plug(k, [0.295, deck + 0.06, z], TO_X, 0.011)
  k.path(
    'rubber',
    [
      [0.32, deck + 0.06, -0.24],
      [0.315, deck + 0.035, -0.12],
      [0.29, deck + 0.012, 0.05],
      [0.3, deck + 0.03, 0.18],
      [0.29, deck + 0.05, 0.225],
    ],
    0.007
  )
  k.path(
    'rubber',
    [
      [0.17, deck + 0.115, -0.22],
      [0.15, deck + 0.14, -0.12],
      [0.165, deck + 0.17, -0.02],
      [0.165, deck + 0.15, 0.03],
    ],
    0.005,
    { color: HARNESS }
  )
}

// Venturi Space's FLIP flight battery: 6.2 kWh at 126 Wh/kg and 149 Wh/L (Venturi's slides
// for NASA's 2026 battery workshop), so 49 kg and 42 litres. Its length is not published;
// the photographs show a plain bare-aluminium box about 3.2 times as long as it is wide,
// which makes 42 litres at 0.75 x 0.235 x 0.24 m. Sheets lock together with tabs along
// every edge, screws run in two rows down the lid, and a blue harness goes in through a
// hole near one end. It hangs in the low frame of T-slot rails the slides show it in.
function venturiPack(k: Kit) {
  const L = 0.74
  const W = 0.235
  const H = 0.235
  const y0 = 0.05
  const mid = y0 + H / 2
  k.box('metal', [W, H, L], [0, mid, 0], { color: TONE.aluminium, chamfer: 0.004 })
  // Lid sheet and side sheets, proud of the box by their own thickness.
  k.box('metal', [W * 0.93, 0.004, L * 0.985], [0, y0 + H + 0.001, 0], {
    color: TONE.silver,
    chamfer: 0.0015,
  })
  k.sides((s) => {
    // Tabs: the sheets of the case are keyed into each other.
    for (let i = 0; i < 7; i++) {
      const z = (i / 6 - 0.5) * L * 0.86
      k.box('metal', [0.012, 0.006, 0.046], [s * (W / 2 - 0.005), y0 + H + 0.001, z], {
        color: TONE.steel,
        chamfer: 0.001,
      })
      for (const y of [y0 + 0.006, y0 + H - 0.006])
        k.box('metal', [0.006, 0.01, 0.04], [s * (W / 2 + 0.0005), y, z + 0.05 * (i < 6 ? 1 : 0)], {
          color: '#9aa0a6',
          chamfer: 0.001,
        })
    }
    // Side sheets come in two lengths, with a row of screws top and bottom.
    for (const [z, len] of [
      [-0.185, 0.352],
      [0.17, 0.35],
    ])
      k.box('metal', [0.003, H - 0.03, len], [s * (W / 2 + 0.001), mid, z], {
        color: z < 0 ? TONE.silver : '#bfc3c8',
        chamfer: 0.001,
      })
    for (let i = 0; i < 9; i++)
      for (const y of [y0 + 0.032, mid, y0 + H - 0.032])
        k.cyl('metal', 0.0042, 0.0042, 0.004, [s * (W / 2 + 0.0035), y, (i / 8 - 0.5) * L * 0.92], {
          rot: TO_X,
          seg: 8,
          color: TONE.darkGrey,
        })
    // Two rows of screws on the lid.
    for (let i = 0; i < 7; i++)
      k.cyl(
        'metal',
        0.0045,
        0.0045,
        0.004,
        [s * 0.066, y0 + H + 0.0045, (i / 6 - 0.5) * L * 0.88],
        {
          seg: 8,
          color: TONE.steel,
        }
      )
  })
  // Stiffening bead pressed into the lid.
  const bead: V3[] = []
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2
    const sq = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.35)
    bead.push([sq(Math.cos(a)) * 0.03, y0 + H + 0.0028, sq(Math.sin(a)) * 0.25])
  }
  k.path('metal', bead, 0.002, { color: '#9aa0a6', seg: 120 })
  // Amber insulation shows at the lid's ends.
  k.sides((s) =>
    k.box('foil', [0.12, 0.0025, 0.03], [0, y0 + H + 0.0035, s * 0.33], { color: TONE.gold })
  )

  // End plates: power terminals and data connectors on one, a vent on the other.
  k.sides((s) => {
    k.box('metal', [W - 0.02, H - 0.02, 0.006], [0, mid, s * (L / 2 + 0.002)], {
      color: TONE.steel,
      chamfer: 0.0015,
    })
    for (const x of [-0.1, 0.1])
      for (const y of [y0 + 0.02, y0 + H - 0.02])
        k.cyl('metal', 0.005, 0.005, 0.004, [x, y, s * (L / 2 + 0.0065)], { rot: TO_Z, seg: 6 })
  })
  const end = L / 2 + 0.004
  plug(k, [-0.06, mid + 0.045, end], TO_Z, 0.013)
  plug(k, [0.0, mid + 0.045, end], TO_Z, 0.013)
  plug(k, [0.06, mid + 0.045, end], TO_Z, 0.009)
  for (const [x, c] of [
    [-0.045, TONE.red],
    [0.045, TONE.black],
  ] as [number, string][]) {
    k.box('paint', [0.05, 0.05, 0.012], [x, mid - 0.045, end + 0.005], { color: c })
    k.cyl('metal', 0.008, 0.008, 0.02, [x, mid - 0.045, end + 0.013], {
      rot: TO_Z,
      seg: 6,
      color: TONE.copper,
    })
  }
  k.cyl('metal', 0.026, 0.026, 0.008, [0, mid, -end - 0.003], { rot: TO_Z, color: TONE.darkGrey })
  k.cyl('mesh', 0.018, 0.018, 0.003, [0, mid, -end - 0.0075], { rot: TO_Z, color: TONE.steel })

  // Blue harness: out of the lid, a loop, and over the end to its connector.
  k.cyl('rubber', 0.011, 0.012, 0.006, [0.035, y0 + H + 0.005, 0.29], { seg: 18 })
  const strands: V3[][] = [0, 0.0072].map((d) => [
    [0.035 + d, y0 + H, 0.29 - d],
    [0.02 + d, y0 + H + 0.04, 0.275 - d],
    [-0.02 + d, y0 + H + 0.05 + d * 0.6, 0.235 - d],
    [-0.066 - d, y0 + H + 0.03, 0.25 - d],
    [-0.08 - d, y0 + H + 0.0085, 0.31],
    [-0.077 - d, y0 + H + 0.008, L / 2 - 0.02],
    [-0.066 - d, y0 + H - 0.004, L / 2 + 0.034],
    [-0.06 - d * 0.4, mid + 0.055, L / 2 + 0.046],
  ])
  for (const s of strands) k.path('rubber', s, 0.0034, { color: HARNESS, seg: 80, tight: 0.5 })
  k.box('paint', [0.05, 0.0014, 0.026], [-0.084, y0 + H + 0.0118, 0.33], {
    color: '#27589c',
    chamfer: 0.0004,
  })

  // The frame: two rails under the pack, end cross-members, corner posts, rubber feet.
  k.sides((s) => {
    extrusion(k, [s * 0.098, 0.034, -0.372], [s * 0.098, 0.034, 0.372], 0.03)
    k.box('metal', [0.2, 0.02, 0.028], [0, 0.036, s * 0.3], { color: TONE.steel })
    for (const z of [-0.31, 0.31]) {
      k.cyl('rubber', 0.014, 0.017, 0.02, [s * 0.098, 0.01, z], { seg: 16 })
      k.box('metal', [0.004, 0.05, 0.04], [s * 0.1195, 0.052, z], { color: TONE.silver })
      k.cyl('metal', 0.006, 0.006, 0.005, [s * 0.1235, 0.066, z], { rot: TO_X, seg: 6 })
      k.cyl('metal', 0.006, 0.006, 0.005, [s * 0.1235, 0.038, z], { rot: TO_X, seg: 6 })
    }
  })
}

// ESA's ENDURE americium heater unit, from Perpetual Atomics and the University of
// Leicester: 3 W of heat, under 5 cm tall, about 200 g (ESA). The carbon-composite body
// and separate cap follow descriptions; the grooves and the test stand are our own plain
// reading, as no drawing was found. No size is published for the generator that would
// carry many of these, so it is not built.
function endure(k: Kit) {
  // Stand: a small optical-bench plate on feet.
  k.box('metal', [0.108, 0.009, 0.15], [0, 0.0115, 0], { color: GREEN_GREY, chamfer: 0.0012 })
  for (const x of [-0.045, 0.045])
    for (const z of [-0.066, 0.066]) {
      k.cyl('rubber', 0.006, 0.007, 0.007, [x, 0.0035, z], { seg: 16 })
      k.cyl('metal', 0.0036, 0.0036, 0.0025, [x, 0.017, z], { seg: 6 })
    }
  for (let i = 0; i < 5; i++)
    for (const x of [-0.03, 0.03])
      k.cyl('metal', 0.0017, 0.0017, 0.0006, [x, 0.0161, -0.05 + i * 0.025], {
        seg: 10,
        color: TONE.black,
      })
  const cz = -0.022
  k.at([0, 0.016, cz], [0, 0, 0], () => {
    // Three ceramic posts hold it off the plate so its own heat can be measured.
    k.cyl('metal', 0.034, 0.034, 0.003, [0, 0.0015, 0], { seg: 40, color: TONE.steel })
    bolts(k, 6, 0.03, 0.003, 0.0018)
    k.around(
      3,
      () => {
        k.cyl('paint', 0.0032, 0.0032, 0.02, [0.017, 0.013, 0], { seg: 14, color: '#e3ded0' })
        k.cyl('metal', 0.0045, 0.0045, 0.003, [0.017, 0.0045, 0], { seg: 14 })
        // Spring clips up the side.
        k.box('metal', [0.0012, 0.062, 0.006], [0.0335, 0.032, 0], { color: TONE.titanium })
        k.box('metal', [0.0085, 0.0012, 0.006], [0.0293, 0.062, 0], { color: TONE.titanium })
      },
      0.4
    )
    // The capsule: turned body, screwed cap, fine machining grooves. 48 mm tall.
    k.lathe(
      'paint',
      [
        [0.001, 0.023],
        [0.021, 0.023],
        [0.0242, 0.026],
        [0.0242, 0.031],
        [0.0236, 0.0316],
        [0.0236, 0.0328],
        [0.0242, 0.0334],
        [0.0242, 0.0545],
        [0.0234, 0.0552],
        [0.0234, 0.0566],
      ],
      [0, 0, 0],
      { color: GRAPHITE, seg: 64 }
    )
    k.lathe(
      'paint',
      [
        [0.0234, 0.0566],
        [0.0247, 0.0572],
        [0.0247, 0.0666],
        [0.0225, 0.0696],
        [0.0125, 0.071],
        [0.0115, 0.0698],
        [0.001, 0.0698],
      ],
      [0, 0, 0],
      { color: '#35363a', seg: 64 }
    )
    // Two spanner holes in the cap.
    for (const s of [1, -1])
      k.cyl('metal', 0.0017, 0.0017, 0.0006, [s * 0.0175, 0.0704, 0], {
        seg: 12,
        color: TONE.black,
      })
    // Bond line of the thermocouples.
    k.box('foil', [0.0008, 0.007, 0.009], [0.0245, 0.043, 0], { color: TONE.gold })
  })
  // Thermocouple leads to a terminal block at the end of the plate.
  k.box('paint', [0.062, 0.013, 0.02], [0, 0.0225, 0.05], { color: TONE.offWhite, chamfer: 0.001 })
  for (let i = 0; i < 5; i++) {
    const x = -0.022 + i * 0.011
    k.cyl('metal', 0.0026, 0.0026, 0.002, [x, 0.03, 0.05], { seg: 12, color: TONE.copper })
    if (i % 2 === 0)
      k.path(
        'rubber',
        [
          [0.0245 - i * 0.001, 0.059, cz + 0.004 - i * 0.002],
          [0.032, 0.058, cz + 0.02],
          [0.026 - i * 0.004, 0.046, 0.024],
          [x, 0.036, 0.04],
          [x, 0.03, 0.047],
        ],
        0.0008,
        { color: [TONE.yellow, TONE.red, TONE.white][i / 2] }
      )
  }
  k.path(
    'rubber',
    [
      [0, 0.0215, 0.06],
      [0.01, 0.022, 0.066],
      [0.032, 0.0195, 0.064],
      [0.043, 0.0185, 0.035],
      [0.046, 0.0185, -0.03],
    ],
    0.0022,
    { color: TONE.darkGrey }
  )
}

// Chang'e-4's radioisotope generator: 230 x 199 x 160 mm, 7.0 kg, about 3 W electric
// (Chinese Journal of Power Sources, 2020; Applied Energy, 2023). Which way
// up it stands, the number of fins and the flange are not described in anything we could
// open: drawn on its widest face, as an aluminium-alloy drum with straight fins and a
// bolted base.
function changeRtg(k: Kit) {
  const rz = 0.115
  const rx = 0.0995
  // Base flange with four lugs.
  prism(
    k,
    'metal',
    [
      [-rx, -0.055],
      [-0.055, -0.092],
      [-0.055, -rz],
      [0.055, -rz],
      [0.055, -0.092],
      [rx, -0.055],
      [rx, 0.055],
      [0.055, 0.092],
      [0.055, rz],
      [-0.055, rz],
      [-0.055, 0.092],
      [-rx, 0.055],
    ],
    0,
    0.01,
    { color: TONE.steel, bevel: 0.0012 }
  )
  for (const x of [-0.04, 0.04])
    k.sides((s) => {
      k.cyl('metal', 0.0075, 0.0075, 0.0015, [x, 0.0106, s * 0.103], { seg: 18 })
      k.cyl('metal', 0.005, 0.005, 0.005, [x, 0.0135, s * 0.103], { seg: 6, color: TONE.titanium })
    })
  k.cyl('metal', 0.073, 0.076, 0.012, [0, 0.0155, 0], { seg: 48, color: TONE.aluminium })
  bolts(k, 12, 0.069, 0.0205, 0.0028)
  // Drum and fins.
  k.cyl('metal', 0.06, 0.06, 0.112, [0, 0.077, 0], { seg: 48, color: '#b9bec4' })
  k.around(24, (i) => {
    const long = i % 6 === 3 ? 0.032 : 0.0385
    k.plate(
      'metal',
      [
        [0.058, 0.026],
        [0.058 + long - 0.006, 0.026],
        [0.058 + long, 0.034],
        [0.058 + long, 0.12],
        [0.058 + long - 0.008, 0.13],
        [0.058, 0.13],
      ],
      0.0026,
      [0, 0, 0],
      { color: shade(TONE.aluminium, jitter(i) * 0.05), bevel: 0.0005 }
    )
  })
  // Lid, filler port, handling boss.
  k.cyl('metal', 0.068, 0.068, 0.007, [0, 0.1365, 0], { seg: 48, color: TONE.steel })
  bolts(k, 16, 0.063, 0.14, 0.0026, TONE.titanium)
  k.lathe(
    'metal',
    [
      [0.052, 0.14],
      [0.046, 0.147],
      [0.024, 0.15],
      [0.024, 0.158],
      [0.02, 0.16],
      [0.001, 0.16],
    ],
    [0, 0, 0],
    { color: TONE.aluminium, seg: 40 }
  )
  for (const s of [1, -1])
    k.cyl('metal', 0.003, 0.003, 0.0012, [s * 0.012, 0.1602, 0], { seg: 12, color: TONE.black })
  // Power connector low on the drum, its lead clamped to the flange.
  k.box('metal', [0.03, 0.022, 0.026], [0.088, 0.024, 0.0], { color: GREEN_GREY })
  plug(k, [0.088, 0.034, 0.0], [0, 0, 0], 0.0062)
  k.path(
    'rubber',
    [
      [0.088, 0.05, 0],
      [0.092, 0.058, 0.012],
      [0.094, 0.044, 0.028],
      [0.09, 0.02, 0.044],
      [0.074, 0.0145, 0.07],
      [0.05, 0.0145, 0.09],
      [0.024, 0.0145, 0.1],
    ],
    0.0035,
    { seg: 60 }
  )
  k.tube('metal', [0.03, 0.0155, 0.098], [0.008, 0.0155, 0.104], 0.0058, { color: GREEN_GREY })
  k.box('metal', [0.012, 0.007, 0.004], [0.062, 0.0135, 0.08], {
    color: TONE.steel,
    rot: [0, 0.7, 0],
  })
}

// Luna-25's radioisotope generator, by VNIIEF: 6.2 kg. Its size was not found in anything
// published, so it is drawn 0.25 m tall: a flanged, finned aluminium-alloy cylinder.
function lunaRtg(k: Kit) {
  k.cyl('metal', 0.088, 0.088, 0.009, [0, 0.0045, 0], { seg: 48, color: TONE.steel })
  bolts(k, 8, 0.079, 0.009, 0.0045, TONE.titanium)
  k.around(
    8,
    () =>
      k.plate(
        'metal',
        [
          [0.05, 0.008],
          [0.07, 0.008],
          [0.052, 0.034],
          [0.05, 0.034],
        ],
        0.004,
        [0, 0, 0],
        { color: TONE.aluminium }
      ),
    0.39
  )
  k.lathe(
    'metal',
    [
      [0.05, 0.009],
      [0.05, 0.034],
      [0.072, 0.038],
      [0.072, 0.046],
      [0.056, 0.047],
      [0.056, 0.196],
      [0.072, 0.197],
      [0.072, 0.205],
      [0.055, 0.209],
      [0.05, 0.222],
      [0.03, 0.228],
      [0.026, 0.228],
      [0.026, 0.241],
      [0.022, 0.243],
      [0.001, 0.243],
    ],
    [0, 0, 0],
    { color: '#aeb3b8', seg: 56 }
  )
  bolts(k, 12, 0.066, 0.2045, 0.003, TONE.titanium)
  // Sixteen thick fins, tied together by a ring at mid height.
  k.around(16, (i) =>
    k.plate(
      'metal',
      [
        [0.054, 0.049],
        [0.086, 0.049],
        [0.092, 0.058],
        [0.092, 0.185],
        [0.086, 0.194],
        [0.054, 0.194],
      ],
      0.0042,
      [0, 0, 0],
      { color: shade(TONE.aluminium, jitter(i + 9) * 0.05), bevel: 0.0008 }
    )
  )
  k.torus('metal', 0.0915, 0.0022, [0, 0.121, 0], { rot: [HALF, 0, 0], seg: 56, color: TONE.steel })
  k.torus('metal', 0.013, 0.0022, [0, 0.247, 0], { seg: 20, arc: Math.PI, color: TONE.steel })
  // Output connector on the lower flange and its lead.
  k.box('metal', [0.026, 0.028, 0.034], [0.068, 0.024, 0], { color: GREEN_GREY })
  plug(k, [0.081, 0.025, 0], TO_X, 0.0068)
  k.path(
    'rubber',
    [
      [0.098, 0.025, 0],
      [0.108, 0.017, 0.012],
      [0.103, 0.0045, 0.034],
      [0.085, 0.0042, 0.062],
      [0.058, 0.0042, 0.086],
      [0.03, 0.005, 0.099],
    ],
    0.004,
    { seg: 50 }
  )
  k.tube('metal', [0.034, 0.0068, 0.0975], [0.004, 0.0068, 0.103], 0.0066, { color: GREEN_GREY })
}

// Two of the one-watt plutonium heater units BARC made for ISRO flew on Chandrayaan-3's
// propulsion module (ISRO, BARC). NEITHER SIZE NOR SHAPE IS PUBLISHED. Drawn as what a
// one-watt heater generally is, a graphite capsule about the size of a film canister,
// with the pair strapped to a bracket. The bracket is 0.12 m long.
function barcRhu(k: Kit) {
  k.box('metal', [0.062, 0.004, 0.12], [0, 0.002, 0], { color: GREEN_GREY, chamfer: 0.0006 })
  for (const x of [-0.024, 0.024])
    for (const z of [-0.053, 0, 0.053]) {
      k.cyl('metal', 0.0042, 0.0042, 0.0008, [x, 0.0044, z], { seg: 16 })
      k.cyl('metal', 0.0028, 0.0028, 0.0028, [x, 0.0062, z], { seg: 6, color: TONE.steel })
    }
  // Upright web, cut out, that both units are strapped to.
  k.at([-0.018, 0, 0], [0, HALF, 0], () =>
    k.plate(
      'metal',
      [
        [-0.052, 0.004],
        [0.052, 0.004],
        [0.052, 0.03],
        [0.044, 0.046],
        [-0.044, 0.046],
        [-0.052, 0.03],
      ],
      0.003,
      [0, 0, 0],
      {
        color: TONE.aluminium,
        holes: [
          ring(16, 0.006).map(([a, b]) => [a, b + 0.024]),
          ring(16, 0.0045).map(([a, b]) => [a * 0.9, b + 0.038]),
        ],
        bevel: 0.0005,
      }
    )
  )
  k.sides((s) =>
    k.plate(
      'metal',
      [
        [-0.0165, 0.004],
        [0.004, 0.004],
        [-0.0165, 0.024],
      ],
      0.0025,
      [0, 0, s * 0.0515],
      { color: TONE.aluminium, bevel: 0.0004 }
    )
  )
  k.sides((s) =>
    k.at([0, 0.004, s * 0.028], [0, 0, 0], () => {
      k.cyl('metal', 0.0165, 0.0165, 0.003, [0, 0.0015, 0], { seg: 36, color: TONE.steel })
      k.lathe(
        'paint',
        [
          [0.001, 0.003],
          [0.0125, 0.003],
          [0.0138, 0.0045],
          [0.0138, 0.0315],
          [0.0133, 0.0321],
          [0.0133, 0.0329],
          [0.0138, 0.0335],
          [0.0138, 0.0385],
          [0.0122, 0.0402],
          [0.001, 0.0402],
        ],
        [0, 0, 0],
        { color: s > 0 ? GRAPHITE : '#303135', seg: 48 }
      )
      k.box('metal', [0.009, 0.0008, 0.002], [0, 0.0404, 0], { color: TONE.black })
      // Two straps and their screws.
      for (const y of [0.012, 0.026]) {
        k.cyl('metal', 0.0144, 0.0144, 0.0045, [0, y, 0], {
          seg: 40,
          open: true,
          color: TONE.titanium,
        })
        for (const q of [1, -1])
          k.box('metal', [0.011, 0.0045, 0.0012], [-0.0115, y, q * 0.0138], {
            color: TONE.titanium,
          })
      }
      k.cyl('metal', 0.0022, 0.0022, 0.0036, [0.0152, 0.019, 0], { rot: TO_X, seg: 6 })
      k.box('metal', [0.0016, 0.02, 0.006], [0.0142, 0.019, 0], { color: TONE.titanium })
    })
  )
  // A thermistor lead from each, to one small connector.
  k.box('metal', [0.012, 0.008, 0.018], [0.022, 0.008, 0], { color: GREEN_GREY })
  k.sides((s) =>
    k.path(
      'rubber',
      [
        [0.0, 0.0445, s * 0.028],
        [0.008, 0.047, s * 0.022],
        [0.018, 0.036, s * 0.012],
        [0.021, 0.02, s * 0.006],
        [0.022, 0.011, s * 0.004],
      ],
      0.0009,
      { color: s > 0 ? TONE.offWhite : TONE.red, seg: 40 }
    )
  )
}

const REPOSE = Math.tan((35 * Math.PI) / 180)

/**
 * A heap of soil round a point: `height(a)` is its crest at bearing `a` (0 is +X, a
 * quarter turn is +Z) and `inner(a)` how far out its inside toe lies. Both faces stand
 * at 35 degrees, the crest is as uneven as bucket loads leave it, and the skirt runs a
 * little under grade so no light shows beneath it on a slope.
 */
function berm(
  k: Kit,
  o: {
    at?: [number, number]
    inner: (a: number) => number
    height: (a: number) => number
    arc?: [number, number]
    seed?: number
  }
) {
  const [cx, cz] = o.at ?? [0, 0]
  const closed = !o.arc
  const [a0, a1] = o.arc ?? [0, Math.PI * 2]
  const n = Math.round(((a1 - a0) / (Math.PI * 2)) * 190)
  const m = 22
  const seed = o.seed ?? 0
  const wave = (x: number, z: number, f: number, p: number) =>
    Math.sin(x * f + p + 1.7 * Math.sin(z * f * 0.7 + p)) * Math.cos(z * f * 1.13 - p * 0.6)
  const rough = (x: number, z: number) =>
    wave(x, z, 1.3, seed) * 0.5 +
    wave(x, z, 2.9, seed + 2) * 0.3 +
    wave(x, z, 6.1, seed + 5) * 0.13 +
    wave(x + z * 0.3, z, 10.7, seed + 9) * 0.06
  const pos: number[] = []
  const cols = closed ? n : n + 1
  for (let i = 0; i < cols; i++) {
    const a = a0 + ((a1 - a0) * i) / n
    // Loads were dumped a couple of metres apart, so the crest rises and dips.
    const load = 1 + 0.05 * Math.sin(a * 11 + seed) + 0.03 * Math.sin(a * 23 + seed * 3)
    const h = Math.max(0.02, o.height(a) * load)
    const half = h / REPOSE
    const crest = o.inner(a) + o.height(a) / REPOSE
    for (let j = 0; j <= m; j++) {
      const u = (j / m) * 2 - 1
      const v = u * 1.12
      const r = crest + v * half
      const x = cx + Math.cos(a) * r
      const z = cz + Math.sin(a) * r
      const fall = Math.sqrt(v * v + 0.035) - 0.187
      const edge = Math.min(1, (1 - Math.abs(u)) * 3)
      const y = h * (1 - fall / 0.85) + rough(x, z) * 0.15 * Math.min(1, h) * edge
      pos.push(x, j === 0 || j === m ? -0.25 : Math.max(y, -0.05), z)
    }
  }
  const idx: number[] = []
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const p = i * (m + 1) + j
      const q = ((i + 1) % cols) * (m + 1) + j
      idx.push(p, q, p + 1, p + 1, q, q + 1)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  k.add('soil', g, new THREE.Matrix4())
}

/** Smooth hump: 1 at `mid`, 0 beyond `spread` either side of it, angles wrapped. */
const hump = (a: number, mid: number, spread: number) => {
  const d = Math.abs(Math.atan2(Math.sin(a - mid), Math.cos(a - mid)))
  const t = Math.max(0, 1 - d / spread)
  return t * t * (3 - 2 * t)
}

/**
 * An accordion-fold radiator, its face looking along +X: `n` stiff panels hinged top to
 * bottom, never pulled quite flat, so each leans the other way from its neighbour. `dim`
 * darkens every second one, which is how the published pictures tell them apart.
 */
function accordion(
  k: Kit,
  [w, h]: [number, number],
  n: number,
  pos: V3,
  o: { lean?: number; color?: string; dim?: number; t?: number } = {}
) {
  const step = h / n
  const lean = o.lean ?? 0.07
  const t = o.t ?? 0.03
  k.at(pos, [0, 0, 0], () => {
    for (let i = 0; i < n; i++) {
      const s = i % 2 ? 1 : -1
      const y = step * (i + 0.5)
      const a = s * (lean + jitter(i + w * 7) * lean * 0.25)
      k.box('paint', [t, step / Math.cos(lean) - 0.012, w], [0, y, 0], {
        rot: [jitter(i * 3 + 1) * 0.004, jitter(i * 5 + 2) * 0.012, a],
        color: shade(o.color ?? TONE.white, (i % 2 ? -(o.dim ?? 0.1) : 0) + jitter(i) * 0.03),
        chamfer: t * 0.2,
      })
    }
    // Hinge line and its knuckles at every fold.
    for (let i = 0; i <= n; i++) {
      const x = (i % 2 ? 1 : -1) * Math.sin(lean) * step * 0.5
      k.box('metal', [t * 0.55, 0.018, w * 0.995], [x, step * i, 0], {
        color: TONE.grey,
        chamfer: 0.002,
      })
      for (const z of [-0.27, 0.27])
        k.box('metal', [t * 2.2, 0.075, 0.13], [x, step * i, w * z], {
          color: TONE.darkGrey,
        })
    }
  })
}

/** A cable lying on the ground, or over the low rim of a berm. */
function groundCable(k: Kit, pts: V3[], color: string, r = 0.035) {
  k.path('rubber', pts, r, { color, seg: pts.length * 12, tight: 0.5 })
}

/**
 * The power control unit in NASA's 2025 to 2026 pictures of a surface reactor: a
 * gold-blanketed box on four thin legs, with a small folded radiator of its own.
 */
function controlUnit(k: Kit, x: number, z: number, turn: number, tall = 2.4) {
  k.at([x, 0, z], [0, turn, 0], () => {
    for (const s of [1, -1])
      for (const q of [1, -1]) {
        k.tube('metal', [s * 0.42, 0.02, q * 0.62], [s * 0.42, 0.75, q * 0.62], 0.025, { seg: 10 })
        k.cyl('metal', 0.05, 0.08, 0.03, [s * 0.42, 0.015, q * 0.62], { seg: 18 })
      }
    k.sides((s) => k.box('metal', [0.9, 0.09, 0.05], [0, 0.42, s * 0.62], { color: TONE.steel }))
    for (const s of [1, -1])
      k.box('metal', [0.05, 0.09, 1.28], [s * 0.42, 0.42, 0], { color: TONE.steel })
    k.box('foil', [0.76, 0.66, 1.12], [0, 0.79, 0], { color: TONE.gold, chamfer: 0.05 })
    k.box('metal', [0.8, 0.02, 1.16], [0, 1.125, 0], { color: TONE.darkGrey })
    k.box('paint', [0.012, 0.42, 0.86], [0.386, 0.8, 0], { color: TONE.white })
    for (const q of [-0.3, 0, 0.3]) plug(k, [0.1 - 0.48, 0.62, q], [0, 0, HALF], 0.045)
    accordion(k, [0.95, tall - 1.15], 3, [-0.05, 1.14, 0], { t: 0.022, lean: 0.08 })
  })
}

/** Lander foot: a shallow cup on a ball joint. */
function footpad(k: Kit, x: number, z: number, r: number, color: string = TONE.steel) {
  k.lathe(
    'metal',
    [
      [0.001, 0],
      [r * 0.72, 0],
      [r, r * 0.2],
      [r * 0.95, r * 0.24],
      [r * 0.6, r * 0.12],
      [r * 0.2, r * 0.14],
      [r * 0.16, r * 0.42],
      [0.001, r * 0.46],
    ],
    [x, 0, z],
    { color, seg: 32 }
  )
}

/** A closed-Brayton unit: compressor, alternator and turbine on one shaft along Z. */
function brayton(k: Kit, pos: V3, rot: V3, s: number) {
  k.at(pos, rot, () => {
    k.at([0, 0, 0], TO_Z, () => {
      k.lathe(
        'metal',
        [
          [0.05, -0.62],
          [0.15, -0.6],
          [0.2, -0.5],
          [0.2, -0.4],
          [0.13, -0.33],
          [0.13, -0.26],
          [0.17, -0.25],
          [0.17, 0.2],
          [0.13, 0.21],
          [0.13, 0.3],
          [0.22, 0.38],
          [0.22, 0.5],
          [0.14, 0.6],
          [0.05, 0.62],
        ].map(([r, y]) => [r * s, y * s] as [number, number]),
        [0, 0, 0],
        { color: TONE.offWhite, seg: 32 }
      )
      for (const y of [-0.2, -0.02, 0.15])
        k.torus('metal', 0.175 * s, 0.014 * s, [0, y * s, 0], {
          rot: [HALF, 0, 0],
          seg: 28,
          color: TONE.darkGrey,
        })
    })
    for (const [z, r] of [
      [-0.45, 0.075],
      [0.44, 0.085],
    ])
      k.path(
        'metal',
        [
          [0, 0.12 * s, z * s],
          [0, 0.34 * s, z * s],
          [-0.12 * s, 0.44 * s, z * 0.8 * s],
          [-0.3 * s, 0.44 * s, z * 0.6 * s],
        ],
        r * s,
        { color: TONE.steel, seg: 18 }
      )
  })
}

// Lockheed Martin and BWXT's 40 kW reactor. No dimensions are published. The shape is
// their own Phase 1 picture (NASA, briefing to the NASA Advisory Council, September
// 2024): the reactor stands as a gold column on a small eight-sided lander stage with
// four legs, under a dark crossbeam that carries two tall folded radiators, each on its
// own black mast. It turns a Brayton-cycle generator. The control unit and cable follow
// NASA's current reactor pictures, and the soil bank NASA's plan to shield with regolith
// and distance. The bank is highest toward -X, which is the side the crew should be on.
function lockheedFsp(k: Kit) {
  const top = 19
  berm(k, {
    inner: () => 3.75,
    height: (a) => 0.28 + 2.0 * hump(a, Math.PI, 2.2),
    seed: 1.3,
  })

  // Lander stage: two octagonal decks, closed bays alternating with open ones.
  const oct = (r: number) => ring(8, r, Math.PI / 8)
  const y0 = 1.75
  const y1 = 3.35
  prism(k, 'metal', oct(1.52), y0, y0 + 0.09, { color: TONE.steel, bevel: 0.015 })
  prism(k, 'metal', oct(1.52), y1 - 0.09, y1, { color: TONE.steel, bevel: 0.015 })
  prism(k, 'paint', oct(0.72), y0 + 0.05, y1 - 0.05, { color: TONE.darkGrey })
  k.around(8, (i) => {
    const apothem = 1.52 * Math.cos(Math.PI / 8)
    const side = 2 * 1.52 * Math.sin(Math.PI / 8)
    const mid = (y0 + y1) / 2
    k.at([apothem, 0, 0], [0, 0, 0], () => {
      if (i % 2 === 0) {
        k.box('foil', [0.05, y1 - y0 - 0.2, side - 0.09], [-0.03, mid, 0], { color: TONE.silver })
        k.box('metal', [0.02, 0.5, 0.62], [0.01, mid + 0.25, 0], { color: TONE.aluminium })
        k.box('paint', [0.05, 0.2, 0.3], [0.03, mid - 0.35, 0.22], { color: TONE.offWhite })
      } else {
        // Open bay: a tank behind crossed bracing.
        k.sphere('metal', 0.44, [-0.42, mid, 0], { color: TONE.silver, seg: 28 })
        k.torus('metal', 0.445, 0.02, [-0.42, mid, 0], { rot: [HALF, 0, 0], color: TONE.steel })
        k.tube(
          'metal',
          [-0.02, y0 + 0.1, -side / 2 + 0.05],
          [-0.02, y1 - 0.1, side / 2 - 0.05],
          0.02
        )
        k.tube(
          'metal',
          [-0.02, y0 + 0.1, side / 2 - 0.05],
          [-0.02, y1 - 0.1, -side / 2 + 0.05],
          0.02
        )
      }
      k.box('metal', [0.07, y1 - y0 - 0.1, 0.09], [-0.045, mid, side / 2], { color: TONE.steel })
    })
  })
  // Descent engines under the stage.
  k.around(4, () =>
    k.lathe(
      'metal',
      [
        [0.2, 1.22],
        [0.15, 1.38],
        [0.07, 1.56],
        [0.09, 1.76],
      ],
      [0.62, 0, 0],
      { color: TONE.titanium, seg: 28 }
    )
  )
  // Legs at the corners: a dark main strut and two bright braces.
  k.around(
    4,
    () => {
      footpad(k, 3.35, 0, 0.32)
      k.tube('metal', [3.35, 0.12, 0], [2.3, 1.75, 0], 0.055, { color: TONE.silver, seg: 14 })
      k.tube('paint', [2.72, 1.1, 0], [1.46, 3.05, 0], 0.085, { color: TONE.black, seg: 16 })
      k.sides((s) => {
        k.tube('metal', [3.12, 0.48, 0], [1.38, 1.8, s * 0.5], 0.035, { color: TONE.silver })
        k.box('metal', [0.12, 0.12, 0.12], [1.38, 1.8, s * 0.5], { color: TONE.darkGrey })
      })
      k.box('metal', [0.16, 0.18, 0.22], [1.47, 3.05, 0], { color: TONE.darkGrey })
    },
    Math.PI / 4
  )

  // The reactor: shield below, gold-blanketed column above, coolant lines up its side.
  k.cyl('metal', 0.86, 0.98, 0.14, [0, y1 + 0.07, 0], { seg: 44, color: TONE.steel })
  bolts(k, 20, 0.86, y1 + 0.13, 0.03)
  k.cyl('paint', 0.63, 0.68, 0.55, [0, y1 + 0.4, 0], { seg: 44, color: TONE.black })
  const c0 = y1 + 0.66
  const c1 = 7.0
  k.cyl('foil', 0.64, 0.64, c1 - c0, [0, (c0 + c1) / 2, 0], { seg: 48, color: '#a8802f' })
  for (let i = 0; i <= 5; i++)
    k.torus('metal', 0.645, 0.014, [0, c0 + ((c1 - c0) * i) / 5, 0], {
      rot: [HALF, 0, 0],
      seg: 48,
      color: '#6d5a2c',
    })
  k.around(6, () =>
    k.box('metal', [0.03, c1 - c0, 0.07], [0.65, (c0 + c1) / 2, 0], { color: '#8d7434' })
  )
  for (const a of [0.62, 0.8, -0.7, -0.88]) {
    const c = Math.cos(a)
    const d = Math.sin(a)
    pipe(
      k,
      'metal',
      [
        [c * 0.55, y1 + 0.5, d * 0.55],
        [c * 0.75, y1 + 0.5, d * 0.75],
        [c * 0.75, 7.3, d * 0.75],
        [0.12, 7.42, d * 0.95],
      ],
      0.035,
      0.12,
      { color: '#6f7276' }
    )
  }

  // Crossbeam with the two Brayton units on it.
  const by = 7.15
  for (const x of [-0.36, 0.36]) {
    k.box('paint', [0.14, 0.22, 4.3], [x, by, 0], { color: TONE.black })
    k.sides((s) =>
      k.tube('paint', [x * 1.5, y1 + 0.05, s * 0.95], [x, by - 0.08, s * 1.85], 0.045, {
        color: TONE.darkGrey,
      })
    )
  }
  for (const z of [-2.08, -1.25, -0.42, 0.42, 1.25, 2.08])
    k.box('paint', [0.84, 0.12, 0.12], [0, by, z], { color: TONE.darkGrey })
  k.sides((s) => brayton(k, [0.12, by + 0.34, s * 0.78], [0, 0, 0], 0.72))

  // Radiators: twelve folds each, hung on a black mast that runs up the front.
  const ry = by + 0.55
  k.sides((s) => {
    const z = s * 1.2
    accordion(k, [2.08, top - 0.1 - ry], 12, [-0.2, ry, z], {
      lean: 0.17,
      color: '#b9bbb9',
      dim: 0.74,
    })
    k.cyl('metal', 0.13, 0.16, 0.5, [0.02, by + 0.3, z], { seg: 20, color: TONE.darkGrey })
    for (let i = 0; i < 4; i++) {
      const w = 0.17 - i * 0.02
      const h = (top - by - 0.1) / 4
      k.box('paint', [w * 0.8, h, w], [0.02, by + 0.1 + h * (i + 0.5), z], {
        color: i % 2 ? '#232428' : TONE.black,
      })
      k.box('metal', [w * 0.95, 0.09, w * 1.2], [0.02, by + 0.1 + h * (i + 1) - 0.045, z], {
        color: TONE.darkGrey,
      })
    }
    k.box('metal', [0.16, 0.08, 2.1], [-0.12, top - 0.04, z], { color: TONE.darkGrey })
    k.box('metal', [0.2, 0.08, 2.1], [-0.12, ry - 0.03, z], { color: TONE.darkGrey })
  })

  controlUnit(k, 5.9, 3.6, 0.35)
  groundCable(
    k,
    [
      [1.35, 1.95, 0.55],
      [1.75, 1.2, 0.8],
      [2.1, 0.2, 1.1],
      [2.9, 0.05, 1.6],
      [3.9, 0.3, 1.5],
      [4.35, 0.3, 1.9],
      [4.8, 0.05, 2.7],
      [5.3, 0.1, 3.4],
      [5.55, 0.62, 3.7],
    ],
    TONE.yellow
  )
}

// Westinghouse's reactor, scaled from its eVinci heat-pipe design and driving a Brayton
// generator (Westinghouse). No dimensions are published. The shape is the Phase 1
// picture by Westinghouse and Aerojet Rocketdyne (NASA, briefing to the NASA Advisory
// Council, September 2024): everything lies down. A drum-shaped core in white hoops on a
// skid with gold legs, a white shield plate at its end, a blue truss over the converters,
// and one long, low, dark radiator standing on edge behind them. The soil bank stands
// toward -X, the crew's side, round the core only.
function westinghouseFsp(k: Kit) {
  const blue = '#33486f'
  const zEnd = 7.05
  const zSkid = 2.75
  const core = 1.55
  berm(k, {
    at: [0, 5.3],
    // The toe follows the skid's oblong outline, so it clears every leg.
    inner: (a) =>
      ((Math.cos(a) / 1.65) ** 4 + (Math.sin(a) / (a < Math.PI ? 2.1 : 3.2)) ** 4) ** -0.25,
    height: (a) => 0.06 + 2.25 * hump(a, Math.PI + 0.04, 1.22) + 0.36 * hump(a, HALF, 1.0),
    arc: [0.55, 4.2],
    seed: 4.1,
  })

  // Skid, on gold legs.
  for (const x of [-0.98, 0.98])
    for (const z of [zEnd - 0.25, (zEnd + zSkid) / 2, zSkid + 0.1]) {
      k.cyl('metal', 0.13, 0.13, 0.56, [x, 0.3, z], { seg: 26, color: '#c08a35' })
      k.cyl('metal', 0.23, 0.24, 0.04, [x, 0.02, z], { seg: 30, color: '#a87a30' })
    }
  k.box('paint', [2.3, 0.09, zEnd - zSkid], [0, 0.62, (zEnd + zSkid) / 2], { color: TONE.offWhite })
  k.sides((s) =>
    k.box('paint', [0.1, 0.17, zEnd - zSkid], [s * 1.13, 0.62, (zEnd + zSkid) / 2], {
      color: TONE.white,
    })
  )
  // Shield plate at the reactor end, with its rolled lips.
  k.box('paint', [2.42, 0.98, 0.14], [0, 1.03, zEnd], { color: TONE.white })
  k.box('paint', [2.5, 0.12, 0.24], [0, 1.54, zEnd], { color: TONE.offWhite })
  k.box('paint', [2.46, 0.08, 0.2], [0, 0.56, zEnd], { color: TONE.offWhite })
  for (const x of [-0.9, -0.3, 0.3, 0.9])
    k.cyl('metal', 0.03, 0.03, 0.03, [x, 1.36, zEnd + 0.075], { rot: TO_Z, seg: 6 })

  // Core drum along the skid, in three white hoops on saddles.
  k.at([0, core, 0], TO_Z, () => {
    k.lathe(
      'paint',
      [
        [0.001, 4.86],
        [0.62, 4.86],
        [0.66, 4.9],
        [0.66, 6.52],
        [0.62, 6.56],
        [0.001, 6.6],
      ],
      [0, 0, 0],
      { color: '#1f2023', seg: 56 }
    )
    k.around(12, (i) =>
      k.box('metal', [0.03, 1.55, 0.1], [0.665, 5.71, 0], { color: i % 2 ? '#2a2c30' : '#34373c' })
    )
    for (const z of [4.98, 5.7, 6.42]) {
      k.lathe(
        'paint',
        [
          [0.67, z - 0.07],
          [0.79, z - 0.07],
          [0.79, z + 0.07],
          [0.67, z + 0.07],
        ],
        [0, 0, 0],
        { color: TONE.white, seg: 56 }
      )
    }
    // Heat pipes fan from the block into the heat exchanger.
    k.around(24, (i) =>
      k.tube('metal', [i % 2 ? 0.44 : 0.3, 4.88, 0], [i % 2 ? 0.5 : 0.34, 4.42, 0], 0.032, {
        color: TONE.copper,
        seg: 8,
      })
    )
    k.lathe(
      'metal',
      [
        [0.2, 3.88],
        [0.42, 3.92],
        [0.58, 4.02],
        [0.58, 4.4],
        [0.54, 4.44],
        [0.001, 4.44],
      ],
      [0, 0, 0],
      { color: '#3a3d42', seg: 48 }
    )
    for (const z of [4.06, 4.22, 4.38])
      k.torus('metal', 0.585, 0.02, [0, z, 0], { rot: [HALF, 0, 0], seg: 48, color: TONE.steel })
  })
  for (const z of [4.98, 5.7, 6.42])
    k.plate(
      'paint',
      [
        [-0.85, 0.66],
        [0.85, 0.66],
        [0.6, 1.1],
        [0.4, 0.98],
        [0, 0.88],
        [-0.4, 0.98],
        [-0.6, 1.1],
      ],
      0.09,
      [0, 0, z],
      { color: TONE.white }
    )
  // Knee-high white rail each side of the core, braced to the shield plate.
  k.sides((s) => {
    k.beam('paint', [s * 1.05, 1.5, zEnd - 0.1], [s * 1.05, 1.5, 3.7], 0.09, 0.09, {
      color: TONE.white,
    })
    k.beam('paint', [s * 1.05, 1.5, zEnd - 0.1], [s * 1.05, 0.66, 5.1], 0.08, 0.08)
    k.beam('paint', [s * 1.05, 0.66, 5.1], [s * 1.05, 1.5, 3.7], 0.08, 0.08)
    k.beam('paint', [s * 1.05, 1.5, 3.7], [s * 1.05, 0.66, 3.7], 0.09, 0.09)
  })

  // Two Brayton units and the ducting behind the core.
  k.sides((s) => {
    brayton(k, [s * 0.42, 1.92, 3.55], [0, 0, 0], 0.85)
    k.cyl('metal', 0.24, 0.24, 0.9, [s * 0.5, 1.02, 3.35], {
      rot: TO_Z,
      seg: 28,
      color: TONE.offWhite,
    })
    for (const z of [3.1, 3.6])
      k.torus('metal', 0.245, 0.02, [s * 0.5, 1.02, z], { seg: 28, color: TONE.darkGrey })
    pipe(
      k,
      'metal',
      [
        [s * 0.5, 1.02, 2.95],
        [s * 0.5, 1.02, 2.68],
        [s * 0.08, 0.88, 2.68],
        [s * 0.08, 0.88, 2.45],
      ],
      0.05,
      0.12,
      { color: TONE.steel }
    )
    k.cyl('foil', 0.09, 0.09, 0.24, [s * 0.75, 1.6, 4.0], { color: TONE.gold, seg: 18 })
  })
  k.box('foil', [0.6, 0.4, 0.42], [0.66, 0.88, 3.0], { color: TONE.gold, chamfer: 0.03 })

  // Blue truss: a portal over the converters, legs raking down to the shield plate.
  const zP = zSkid - 0.02
  const h = 3.3
  k.sides((s) => {
    const x = s * 1.12
    k.box('paint', [0.15, h - 0.6, 0.15], [x, (h + 0.6) / 2, zP], { color: blue })
    k.beam('paint', [x, h - 0.08, zP], [s * 0.72, h - 0.02, 4.2], 0.13, 0.13, { color: blue })
    k.beam('paint', [s * 0.72, h - 0.02, 4.2], [s * 0.5, 2.36, 6.35], 0.13, 0.13, { color: blue })
    k.tube('paint', [x, h - 0.15, zP + 0.05], [s * 1.1, 0.7, zEnd - 0.15], 0.045, {
      color: '#4d6490',
    })
    k.tube('paint', [x, 0.72, zP], [s * 0.72, h - 0.08, 4.2], 0.032, { color: '#4d6490' })
    k.tube('paint', [s * 0.72, h - 0.05, 4.2], [s * 1.1, 0.7, 4.9], 0.032, { color: '#4d6490' })
    // The rake lands on a pad on the top of the front hoop.
    k.box('paint', [0.2, 0.05, 0.2], [s * 0.5, 2.3, 6.38], { color: blue })
    k.tube('paint', [s * 0.5, 2.3, 6.38], [s * 0.42, 2.18, 6.42], 0.05, { color: blue })
  })
  for (const [z, x] of [
    [zP, 1.12],
    [4.2, 0.72],
  ])
    k.box('paint', [2 * x, 0.13, 0.13], [0, h - 0.06, z], { color: blue })
  k.box('paint', [2.24, 0.12, 0.12], [0, 0.72, zP], { color: blue })
  for (const s of [1, -1])
    k.tube('paint', [s * 1.08, 0.75, zP], [-s * 1.08, h - 0.12, zP], 0.032, { color: '#4d6490' })

  // The radiator: two rows of dark panels in gold edging, on little disc feet.
  const n = 11
  const zA = 2.5
  const zB = -8.5
  const pw = (zA - zB) / n
  const y0 = 0.95
  const ph = (h - y0) / 2
  for (let i = 0; i < n; i++)
    for (let j = 0; j < 2; j++)
      k.box('paint', [0.045, ph - 0.03, pw - 0.03], [0, y0 + ph * (j + 0.5), zA - pw * (i + 0.5)], {
        color: shade('#101113', jitter(i * 2 + j) * 0.35),
        rot: [0, jitter(i * 3 + j) * 0.01, 0],
      })
  const gilt = '#b98b3a'
  for (let j = 0; j <= 2; j++)
    k.box('metal', [0.06, 0.045, zA - zB], [0, y0 + ph * j, (zA + zB) / 2], { color: gilt })
  for (let i = 0; i <= n; i++) {
    k.box('metal', [0.06, h - y0, 0.035], [0, (y0 + h) / 2, zA - pw * i], { color: gilt })
    for (const y of [y0 + ph * 0.5, y0 + ph * 1.5])
      k.box('metal', [0.085, 0.09, 0.09], [0, y, zA - pw * i], { color: TONE.offWhite })
  }
  // Coolant manifolds along its foot, and two hinge posts on the skid.
  k.sides((s) => {
    k.tube('metal', [s * 0.08, y0 - 0.07, zA + 0.1], [s * 0.08, y0 - 0.07, zB + 0.05], 0.045, {
      color: TONE.steel,
    })
    k.box('paint', [0.12, 0.5, 0.14], [s * 0.22, 0.85, zSkid + 0.05], { color: blue })
  })
  k.box('paint', [0.6, 0.14, 0.2], [0, 1.02, zSkid - 0.1], { color: blue })
  for (const z of [0.5, -2.5, -5.5, -8.0]) {
    k.sides((s) => k.tube('metal', [s * 0.24, 0.1, z], [0, y0 - 0.05, z], 0.028, { seg: 10 }))
    k.box('metal', [0.62, 0.06, 0.1], [0, 0.09, z], { color: TONE.steel })
    k.sides((s) => k.cyl('metal', 0.14, 0.16, 0.05, [s * 0.24, 0.035, z], { seg: 24 }))
  }

  controlUnit(k, -3.1, -3.4, Math.PI)
  groundCable(
    k,
    [
      [-1.1, 0.7, 2.95],
      [-1.4, 0.4, 2.7],
      [-1.45, 0.05, 2.2],
      [-1.2, 0.04, 1.0],
      [-1.5, 0.04, -0.8],
      [-2.1, 0.05, -2.4],
      [-2.4, 0.2, -3.1],
      [-2.65, 0.62, -3.4],
    ],
    TONE.yellow
  )
}

// IX, the Intuitive Machines and X-energy venture, with a TRISO-fuelled reactor. No
// dimensions are published. The shape is their own Phase 1 picture (NASA, briefing to
// the NASA Advisory Council, September 2024): the reactor stays on the six-legged lander
// that brings it, a bright cylinder inside a black truss tower with a dark converter
// housing on top, two broad white radiators held out flat on booms from the tower head,
// red solar panels on the lander's sides and above the tower, and a white dish on the
// deck. The far leg and the wing tips are cut off in the picture. The soil bank is ours,
// after NASA's plan to shield with regolith, and is highest toward -X, the crew's side.
function ixFsp(k: Kit) {
  const cell = '#42080d'
  berm(k, {
    inner: () => 3.25,
    height: (a) => 0.22 + 2.0 * hump(a, Math.PI, 2.1),
    seed: 7.7,
  })

  // Lander body: hexagonal, black underneath with amber blankets, flat faces.
  const hex = (r: number) => ring(6, r, 0)
  const y0 = 1.25
  const y1 = 2.45
  prism(k, 'paint', hex(1.62), y0 + 0.12, y1 - 0.06, { color: '#232427' })
  prism(k, 'paint', hex(1.78), y1 - 0.08, y1, { color: TONE.offWhite, bevel: 0.015 })
  prism(k, 'metal', hex(1.74), y0 + 0.08, y0 + 0.15, { color: '#c08a35', bevel: 0.012 })
  k.lathe(
    'paint',
    [
      [0.5, 0.86],
      [0.95, 0.95],
      [1.4, y0 + 0.02],
      [1.44, y0 + 0.12],
    ],
    [0, 0, 0],
    { color: '#1d1e21', seg: 40 }
  )
  k.around(
    6,
    (i) => {
      const f = 1.62 * Math.cos(Math.PI / 6)
      k.at([f, 0, 0], [0, 0, 0], () => {
        if (i % 2 === 0) {
          // Body-mounted array.
          k.panel([1.55, 0.86], [0.06, 1.94, 0], {
            rot: [0, HALF, 0],
            color: cell,
            frame: '#3d0b0d',
            t: 0.03,
          })
        } else {
          k.box('metal', [0.05, 0.82, 1.5], [0.025, 1.94, 0], { color: '#5c6066' })
          k.box('paint', [0.03, 0.4, 0.56], [0.06, 2.05, -0.38], { color: TONE.offWhite })
          k.box('foil', [0.12, 0.34, 0.5], [0.09, 1.86, 0.4], { color: TONE.silver })
          k.box('metal', [0.1, 0.12, 0.2], [0.09, 2.2, 0.4], { color: TONE.darkGrey })
        }
        // Amber blanket bulging under each face.
        k.sphere('foil', 0.36, [-0.12, y0 + 0.02, 0], {
          color: TONE.amber,
          scale: [0.55, 0.62, 1.35],
          seg: 24,
        })
      })
    },
    Math.PI / 6
  )
  // Six legs from the corners.
  k.around(6, () => {
    footpad(k, 2.8, 0, 0.25)
    k.tube('metal', [2.8, 0.1, 0], [2.32, 1.0, 0], 0.045, { color: TONE.silver })
    k.tube('metal', [2.5, 0.72, 0], [1.72, 2.1, 0], 0.065, { color: '#4a4d52', seg: 14 })
    k.sides((s) => {
      k.tube('metal', [2.66, 0.44, 0], [1.42, y0 + 0.12, s * 0.38], 0.028, { color: TONE.steel })
    })
    k.box('metal', [0.14, 0.2, 0.18], [1.68, 2.1, 0], { color: TONE.darkGrey })
  })
  k.lathe(
    'metal',
    [
      [0.42, 0.42],
      [0.36, 0.56],
      [0.24, 0.74],
      [0.13, 0.92],
      [0.16, 1.05],
    ],
    [0, 0, 0],
    { color: TONE.titanium, seg: 40 }
  )

  // The reactor vessel: one bright cylinder.
  k.cyl('metal', 0.74, 0.8, 0.12, [0, y1 + 0.06, 0], { seg: 44, color: TONE.steel })
  bolts(k, 18, 0.72, y1 + 0.12, 0.025)
  k.cyl('metal', 0.56, 0.56, 2.05, [0, y1 + 1.14, 0], { seg: 56, color: TONE.silver })
  for (const y of [y1 + 0.35, y1 + 1.0, y1 + 1.65])
    k.torus('metal', 0.562, 0.012, [0, y, 0], { rot: [HALF, 0, 0], seg: 56, color: TONE.steel })
  k.cyl('metal', 0.6, 0.56, 0.1, [0, y1 + 2.2, 0], { seg: 48, color: TONE.titanium })
  // Flared white skirts between the vessel and the housing above it.
  k.around(
    4,
    () =>
      k.at([0.66, y1 + 2.16, 0], [0, 0, -0.42], () =>
        k.box('paint', [0.035, 0.62, 0.62], [0, 0, 0], { color: TONE.white })
      ),
    Math.PI / 4
  )

  // Truss tower, four black posts braced crosswise.
  const t = 0.84
  const yT = 6.35
  const posts: [number, number][] = [
    [t, t],
    [t, -t],
    [-t, -t],
    [-t, t],
  ]
  for (const [x, z] of posts) {
    k.beam('paint', [x, y1, z], [x, yT, z], 0.1, 0.1, { color: TONE.black })
    k.box('metal', [0.2, 0.05, 0.2], [x, y1 + 0.025, z], { color: TONE.steel })
  }
  const levels = [y1 + 0.05, y1 + 1.35, y1 + 2.55, yT - 0.06]
  posts.forEach(([x, z], i) => {
    const [u, v] = posts[(i + 1) % 4]
    for (const y of levels.slice(1))
      k.beam('paint', [x, y, z], [u, y, v], 0.065, 0.065, { color: '#222327' })
    for (let j = 0; j < 3; j++) {
      const up = (i + j) % 2 === 0
      k.beam(
        'paint',
        [up ? x : u, levels[j], up ? z : v],
        [up ? u : x, levels[j + 1], up ? v : z],
        0.05,
        0.05,
        { color: '#2a2b2f' }
      )
    }
  })

  // Converter housing: dark, wide at the top, narrowing to the vessel.
  k.plate(
    'paint',
    [
      [-0.42, y1 + 2.27],
      [0.42, y1 + 2.27],
      [0.74, y1 + 2.95],
      [0.74, yT - 0.15],
      [-0.74, yT - 0.15],
      [-0.74, y1 + 2.95],
    ],
    1.42,
    [0, 0, 0],
    { color: '#26272b', bevel: 0.03 }
  )
  for (const x of [1, -1])
    k.box('metal', [0.02, 0.5, 1.1], [x * 0.745, yT - 0.55, 0], { color: '#3a3c41' })
  for (const y of [0.18, -0.08])
    k.cyl('metal', 0.09, 0.09, 0.3, [0.8, yT - 0.5 + y, -0.25 - y * 0.6], {
      rot: TO_X,
      seg: 22,
      color: TONE.offWhite,
    })
  k.box('metal', [1.9, 0.06, 1.9], [0, yT + 0.02, 0], { color: '#2f3136' })

  // Radiator wings, flat, each on a boom with its feed pipe running up a post.
  const half = 6.5
  const wy = yT + 0.13
  k.sides((s) => {
    const z0 = 1.25
    const w = 3.5
    const len = (half - z0) / 4
    k.tube('metal', [0, wy, s * 0.6], [0, wy, s * (half - 0.03)], 0.055, {
      color: '#b9a98a',
      seg: 16,
    })
    k.box('metal', [0.26, 0.2, 0.3], [0, wy - 0.02, s * 0.92], { color: TONE.darkGrey })
    for (let i = 0; i < 4; i++)
      for (const x of [1, -1])
        k.box(
          'paint',
          [w / 2 - 0.05, 0.028, len - 0.02],
          [x * (w / 4 + 0.04), wy + 0.005, s * (z0 + len * (i + 0.5))],
          {
            color: shade(TONE.white, jitter(i * 2 + x + s) * 0.05),
            rot: [jitter(i + s) * 0.008, 0, x * -0.02],
          }
        )
    for (let i = 0; i <= 4; i++)
      k.box('metal', [w, 0.02, 0.035], [0, wy - 0.02, s * (z0 + len * i - (i === 4 ? 0.02 : 0))], {
        color: TONE.steel,
      })
    k.path(
      'metal',
      [
        [t + 0.1, y1 + 0.05, s * (t + 0.08)],
        [t + 0.1, 4, s * (t + 0.08)],
        [t + 0.1, yT - 0.25, s * (t + 0.08)],
        [t - 0.1, wy - 0.02, s * (t + 0.12)],
        [0.1, wy - 0.02, s * 1.0],
      ],
      0.04,
      { color: '#c6bba6', tight: 0.2, seg: 40 }
    )
  })

  // Small array standing above the tower, and the deck's dish.
  k.at([-0.3, yT + 0.05, -0.55], [0, 0.35, 0], () => {
    k.tube('metal', [0, 0, 0], [0, 0.42, 0], 0.035, { color: TONE.darkGrey })
    k.panel([1.15, 0.92], [0, 0.88, 0], {
      rot: [0, HALF, 0],
      color: cell,
      frame: '#3d0b0d',
      both: true,
    })
    k.panel([1.15, 0.92], [0, 1.83, 0], {
      rot: [0, HALF, 0],
      color: cell,
      frame: '#3d0b0d',
      both: true,
    })
  })
  k.tube('metal', [1.18, y1, 0.62], [1.18, y1 + 0.3, 0.62], 0.035, { color: TONE.darkGrey })
  k.dish('paint', 0.36, 0.1, [1.18, y1 + 0.42, 0.62], { rot: [0, 0, -1.05], color: TONE.white })

  controlUnit(k, 2.9, -5.1, 0.5, 2.2)
  groundCable(
    k,
    [
      [1.2, 1.55, -0.92],
      [1.55, 0.9, -1.25],
      [1.8, 0.08, -1.5],
      [2.05, 0.05, -2.0],
      [2.2, 0.34, -3.1],
      [2.3, 0.12, -3.9],
      [2.3, 0.08, -4.5],
      [2.45, 0.62, -4.9],
    ],
    TONE.yellow
  )
}

// NASA's Mini-Communications and Solar Tower: power storage from Honeybee Robotics, a
// roll-out solar array from Redwire, wireless charging from Yank Technologies (NASA,
// November 2026). Neither its height nor its look is published. It follows NASA's picture
// of a vertical solar array, scaled to 16 m: three tan legs, a telescoping mast whose
// upper sections are open gold lattice, and two violet blankets hung from lattice booms
// at its head. The antennas at the top, the battery and the charging plate are ours.
function minicast(k: Kit) {
  const tan = '#7b5526'
  const gold = '#c79a3e'
  const topY = 15.35
  // Legs: a deep tan box beam, then a thin dark strut, to a dished foot.
  k.around(
    3,
    () => {
      k.box('metal', [0.3, 0.2, 0.34], [0.5, 1.28, 0], { color: TONE.offWhite })
      k.at([0.56, 1.24, 0], [0, 0, -0.36], () => {
        k.plate(
          'paint',
          [
            [0, -0.18],
            [1.35, -0.1],
            [1.35, 0.1],
            [0, 0.14],
          ],
          0.16,
          [0, 0, 0],
          { color: tan }
        )
        for (const x of [0.02, 0.45, 0.9, 1.34])
          k.box('metal', [0.035, 0.31 - x * 0.07, 0.175], [x, -0.015, 0], { color: TONE.darkGrey })
        k.box('metal', [1.35, 0.03, 0.18], [0.68, 0.125, 0], {
          color: TONE.darkGrey,
          rot: [0, 0, -0.03],
        })
      })
      k.tube('metal', [1.78, 0.78, 0], [2.78, 0.16, 0], 0.045, { color: TONE.darkGrey })
      k.tube('metal', [0.62, 0.98, 0], [2.6, 0.24, 0], 0.022, { color: TONE.darkGrey, seg: 8 })
      footpad(k, 2.8, 0, 0.3, gold)
      k.cyl('metal', 0.05, 0.05, 0.26, [2.8, 0.17, 0], { seg: 14, color: TONE.offWhite })
    },
    Math.PI / 3
  )
  // Hub: white plate, levelling joint, avionics.
  prism(k, 'paint', ring(6, 0.66), 1.3, 1.42, { color: TONE.white, bevel: 0.015 })
  k.box('foil', [0.34, 0.26, 0.3], [0.32, 1.55, 0.34], { color: TONE.amber, chamfer: 0.025 })
  k.box('foil', [0.28, 0.22, 0.3], [0.1, 1.53, -0.42], { color: TONE.amber, chamfer: 0.025 })
  k.box('paint', [0.26, 0.18, 0.26], [-0.36, 1.51, 0.1], { color: TONE.offWhite })
  k.cyl('metal', 0.15, 0.19, 0.2, [0, 1.52, 0], { seg: 26, color: TONE.steel })
  k.sphere('metal', 0.15, [0, 1.68, 0], { color: TONE.offWhite })
  k.tube('metal', [0.42, 1.42, -0.2], [0.42, 2.1, -0.2], 0.01, { color: TONE.offWhite, seg: 8 })

  // Mast: a closed tan section, then lattice sections nesting upward.
  k.box('paint', [0.34, 0.3, 0.34], [0, 1.94, 0], { color: '#55585d' })
  k.box('paint', [0.3, 2.3, 0.3], [0, 3.2, 0], { color: tan })
  for (const x of [-0.13, 0.13])
    for (const z of [-0.13, 0.13])
      k.box('metal', [0.06, 2.34, 0.06], [x, 3.2, z], { color: TONE.steel })
  const lattice = (y0: number, y1: number, w: number) => {
    const c = w / 2
    for (const x of [-c, c])
      for (const z of [-c, c])
        k.box('metal', [0.034, y1 - y0, 0.034], [x, (y0 + y1) / 2, z], { color: TONE.offWhite })
    const n = Math.round((y1 - y0) / (w * 1.35))
    const s = (y1 - y0) / n
    for (let i = 0; i < n; i++) {
      const [a, b] = [y0 + i * s, y0 + (i + 1) * s]
      for (const q of [-c, c]) {
        k.tube('metal', [-c, a, q], [c, b, q], 0.0095, { color: gold, seg: 5 })
        k.tube('metal', [c, a, q], [-c, b, q], 0.0095, { color: gold, seg: 5 })
        k.tube('metal', [q, a, -c], [q, b, c], 0.0095, { color: gold, seg: 5 })
        k.tube('metal', [q, a, c], [q, b, -c], 0.0095, { color: gold, seg: 5 })
      }
    }
    k.box('paint', [w + 0.07, 0.22, w + 0.07], [0, y1 - 0.02, 0], { color: TONE.white })
  }
  k.box('paint', [0.36, 0.28, 0.36], [0, 4.42, 0], { color: TONE.white })
  lattice(4.5, 7.1, 0.26)
  lattice(7.1, 9.6, 0.225)
  lattice(9.6, 12.4, 0.19)
  lattice(12.4, topY, 0.155)

  // Two blankets. Each is a stack of cell strips between white battens, a little uneven.
  const bw = 2.66
  const rows = 8
  const top = topY - 0.3
  const rowH = 0.68
  const violet = [
    '#2c1296',
    '#1a0c7c',
    '#27108c',
    '#1c0d80',
    '#200e86',
    '#2a1294',
    '#190b76',
    '#34189c',
  ]
  k.sides((s) => {
    const zc = s * (0.36 + bw / 2)
    // Lattice boom the blanket unrolled from.
    k.box('paint', [0.06, 0.3, bw + 0.1], [-0.12, topY - 0.12, zc], { color: TONE.offWhite })
    for (const y of [topY + 0.05, topY - 0.28])
      for (const x of [-0.16, 0.14])
        k.box('metal', [0.035, 0.035, bw + 0.12], [x, y, zc], { color: gold })
    for (let i = 0; i < 8; i++) {
      const [a, b] = [zc + ((i / 8) * 2 - 1) * (bw / 2), zc + (((i + 1) / 8) * 2 - 1) * (bw / 2)]
      const up = i % 2 === 0
      k.tube(
        'metal',
        [0.14, up ? topY - 0.27 : topY + 0.04, a],
        [0.14, up ? topY + 0.04 : topY - 0.27, b],
        0.012,
        { color: gold, seg: 6 }
      )
    }
    k.cyl('metal', 0.075, 0.075, bw + 0.06, [0.0, topY - 0.2, zc], {
      rot: TO_Z,
      seg: 18,
      color: TONE.offWhite,
    })
    k.box('metal', [0.16, 0.14, 0.46], [0, topY - 0.1, s * 0.24], { color: TONE.steel })
    const sway = (y: number) => Math.sin(((top - y) / (rows * rowH)) * Math.PI) * 0.09
    for (let r = 0; r < rows; r++) {
      const [ya, yb] = [top - r * rowH, top - (r + 1) * rowH]
      const [xa, xb] = [sway(ya), sway(yb)]
      const tilt = Math.atan2(xa - xb, rowH)
      k.at([(xa + xb) / 2, (ya + yb) / 2, zc], [0, 0, -tilt], () => {
        k.box('paint', [0.008, rowH, bw], [-0.006, 0, 0], { color: '#6b4d22', chamfer: 0.001 })
        k.at([0, 0, 0], [0, HALF, 0], () => {
          const cols = [-0.5, -0.265, 0.27, 0.5]
          const h = rowH / 2 - 0.028
          for (let c = 0; c < 3; c++) {
            const [l, q] = [cols[c] * bw + 0.012, cols[c + 1] * bw - 0.012]
            k.trapezoid('cells', [l, h], [q, h], [q, -h], [l, -h], 0.0015, {
              color: shade(violet[(r + (s > 0 ? 0 : 3)) % 8], jitter(r * 3 + c + s) * 0.06),
            })
          }
        })
        k.box('metal', [0.022, 0.024, bw + 0.02], [0.002, -rowH / 2, 0], { color: TONE.offWhite })
      })
    }
    // Tension wires to the spreader bar at the bottom.
    const foot = top - rows * rowH
    for (let i = 0; i < 5; i++) {
      const z = zc + (i / 4 - 0.5) * (bw - 0.04)
      k.tube('metal', [0, foot, z], [0, foot - 0.38, z], 0.006, { color: TONE.offWhite, seg: 5 })
    }
    k.box('metal', [0.06, 0.06, bw + 0.22], [0, foot - 0.4, zc], { color: gold })
    k.tube('metal', [0, foot - 0.4, s * 0.36], [0, foot - 0.4, s * 0.1], 0.016, {
      color: TONE.steel,
    })
  })

  // Mast head: the communications payload.
  k.box('paint', [0.3, 0.24, 0.42], [0, topY + 0.17, 0], { color: TONE.white })
  k.box('metal', [0.32, 0.02, 0.44], [0, topY + 0.3, 0], { color: TONE.steel })
  for (const s of [1, -1])
    k.at([s * 0.17, topY + 0.18, 0], [0, 0, s * -0.12], () =>
      k.box('paint', [0.04, 0.3, 0.2], [0, 0, 0], { color: TONE.offWhite })
    )
  k.cyl('paint', 0.014, 0.02, 0.35, [0, topY + 0.475, 0.12], { seg: 12, color: TONE.offWhite })
  k.cyl('paint', 0.07, 0.08, 0.1, [0, topY + 0.36, -0.1], { seg: 22, color: TONE.white })

  // Battery at the foot, on skids, with a radiator lid.
  k.at([1.5, 0, 1.75], [0, 0.35, 0], () => {
    k.sides((s) => k.box('metal', [0.1, 0.1, 0.12], [0.36, 0.05, s * 0.42], { color: TONE.steel }))
    k.sides((s) => k.box('metal', [0.1, 0.1, 0.12], [-0.36, 0.05, s * 0.42], { color: TONE.steel }))
    k.box('paint', [0.9, 0.06, 1.1], [0, 0.12, 0], { color: TONE.darkGrey })
    k.box('foil', [0.82, 0.46, 1.02], [0, 0.38, 0], { color: TONE.gold, chamfer: 0.04 })
    k.box('paint', [0.02, 0.32, 0.72], [0.415, 0.38, 0], { color: TONE.white })
    finPlate(k, [0.86, 1.06], 0.05, 12, [0, 0.61, 0])
    for (const z of [-0.24, 0.24])
      k.torus('metal', 0.06, 0.01, [0.43, 0.42, z], { rot: [0, HALF, 0], seg: 20, arc: Math.PI })
    plug(k, [-0.41, 0.3, 0.2], [0, 0, HALF], 0.04)
    plug(k, [-0.41, 0.3, -0.2], [0, 0, HALF], 0.04)
  })
  // Wireless charging plate, tilted on a short stand for a rover to drive up to.
  k.at([2.35, 0, -1.55], [0, 0, 0], () => {
    k.box('metal', [0.7, 0.05, 0.8], [-0.1, 0.025, 0], { color: TONE.darkGrey })
    k.sides((s) => k.tube('metal', [-0.32, 0.05, s * 0.28], [-0.02, 0.52, s * 0.28], 0.025))
    k.at([0.08, 0.45, 0], [0, 0, -1.2], () => {
      k.box('paint', [0.78, 0.07, 0.86], [0, 0, 0], { color: TONE.offWhite, chamfer: 0.02 })
      k.cyl('paint', 0.33, 0.33, 0.02, [0, 0.042, 0], { seg: 44, color: TONE.darkGrey })
      for (const r of [0.29, 0.22, 0.15])
        k.torus('metal', r, 0.008, [0, 0.053, 0], {
          rot: [HALF, 0, 0],
          seg: 44,
          color: TONE.copper,
        })
    })
  })
  k.path(
    'rubber',
    [
      [0.4, 1.5, 0.2],
      [0.75, 1.0, 0.75],
      [0.85, 0.1, 1.2],
      [0.95, 0.04, 1.5],
      [1.05, 0.2, 1.75],
      [1.15, 0.3, 1.8],
    ],
    0.022
  )
  k.path(
    'rubber',
    [
      [1.05, 0.3, 1.45],
      [0.95, 0.06, 1.1],
      [1.2, 0.03, 0.3],
      [1.7, 0.03, -0.7],
      [1.92, 0.05, -1.4],
      [2.0, 0.06, -1.5],
    ],
    0.022,
    { color: TONE.offWhite }
  )
}

/** Three-legged mast base: feet at `r`, legs meeting the mast at `h`. */
function tripod(k: Kit, r: number, h: number, mast: number, turn = 0, color: string = TONE.steel) {
  k.around(
    3,
    () => {
      k.lathe(
        'metal',
        [
          [0.001, 0],
          [mast * 1.9, 0],
          [mast * 2.1, 0.012],
          [mast * 1.3, 0.024],
          [0.001, 0.03],
        ],
        [r, 0, 0],
        { color: TONE.darkGrey, seg: 24 }
      )
      k.sphere('metal', mast * 0.62, [r, 0.04, 0], { color: TONE.steel, seg: 14 })
      k.tube('metal', [r, 0.04, 0], [mast * 1.3, h, 0], mast * 0.5, { color, seg: 12 })
      k.tube('metal', [r * 0.52, h * 0.5, 0], [mast, h * 0.24, 0], mast * 0.28, {
        color: TONE.darkGrey,
        seg: 8,
      })
      k.box('metal', [mast * 1.6, mast * 1.7, mast * 1.1], [mast * 1.35, h, 0], {
        color: TONE.darkGrey,
      })
    },
    turn
  )
  k.cyl('metal', mast * 1.35, mast * 1.35, mast * 2.4, [0, h, 0], { seg: 24, color: TONE.darkGrey })
  k.cyl('metal', mast * 1.25, mast * 1.25, mast * 1.4, [0, h * 0.24, 0], {
    seg: 24,
    color: TONE.darkGrey,
  })
}

// Nokia's Lunar Surface Communications System, first run on the Moon in 2025. Its base
// station is a single box "about the size of a small pizza box", fixed at 14 thermally
// isolated points inside a lander's upper panel, with its antennas apart from it (Nokia
// Bell Labs). It has only flown on a lander: here the box, 0.35 x 0.35 x 0.08 m, is hung
// on a plain 2.5 m mast so it can be seen for what it is. The mast and the antennas'
// shapes are ours.
function nokiaLte(k: Kit) {
  tripod(k, 0.68, 0.95, 0.032, 0.5)
  k.cyl('metal', 0.032, 0.032, 1.36, [0, 0.73, 0], { seg: 24, color: TONE.offWhite })
  k.cyl('metal', 0.025, 0.025, 0.86, [0, 1.8, 0], { seg: 24, color: TONE.white })
  k.cyl('metal', 0.04, 0.04, 0.07, [0, 1.39, 0], { seg: 24, color: TONE.darkGrey })

  // The box, on a carbon-composite panel as it was carried.
  const y = 1.34
  k.at([0.1, y, 0], [0, 0, 0], () => {
    k.box('paint', [0.016, 0.46, 0.46], [-0.02, 0, 0], { color: '#141518', chamfer: 0.003 })
    for (const dy of [-0.12, 0.12]) {
      k.box('metal', [0.07, 0.05, 0.1], [-0.06, dy, 0], { color: TONE.steel })
      k.torus('metal', 0.037, 0.009, [-0.1, dy, 0], { rot: [HALF, 0, 0], seg: 22 })
    }
    k.box('metal', [0.052, 0.35, 0.35], [0.02, 0, 0], { color: GREEN_GREY, chamfer: 0.004 })
    // Its 14 mounts: four on each side, three along top and bottom.
    const mount = (dy: number, dz: number) => {
      k.box('paint', [0.012, 0.026, 0.026], [-0.004, dy, dz], { color: '#cfc9b4' })
      k.cyl('metal', 0.0065, 0.0065, 0.008, [0.005, dy, dz], { rot: TO_X, seg: 6 })
    }
    k.sides((s) => {
      for (let i = 0; i < 4; i++) mount(-0.135 + i * 0.09, s * 0.187)
      for (let i = 0; i < 3; i++) mount(s * 0.187, -0.1 + i * 0.1)
    })
    finPlate(k, [0.33, 0.33], 0.024, 17, [0.046, 0, 0], TO_X)
    // Connector row along the bottom edge.
    for (let i = 0; i < 5; i++)
      plug(k, [0.02, -0.175, -0.13 + i * 0.065], [Math.PI, 0, 0], i < 2 ? 0.013 : 0.009)
  })
  // Coax up to the antennas, power down the mast.
  for (const s of [1, -1])
    k.path(
      'rubber',
      [
        [0.12, y - 0.2, s * 0.065],
        [0.11, y - 0.25, s * 0.1],
        [0.05, y - 0.22, s * 0.22],
        [0.015, y + 0.05, s * 0.255],
        [0.01, y + 0.3, s * 0.16],
        [0.0, 1.8, s * 0.036],
        [0.0, 2.02, s * 0.036],
        [0.01, 2.1, s * 0.13],
        [0.02, 2.1, s * 0.2],
      ],
      0.0055,
      { color: TONE.darkGrey, seg: 90 }
    )
  k.path(
    'rubber',
    [
      [0.12, y - 0.21, 0],
      [0.1, y - 0.3, 0.01],
      [0.045, 0.9, 0.01],
      [0.045, 0.3, 0.01],
      [0.08, 0.04, 0.04],
      [0.24, 0.012, 0.12],
      [0.42, 0.012, 0.1],
    ],
    0.008,
    { color: TONE.black, seg: 80 }
  )
  k.box('metal', [0.11, 0.06, 0.09], [0.46, 0.03, 0.1], { color: TONE.steel })
  // Crossarm: a pair of flat panel antennas, with a whip above each.
  k.box('metal', [0.035, 0.035, 0.56], [0, 2.13, 0], { color: TONE.steel })
  k.sides((s) => {
    k.at([0.03, 2.13, s * 0.25], [0, s * -0.35, 0], () => {
      k.box('paint', [0.04, 0.34, 0.15], [0.035, 0, 0], { color: TONE.white, chamfer: 0.012 })
      for (const y of [-0.16, 0.16])
        k.box('paint', [0.043, 0.026, 0.153], [0.035, y, 0], { color: '#6d7074', chamfer: 0.008 })
      k.box('metal', [0.03, 0.2, 0.06], [0.004, 0, 0], { color: TONE.darkGrey })
    })
    k.cyl('metal', 0.012, 0.014, 0.05, [0, 2.17, s * 0.13], { seg: 14, color: TONE.darkGrey })
    k.cyl('paint', 0.0075, 0.0105, 0.31, [0, 2.345, s * 0.13], { seg: 12, color: TONE.offWhite })
  })
  k.cyl('metal', 0.034, 0.034, 0.05, [0, 2.23, 0], { seg: 20, color: TONE.darkGrey })
}

// Ground terminal for Intuitive Machines' Near Space Network relay. NO DESIGN IS
// PUBLISHED: what IM flies is the satellites. Drawn as the plainest unit that would do
// the job, 2.7 m tall: blanketed electronics on a landing pallet with one steerable dish.
function imTerminal(k: Kit) {
  // Pallet of box beams on four screw feet.
  k.sides((s) => {
    k.box('metal', [1.66, 0.09, 0.09], [0, 0.17, s * 0.46], { color: TONE.steel })
    for (const x of [-0.7, 0.7]) {
      k.cyl('metal', 0.022, 0.022, 0.17, [x, 0.09, s * 0.46], { seg: 14 })
      k.cyl('metal', 0.08, 0.1, 0.03, [x, 0.015, s * 0.46], { seg: 26, color: TONE.darkGrey })
    }
  })
  for (const x of [-0.7, -0.23, 0.23, 0.7])
    k.box('metal', [0.08, 0.07, 0.92], [x, 0.17, 0], { color: TONE.steel })
  k.box('paint', [1.6, 0.025, 1.0], [0, 0.225, 0], { color: TONE.offWhite })

  // Electronics, blanketed, with a white radiator on the front and one on the side.
  const y0 = 0.24
  const y1 = 0.92
  k.box('foil', [1.34, y1 - y0, 0.84], [-0.05, (y0 + y1) / 2, 0], {
    color: TONE.silver,
    chamfer: 0.045,
  })
  for (const x of [-0.38, 0.28])
    k.box('foil', [0.045, y1 - y0 + 0.012, 0.852], [x, (y0 + y1) / 2, 0], {
      color: TONE.gold,
      chamfer: 0.04,
    })
  k.box('metal', [0.022, 0.5, 0.66], [0.628, 0.57, 0], { color: TONE.steel })
  k.box('paint', [0.02, 0.45, 0.61], [0.64, 0.57, 0], { color: TONE.white })
  for (const z of [-0.2, 0, 0.2])
    k.box('metal', [0.006, 0.45, 0.008], [0.652, 0.57, z], { color: TONE.grey })
  k.sides((s) => {
    k.box('metal', [0.5, 0.3, 0.02], [-0.05, 0.56, s * 0.425], { color: '#4a4d52' })
    for (let i = 0; i < 4; i++) plug(k, [-0.23 + i * 0.12, 0.6, s * 0.434], [s * HALF, 0, 0], 0.022)
    // Handrail along the lid.
    k.path(
      'metal',
      [
        [-0.62, y1 - 0.02, s * 0.36],
        [-0.62, y1 + 0.07, s * 0.36],
        [-0.55, y1 + 0.09, s * 0.36],
        [0.45, y1 + 0.09, s * 0.36],
        [0.52, y1 + 0.07, s * 0.36],
        [0.52, y1 - 0.02, s * 0.36],
      ],
      0.013,
      { color: TONE.yellow, tight: 0.1, seg: 50 }
    )
  })
  k.box('metal', [0.62, 0.025, 0.62], [-0.18, y1 + 0.01, 0], { color: TONE.steel })

  // Pedestal and yoke, then the dish, aimed up and to the front.
  k.lathe(
    'metal',
    [
      [0.2, 0],
      [0.2, 0.03],
      [0.13, 0.06],
      [0.115, 0.36],
      [0.15, 0.38],
      [0.15, 0.46],
      [0.001, 0.46],
    ],
    [-0.18, y1 + 0.02, 0],
    { color: TONE.offWhite }
  )
  k.at([-0.18, y1 + 0.02, 0], [0, 0, 0], () => bolts(k, 10, 0.175, 0.03, 0.011))
  const ey = 1.7
  k.sides((s) => {
    k.plate(
      'metal',
      [
        [-0.12, 1.38],
        [0.12, 1.38],
        [0.07, ey + 0.06],
        [-0.07, ey + 0.06],
      ],
      0.035,
      [-0.18, 0, s * 0.17],
      { color: TONE.steel }
    )
    k.cyl('metal', 0.06, 0.06, 0.09, [-0.18, ey, s * 0.2], {
      rot: TO_Z,
      seg: 24,
      color: TONE.darkGrey,
    })
  })
  k.box('metal', [0.26, 0.05, 0.38], [-0.18, 1.385, 0], { color: TONE.steel })
  k.at([-0.18, ey, 0], [0, 0, -0.98], () => {
    k.box('metal', [0.2, 0.2, 0.28], [0, 0, 0], { color: TONE.darkGrey })
    k.cyl('metal', 0.12, 0.07, 0.14, [0, 0.16, 0], { seg: 26, color: TONE.steel })
    k.dish('paint', 0.88, 0.26, [0, 0.215, 0], { color: TONE.offWhite, back: '#a9aba8' })
    // Joints between the dish's petals.
    k.around(12, () =>
      k.path(
        'paint',
        [0.08, 0.3, 0.5, 0.7, 0.87].map((r): V3 => [r, 0.226 + (r / 0.88) ** 2 * 0.26, 0]),
        0.0035,
        { color: '#6d7074', seg: 8 }
      )
    )
    k.around(8, () =>
      k.path(
        'paint',
        [0.1, 0.28, 0.46, 0.64, 0.84].map((r): V3 => [r, 0.193 + (r / 0.88) ** 2 * 0.26, 0]),
        0.018,
        { color: TONE.offWhite, seg: 12 }
      )
    )
    k.torus('paint', 0.46, 0.016, [0, 0.262, 0], { rot: [HALF, 0, 0], color: TONE.offWhite })
    k.box('paint', [0.18, 0.12, 0.16], [-0.2, 0.05, 0], { color: TONE.offWhite })
  })
  k.path(
    'rubber',
    [
      [-0.32, ey - 0.02, 0.06],
      [-0.5, 1.45, 0.1],
      [-0.5, 1.15, 0.12],
      [-0.4, y1 + 0.03, 0.14],
    ],
    0.018
  )
  // Omni antennas at the corner of the lid, and the power lead to the ground.
  k.box('paint', [0.16, 0.12, 0.2], [-0.6, y1 + 0.06, -0.2], { color: TONE.offWhite })
  k.cyl('paint', 0.014, 0.018, 0.62, [-0.62, y1 + 0.43, -0.2], { seg: 12, color: TONE.offWhite })
  k.path(
    'rubber',
    [
      [-0.11, 0.6, 0.47],
      [-0.1, 0.5, 0.58],
      [-0.05, 0.1, 0.62],
      [0.1, 0.025, 0.66],
      [0.5, 0.022, 0.72],
      [0.85, 0.022, 0.6],
    ],
    0.02
  )
}

// User terminal for ESA's Lunar Pathfinder relay, which serves customers over S-band and
// UHF. NO DESIGN IS PUBLISHED for a ground unit. Drawn 2.6 m tall as a light mast with a
// helix for each band, a radio box and the solar panel that runs it.
function pathfinderTerminal(k: Kit) {
  tripod(k, 0.78, 0.92, 0.036, Math.PI / 3)
  k.cyl('metal', 0.036, 0.036, 1.5, [0, 0.79, 0], { seg: 24, color: TONE.offWhite })
  k.cyl('metal', 0.028, 0.028, 0.62, [0, 1.82, 0], { seg: 24, color: TONE.white })
  k.cyl('metal', 0.046, 0.046, 0.08, [0, 1.54, 0], { seg: 24, color: TONE.darkGrey })

  // Solar panel clamped to the front of the mast, upright because the sun is low.
  k.at([0.1, 1.12, 0], [0, 0, -0.14], () => {
    k.panel([0.86, 0.72], [0.02, 0, 0], {
      rot: [0, HALF, 0],
      color: ARRAY_BLUE,
      back: TONE.offWhite,
      t: 0.022,
    })
    for (const y of [-0.2, 0.2]) {
      k.box('metal', [0.02, 0.035, 0.7], [-0.004, y, 0], { color: TONE.steel })
      k.tube('metal', [0, y, 0], [-0.1, y * 0.95, 0], 0.014, { color: TONE.darkGrey })
    }
  })

  // Radio box on the mast behind the panel, finned.
  k.box('paint', [0.18, 0.34, 0.28], [-0.14, 1.06, 0], { color: TONE.offWhite })
  finPlate(k, [0.32, 0.26], 0.028, 10, [-0.23, 1.06, 0], [0, 0, HALF])
  for (const z of [-0.07, 0, 0.07]) plug(k, [-0.14, 0.89, z], [Math.PI, 0, 0], 0.014)

  // Head: a wide UHF helix and a slim S-band one, side by side on a tilted plate.
  k.box('metal', [0.05, 0.05, 0.5], [0, 2.1, 0], { color: TONE.steel })
  const helix = (z: number, r: number, h: number, turns: number, wire: number) =>
    k.at([0, 2.13, z], [0, 0, -0.2], () => {
      k.cyl('metal', r * 1.9, r * 1.9, 0.012, [0, 0.03, 0], { seg: 36, color: TONE.aluminium })
      k.cyl('metal', r * 0.7, r * 0.8, 0.04, [0, 0.01, 0], { seg: 18, color: TONE.darkGrey })
      k.cyl('paint', r * 0.22, r * 0.22, h, [0, 0.036 + h / 2, 0], { seg: 12, color: TONE.white })
      const pts: V3[] = []
      const n = turns * 10
      for (let i = 0; i <= n; i++) {
        const a = (i / 10) * Math.PI * 2
        pts.push([Math.cos(a) * r, 0.04 + (i / n) * h * 0.96, Math.sin(a) * r])
      }
      k.path('metal', pts, wire, { color: TONE.copper, seg: n * 2 })
      for (let i = 0; i < 4; i++)
        k.box('paint', [r * 2, 0.008, 0.008], [0, 0.07 + (i / 3) * h * 0.8, 0], {
          rot: [0, i * 0.8, 0],
          color: TONE.white,
        })
    })
  helix(0.2, 0.068, 0.42, 5, 0.0055)
  helix(-0.2, 0.036, 0.3, 7, 0.004)
  k.path(
    'rubber',
    [
      [-0.14, 0.86, 0.07],
      [-0.14, 0.8, 0.09],
      [-0.03, 0.82, 0.05],
      [-0.035, 1.4, 0.03],
      [-0.03, 2.0, 0.03],
      [-0.03, 2.09, 0.16],
      [-0.01, 2.13, 0.2],
    ],
    0.007,
    { color: TONE.darkGrey, seg: 80 }
  )
  k.path(
    'rubber',
    [
      [-0.14, 0.86, -0.07],
      [-0.12, 0.78, -0.08],
      [-0.03, 0.85, -0.045],
      [-0.035, 1.4, -0.03],
      [-0.03, 2.0, -0.03],
      [-0.03, 2.09, -0.16],
      [-0.01, 2.13, -0.2],
    ],
    0.007,
    { color: TONE.darkGrey, seg: 80 }
  )
  // Battery on the ground between the legs.
  k.box('foil', [0.3, 0.2, 0.36], [-0.32, 0.13, 0], { color: TONE.gold, chamfer: 0.02 })
  k.box('metal', [0.34, 0.03, 0.4], [-0.32, 0.018, 0], { color: TONE.darkGrey })
  k.path(
    'rubber',
    [
      [-0.14, 0.86, 0],
      [-0.15, 0.7, 0.01],
      [-0.2, 0.45, 0.02],
      [-0.27, 0.3, 0.02],
      [-0.28, 0.22, 0.02],
    ],
    0.009
  )
}

// Receiver for Crescent Space's Parsec network. NO DESIGN IS PUBLISHED. Drawn as a sealed
// equipment case 1.2 m tall over all, with a fixed antenna that only has to see the sky
// and a small panel propped to face a sun that never climbs.
function parsecTerminal(k: Kit) {
  const y0 = 0.13
  const y1 = 0.53
  const W = 0.5
  const L = 0.78
  for (const x of [-0.19, 0.19])
    k.sides((s) => {
      k.cyl('metal', 0.018, 0.018, 0.12, [x, 0.08, s * 0.31], { seg: 14 })
      k.cyl('metal', 0.045, 0.055, 0.025, [x, 0.0125, s * 0.31], { seg: 24, color: TONE.darkGrey })
    })
  // The case: a tray, ribbed walls, a clamped lid.
  k.box('paint', [W, y1 - y0 - 0.06, L], [0, (y0 + y1) / 2 - 0.03, 0], {
    color: TONE.offWhite,
    chamfer: 0.02,
  })
  k.box('paint', [W + 0.02, 0.07, L + 0.02], [0, y1 - 0.035, 0], {
    color: TONE.white,
    chamfer: 0.018,
  })
  k.box('rubber', [W + 0.008, 0.01, L + 0.008], [0, y1 - 0.075, 0])
  for (const z of [-0.3, -0.1, 0.1, 0.3]) {
    k.box('metal', [0.014, 0.05, 0.045], [W / 2 + 0.012, y1 - 0.075, z], { color: TONE.steel })
    k.cyl('metal', 0.007, 0.007, 0.05, [W / 2 + 0.02, y1 - 0.055, z], { rot: TO_Z, seg: 10 })
    k.cyl('metal', 0.012, 0.012, 0.07, [-W / 2 - 0.008, y1 - 0.075, z], { rot: TO_Z, seg: 14 })
  }
  // Front: connector plate and a radiator beside it.
  k.box('metal', [0.012, 0.19, 0.3], [W / 2 + 0.003, 0.29, -0.19], { color: '#4a4d52' })
  for (let i = 0; i < 4; i++) plug(k, [W / 2 + 0.008, 0.33, -0.3 + i * 0.072], TO_X, 0.014)
  for (let i = 0; i < 3; i++) plug(k, [W / 2 + 0.008, 0.25, -0.28 + i * 0.085], TO_X, 0.019)
  finPlate(k, [0.21, 0.32], 0.022, 13, [W / 2, 0.29, 0.18], TO_X)
  k.sides((s) => {
    k.path(
      'metal',
      [
        [-0.08, 0.36, s * (L / 2)],
        [-0.08, 0.36, s * (L / 2 + 0.045)],
        [0.08, 0.36, s * (L / 2 + 0.045)],
        [0.08, 0.36, s * (L / 2)],
      ],
      0.009,
      { color: TONE.darkGrey, tight: 0.05, seg: 30 }
    )
    k.box('foil', [0.34, 0.12, 0.012], [0, 0.23, s * (L / 2 + 0.002)], { color: TONE.gold })
  })
  // Solar panel standing at the back of the lid on two stays.
  k.at([-0.13, y1 + 0.02, 0.0], [0, 0, 0.3], () => {
    k.panel([0.74, 0.62], [0, 0.35, 0], {
      rot: [0, HALF, 0],
      color: ARRAY_BLUE,
      back: TONE.offWhite,
      t: 0.018,
    })
    k.box('metal', [0.02, 0.03, 0.66], [-0.014, 0.12, 0], { color: TONE.steel })
  })
  k.sides((s) => {
    k.box('metal', [0.07, 0.04, 0.05], [-0.13, y1 + 0.016, s * 0.27], { color: TONE.darkGrey })
    k.tube('metal', [0.02, y1, s * 0.3], [-0.222, y1 + 0.35, s * 0.3], 0.008, { color: TONE.steel })
  })
  // Antenna: a choke-ring patch under a low dome, and a whip for the surface link.
  k.cyl('metal', 0.04, 0.05, 0.05, [0.12, y1 + 0.02, -0.17], { seg: 22, color: TONE.darkGrey })
  k.cyl('metal', 0.115, 0.115, 0.016, [0.12, y1 + 0.052, -0.17], { seg: 40, color: TONE.aluminium })
  for (const r of [0.108, 0.092])
    k.cyl('metal', r, r, 0.024, [0.12, y1 + 0.066, -0.17], {
      seg: 40,
      open: true,
      color: TONE.steel,
    })
  k.sphere('paint', 0.076, [0.12, y1 + 0.06, -0.17], {
    top: HALF,
    scale: [1, 0.7, 1],
    color: TONE.white,
  })
  k.box('metal', [0.05, 0.03, 0.05], [0.14, y1 + 0.013, 0.24], { color: TONE.steel })
  k.cyl('paint', 0.006, 0.01, 0.36, [0.14, y1 + 0.2, 0.24], { seg: 10, color: TONE.offWhite })
  k.path(
    'rubber',
    [
      [W / 2 + 0.05, 0.25, -0.11],
      [W / 2 + 0.09, 0.2, -0.1],
      [W / 2 + 0.1, 0.04, -0.06],
      [W / 2 + 0.12, 0.012, 0.06],
      [W / 2 + 0.08, 0.012, 0.26],
    ],
    0.011
  )
}

// Solstar's lunar Wi-Fi point, adapted from its Space Communicator flight unit. NO SURFACE
// DESIGN IS PUBLISHED. Drawn as an access point on a light mast with its own panel and
// battery, and two staked repeaters that carry the signal along the ground, 5 m apart.
function solstarWifi(k: Kit) {
  tripod(k, 0.66, 0.98, 0.034, Math.PI / 3)
  k.cyl('metal', 0.034, 0.034, 1.6, [0, 0.84, 0], { seg: 24, color: TONE.offWhite })
  k.cyl('metal', 0.027, 0.027, 0.98, [0, 2.05, 0], { seg: 24, color: TONE.white })
  k.cyl('metal', 0.044, 0.044, 0.08, [0, 1.64, 0], { seg: 24, color: TONE.darkGrey })

  // The access point: a milled case with cooling ribs, four antennas on its shoulders.
  const y = 2.18
  k.at([0.1, y, 0], [0, 0, 0], () => {
    k.box('metal', [0.05, 0.16, 0.12], [-0.055, 0, 0], { color: TONE.darkGrey })
    for (const dy of [-0.06, 0.06])
      k.torus('metal', 0.034, 0.009, [-0.1, dy, 0], { rot: [HALF, 0, 0], seg: 22 })
    k.box('paint', [0.13, 0.32, 0.42], [0.03, 0, 0], { color: TONE.offWhite, chamfer: 0.012 })
    finPlate(k, [0.28, 0.38], 0.03, 14, [0.094, 0, 0], TO_X)
    for (let i = 0; i < 4; i++)
      plug(k, [0.03, -0.16, -0.14 + i * 0.09], [Math.PI, 0, 0], i ? 0.011 : 0.016)
    k.sides((s) => {
      for (const x of [-0.005, 0.06])
        k.at([x, 0.15, s * 0.17], [s * 0.28, 0, x > 0.03 ? -0.12 : 0.12], () => {
          k.cyl('metal', 0.011, 0.013, 0.04, [0, 0.02, 0], { seg: 12, color: TONE.darkGrey })
          k.cyl('rubber', 0.0085, 0.0105, 0.24, [0, 0.155, 0], { seg: 12, color: TONE.black })
        })
    })
  })
  // Mast-head antenna that sees all round.
  k.cyl('metal', 0.05, 0.06, 0.03, [0, 2.545, 0], { seg: 26, color: TONE.darkGrey })
  k.cyl('paint', 0.05, 0.055, 0.13, [0, 2.62, 0], { seg: 26, color: TONE.white })
  k.sphere('paint', 0.05, [0, 2.685, 0], { top: HALF, scale: [1, 0.4, 1], color: TONE.white })

  // Panel on the mast, battery at its foot.
  k.at([0.09, 1.32, 0], [0, 0, -0.12], () => {
    k.panel([0.94, 0.62], [0.02, 0, 0], {
      rot: [0, HALF, 0],
      color: ARRAY_BLUE,
      back: TONE.offWhite,
      t: 0.022,
    })
    for (const dy of [-0.18, 0.18]) {
      k.box('metal', [0.02, 0.035, 0.78], [-0.004, dy, 0], { color: TONE.steel })
      k.tube('metal', [0, dy, 0], [-0.09, dy * 0.96, 0], 0.014, { color: TONE.darkGrey })
    }
  })
  k.box('metal', [0.36, 0.03, 0.46], [0.42, 0.03, 0.02], { color: TONE.darkGrey })
  k.box('paint', [0.32, 0.24, 0.42], [0.42, 0.165, 0.02], { color: TONE.offWhite, chamfer: 0.014 })
  k.box('metal', [0.33, 0.02, 0.43], [0.42, 0.29, 0.02], { color: TONE.steel })
  for (const z of [-0.1, 0.02, 0.14]) plug(k, [0.58, 0.17, z], TO_X, 0.015)
  k.path(
    'rubber',
    [
      [0.13, y - 0.2, -0.14],
      [0.12, y - 0.28, -0.12],
      [0.05, y - 0.32, -0.04],
      [0.045, 1.2, -0.03],
      [0.045, 0.5, -0.03],
      [0.1, 0.32, -0.03],
      [0.28, 0.31, 0],
    ],
    0.008,
    { seg: 90 }
  )

  // Two repeaters: a stake, a small radio, a panel the size of a tray.
  k.sides((s) =>
    k.at([s * 0.35, 0, s * 2.28], [0, s * -0.15, 0], () => {
      tripod(k, 0.17, 0.3, 0.014, s > 0 ? 0 : 1)
      k.cyl('metal', 0.014, 0.014, 0.98, [0, 0.51, 0], { seg: 16, color: TONE.offWhite })
      k.at([0.045, 0.62, 0], [0, 0, -0.14], () => {
        k.panel([0.36, 0.28], [0.012, 0, 0], {
          rot: [0, HALF, 0],
          color: ARRAY_BLUE,
          back: TONE.offWhite,
          t: 0.014,
        })
        k.box('metal', [0.05, 0.03, 0.05], [-0.018, 0, 0], { color: TONE.darkGrey })
      })
      k.box('paint', [0.07, 0.15, 0.14], [0.05, 0.9, 0], { color: TONE.offWhite, chamfer: 0.008 })
      finPlate(k, [0.13, 0.12], 0.012, 8, [0.085, 0.9, 0], TO_X)
      k.box('metal', [0.03, 0.05, 0.04], [0.012, 0.9, 0], { color: TONE.darkGrey })
      for (const q of [1, -1])
        k.cyl('rubber', 0.005, 0.0065, 0.19, [0.05, 1.065, q * 0.045], { seg: 10 })
    })
  )
}

// Zeno's Survive-the-Night package: a 5 W americium-241 heater with its own structure,
// radio, power, data and thermal systems, riding on a Firefly Blue Ghost no earlier than 2028
// (World Nuclear News, August 2026). NO DESIGN IS PUBLISHED. Drawn as an insulated box on
// standoffs, the heater under a domed cap on its lid, a radio mast beside it. 0.7 m long.
function nightPackage(k: Kit) {
  const y0 = 0.09
  const y1 = 0.43
  for (const x of [-0.18, 0.18])
    k.sides((s) => {
      k.cyl('metal', 0.014, 0.014, y0, [x, y0 / 2, s * 0.27], { seg: 14, color: TONE.steel })
      k.cyl('metal', 0.034, 0.042, 0.016, [x, 0.008, s * 0.27], { seg: 20, color: TONE.darkGrey })
    })
  // Box: a tray, a blanketed body, a clamped lid.
  k.box('metal', [0.48, 0.025, 0.7], [0, y0 + 0.012, 0], { color: TONE.steel })
  k.box('foil', [0.44, y1 - y0 - 0.05, 0.66], [0, (y0 + y1) / 2, 0], {
    color: TONE.gold,
    chamfer: 0.02,
  })
  k.box('paint', [0.47, 0.035, 0.69], [0, y1, 0], { color: TONE.white, chamfer: 0.01 })
  for (const z of [-0.24, 0, 0.24])
    k.sides((s) => k.box('metal', [0.012, 0.05, 0.04], [s * 0.238, y1 - 0.02, z], { color: TONE.steel }))
  // The heater, in its own can so it can go in last.
  k.cyl('metal', 0.115, 0.125, 0.03, [0, y1 + 0.03, 0.17], { seg: 36, color: TONE.darkGrey })
  k.cyl('metal', 0.088, 0.088, 0.1, [0, y1 + 0.09, 0.17], { seg: 36, color: TONE.aluminium })
  k.sphere('metal', 0.088, [0, y1 + 0.14, 0.17], {
    top: HALF,
    scale: [1, 0.45, 1],
    color: TONE.aluminium,
  })
  for (const a of ring(8, 0.104))
    k.cyl('metal', 0.007, 0.007, 0.014, [a[0], y1 + 0.05, 0.17 + a[1]], { seg: 6, color: TONE.steel })
  // Connector plate on the front.
  k.box('metal', [0.012, 0.15, 0.26], [0.224, 0.27, 0.12], { color: '#4a4d52' })
  for (const z of [0.04, 0.12, 0.2]) plug(k, [0.23, 0.27, z], TO_X, 0.016)
  // Radio: a short mast with a patch antenna, and a whip.
  k.cyl('metal', 0.03, 0.036, 0.03, [0, y1 + 0.03, -0.22], { seg: 20, color: TONE.darkGrey })
  k.cyl('metal', 0.012, 0.014, 0.36, [0, y1 + 0.21, -0.22], { seg: 16, color: TONE.offWhite })
  k.cyl('metal', 0.07, 0.07, 0.012, [0, y1 + 0.395, -0.22], { seg: 32, color: TONE.aluminium })
  k.cyl('paint', 0.052, 0.056, 0.03, [0, y1 + 0.415, -0.22], { seg: 32, color: TONE.white })
  k.cyl('paint', 0.005, 0.008, 0.5, [-0.14, y1 + 0.27, -0.28], { seg: 10, color: TONE.offWhite })
}

export const POWER: Record<string, { build: (k: Kit) => void; sizeM: number }> = {
  'zeno-harmonia': { build: benchClean(harmonia), sizeM: 1.1 },
  'zeno-survive-the-night': { build: benchClean(nightPackage), sizeM: 0.96 },
  'astrobotic-nite': { build: benchClean(nite), sizeM: 1.0 },
  'venturi-lunar-battery': { build: benchClean(venturiPack, 0.1), sizeM: 0.8 },
  'perpetual-atomics-endure': { build: benchClean(endure, 0.06), sizeM: 0.15 },
  'cnnc-lunar-rtg': { build: benchClean(changeRtg, 0.12), sizeM: 0.23 },
  'rosatom-lunar-rtg': { build: benchClean(lunaRtg, 0.12), sizeM: 0.26 },
  'isro-barc-rhu': { build: benchClean(barcRhu, 0.08), sizeM: 0.12 },
  'lockheed-fission-surface-power': { build: lockheedFsp, sizeM: 19 },
  'westinghouse-fission-surface-power': { build: westinghouseFsp, sizeM: 17.1 },
  'ix-fission-surface-power': { build: ixFsp, sizeM: 13.5 },
  'nasa-minicast': { build: minicast, sizeM: 16 },
  'nokia-lunar-lte': { build: nokiaLte, sizeM: 2.5 },
  'im-near-space-network': { build: imTerminal, sizeM: 2.7 },
  'esa-lunar-pathfinder': { build: pathfinderTerminal, sizeM: 2.6 },
  'crescent-parsec': { build: parsecTerminal, sizeM: 1.2 },
  'solstar-lunar-wifi': { build: solstarWifi, sizeM: 5 },
}
