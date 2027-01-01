// Scout rovers, each to its operator's published design. Real metres, +X forward.
import { Kit, TONE, type V3 } from '../hardwareKit'

// VIPER, NASA's ice rover. 1.7 x 1.7 m and 2.5 m tall, wheels 50 cm by 20 cm with 24
// grousers (NASA; Planetary Science Journal, 2025). The rest is read off NASA's own
// render and its test photographs: a body as wide as its wheels that narrows toward the
// top, solar cells over three whole sides, crinkled silver blanket on the fourth where
// the drill and the front lamps are, and a white mast with a stereo pair, two lamps and
// a flat antenna that turns to face Earth.
export function viper(k: Kit) {
  const base = 0.62
  const top = 1.32
  const b = 0.79 // half width at the foot of the body
  const t = 0.68 // and at its top
  const lean = Math.atan((b - t) / (top - base))
  const h = Math.hypot(b - t, top - base)
  const mid = (base + top) / 2
  const m = (b + t) / 2

  // The box behind the panels, and the white deck it carries.
  k.plate(
    'foil',
    [
      [-t + 0.02, top],
      [-b + 0.03, base],
      [b - 0.03, base],
      [t - 0.02, top],
    ],
    2 * t - 0.04,
    [0, 0, 0],
    {
      color: TONE.silver,
      bevel: 0.01,
    }
  )
  k.box('paint', [2 * t + 0.03, 0.03, 2 * t + 0.03], [0, top + 0.005, 0])
  k.box('paint', [0.62, 0.05, 0.5], [-0.24, top + 0.045, 0.2], { color: TONE.offWhite })

  // Three sides of cells: left, right and back. The back one carries two round ports.
  const array = (turn: number, pos: V3) =>
    k.at(pos, [0, turn, 0], () =>
      k.at([0, 0, 0], [-lean, 0, 0], () => {
        k.plate(
          'paint',
          [
            [-t, h / 2],
            [-b, -h / 2],
            [b, -h / 2],
            [t, h / 2],
          ],
          0.02,
          [0, 0, 0],
          {
            color: TONE.offWhite,
          }
        )
        for (let c = 0; c < 4; c++) {
          const w0 = -1 + (c / 4) * 2 + 0.012
          const w1 = -1 + ((c + 1) / 4) * 2 - 0.012
          const cell = (y0: number, y1: number) => {
            const half = (y: number) => t + (b - t) * (0.5 - y / h)
            k.trapezoid(
              'cells',
              [w0 * half(y1), y1],
              [w1 * half(y1), y1],
              [w1 * half(y0), y0],
              [w0 * half(y0), y0],
              0.0125,
              {
                color: TONE.cellBlue,
              }
            )
          }
          cell(-h / 2 + 0.02, -0.008)
          cell(0.008, h / 2 - 0.02)
        }
      })
    )
  k.sides((s) => array(s > 0 ? 0 : Math.PI, [0, mid, s * m]))
  array(-Math.PI / 2, [-m, mid, 0])

  // The front: silver blanket, tucked under a white lip, with the cable run up it.
  k.at([m, mid, 0], [0, Math.PI / 2, 0], () =>
    k.at([0, 0, 0], [-lean, 0, 0], () => {
      k.plate(
        'foil',
        [
          [-t, h / 2],
          [-b, -h / 2],
          [b, -h / 2],
          [t, h / 2],
        ],
        0.035,
        [0, 0, 0],
        {
          color: TONE.silver,
        }
      )
    })
  )
  k.path(
    'rubber',
    [
      [0.7, top + 0.02, 0.1],
      [0.79, 1.15, 0.12],
      [0.83, 0.9, 0.06],
      [0.82, 0.72, 0.1],
    ],
    0.012,
    {
      color: TONE.darkGrey,
    }
  )
  // The drill (TRIDENT) stands in the middle of the vehicle and works through its floor.
  k.box('foil', [0.34, 0.24, 0.5], [0.28, 0.53, 0], { color: TONE.silver, chamfer: 0.05 })
  k.box('paint', [0.13, 0.56, 0.16], [0.02, top + 0.27, -0.2], { color: TONE.offWhite })
  k.cyl('metal', 0.03, 0.03, 0.62, [0.02, 0.62, -0.2], { color: TONE.steel, seg: 14 })
  k.cyl('metal', 0.012, 0.022, 0.12, [0.02, 0.27, -0.2], { color: TONE.titanium, seg: 12 })

  // Wheels under the corners on short trailing arms. All four steer.
  for (const x of [0.6, -0.6])
    k.sides((s) => {
      const z = s * 0.74
      k.wheel(x, z, 0.25, 0.2, {
        grousers: 24,
        grouserH: 0.026,
        spokes: 8,
        spokeW: 0.03,
        color: TONE.steel,
      })
      k.tube('paint', [x * 0.62, 0.62, s * 0.42], [x, 0.56, s * 0.6], 0.045)
      k.cyl('paint', 0.05, 0.06, 0.14, [x, 0.56, s * 0.6], { seg: 18 })
      k.tube('paint', [x, 0.5, s * 0.6], [x, 0.25, s * 0.63], 0.034)
      k.cyl('metal', 0.055, 0.055, 0.1, [x, 0.25, s * 0.63], {
        rot: [Math.PI / 2, 0, 0],
        seg: 18,
        color: TONE.darkGrey,
      })
      // A lamp on each corner of the body, looking down at the wheel.
      k.box('metal', [0.05, 0.05, 0.08], [x * 1.28, 0.66, s * 0.66], { color: TONE.darkGrey })
      k.box('glow', [0.012, 0.03, 0.06], [x * 1.28 + Math.sign(x) * 0.028, 0.655, s * 0.66])
    })

  // The mast.
  const mx = 0.5
  k.cyl('paint', 0.1, 0.13, 0.1, [mx, top + 0.07, 0], { seg: 28 })
  k.cyl('foil', 0.05, 0.062, 0.6, [mx, 1.69, 0], { color: TONE.silver })
  k.cyl('paint', 0.075, 0.075, 0.09, [mx, 1.98, 0], { seg: 24 })
  k.box('paint', [0.12, 0.1, 0.62], [mx + 0.03, 2.05, 0], { chamfer: 0.02 })
  k.sides((s) => {
    k.cyl('paint', 0.05, 0.05, 0.13, [mx + 0.12, 2.06, s * 0.14], {
      rot: [0, 0, Math.PI / 2],
      seg: 24,
    })
    k.cyl('gloss', 0.036, 0.036, 0.008, [mx + 0.188, 2.06, s * 0.14], {
      rot: [0, 0, Math.PI / 2],
      seg: 24,
    })
    k.box('metal', [0.09, 0.11, 0.12], [mx + 0.1, 2.05, s * 0.29], { color: TONE.offWhite })
    k.box('glow', [0.008, 0.075, 0.085], [mx + 0.149, 2.05, s * 0.29])
  })
  // Antenna on its two-axis mount, with a stub antenna above it to the full 2.5 m.
  k.cyl('paint', 0.045, 0.055, 0.12, [mx, 2.16, 0], { seg: 20 })
  k.at([mx + 0.02, 2.29, 0], [0, 0.35, 0.5], () => {
    k.box('paint', [0.05, 0.24, 0.24], [0, 0, 0], { chamfer: 0.015 })
    k.box('metal', [0.01, 0.2, 0.2], [0.028, 0, 0], { color: TONE.offWhite })
    k.box('metal', [0.09, 0.12, 0.12], [-0.06, 0, 0], { color: TONE.darkGrey })
  })
  k.tube('metal', [mx - 0.05, 2.2, 0.05], [mx - 0.05, 2.5, 0.05], 0.008, {
    color: TONE.darkGrey,
    seg: 8,
  })
  // Sensors and the smaller antennas on the deck.
  k.sides((s) => k.cyl('paint', 0.045, 0.05, 0.1, [-0.5, top + 0.07, s * 0.5], { seg: 20 }))
  k.box('paint', [0.16, 0.1, 0.2], [-0.05, top + 0.07, 0.48], { color: TONE.offWhite })
  k.path(
    'rubber',
    [
      [-0.1, top + 0.03, -0.05],
      [0.1, top + 0.05, 0.12],
      [0.3, top + 0.04, 0.04],
      [0.42, top + 0.06, 0.02],
    ],
    0.01,
    {
      color: TONE.darkGrey,
    }
  )
}

// FLIP, Astrolab's rover on Griffin-1. 2.32 m long, 1.54 wide and 2.00 tall on 93 cm
// wheels (Venturi Space's slides, published by NASA with the drawings this follows): a
// low chassis slung between four big spoked wheels with smooth pale tyres, and one
// black solar panel standing along it with two antennas and a camera on its top edge.
export function flip(k: Kit) {
  const r = 0.465
  const wx = 2.32 / 2 - r
  const tw = 0.27
  const wz = 1.54 / 2 - tw / 2
  for (const x of [wx, -wx])
    k.sides((s) => {
      flipWheel(k, x, s * wz, r, tw)
      // Suspension arm and drive unit.
      k.beam('paint', [x * 0.45, r + 0.04, s * 0.3], [x, r + 0.02, s * 0.42], 0.13, 0.07, {
        color: TONE.darkGrey,
      })
      k.cyl('metal', 0.085, 0.085, 0.16, [x, r, s * 0.45], {
        rot: [Math.PI / 2, 0, 0],
        color: TONE.darkGrey,
      })
    })

  // Chassis: a shallow tray with white flanks, open in the middle.
  k.plate(
    'paint',
    [
      [-0.98, 0.4],
      [-0.9, 0.32],
      [0.9, 0.32],
      [1.02, 0.42],
      [1.02, 0.56],
      [0.92, 0.62],
      [-0.98, 0.62],
    ],
    0.62,
    [0, 0, 0],
    { bevel: 0.02 }
  )
  k.box('paint', [1.5, 0.02, 0.5], [-0.05, 0.632, 0], { color: TONE.grey })
  k.box('metal', [0.5, 0.012, 0.42], [0.35, 0.645, 0], { color: TONE.steel })
  k.sides((s) => {
    k.box('paint', [1.55, 0.05, 0.02], [0, 0.56, s * 0.318], { color: TONE.darkGrey })
    k.box('metal', [1.5, 0.018, 0.018], [0, 0.61, s * 0.33])
  })
  // The payload bay in the middle, on the side away from the panel.
  k.box('foil', [0.62, 0.26, 0.34], [0, 0.74, 0.17], { color: TONE.copper, chamfer: 0.03 })
  k.box('paint', [0.36, 0.14, 0.24], [-0.6, 0.7, 0.16], { color: TONE.offWhite })
  k.box('paint', [0.26, 0.12, 0.3], [0.62, 0.7, 0.1], { color: TONE.black })

  // Nose: a dark cylinder across the front, a round lamp and a light strip.
  k.cyl('paint', 0.11, 0.11, 0.58, [0.98, 0.48, 0], { rot: [Math.PI / 2, 0, 0], color: TONE.black })
  k.cyl('metal', 0.075, 0.075, 0.05, [1.08, 0.5, -0.17], {
    rot: [0, 0, Math.PI / 2],
    color: TONE.offWhite,
  })
  k.cyl('glow', 0.055, 0.055, 0.012, [1.108, 0.5, -0.17], { rot: [0, 0, Math.PI / 2] })
  k.box('glow', [0.012, 0.02, 0.26], [1.092, 0.5, 0.1])

  // The panel. It stands near one side, leaning out a little, held by two struts.
  const pz = -0.3
  k.at([0, 1.29, pz], [0.05, 0, 0], () => {
    const o: [number, number][] = [
      [-0.72, -0.5],
      [0.72, -0.5],
      [0.76, -0.46],
      [0.76, 0.5],
      [0.72, 0.54],
      [-0.72, 0.54],
      [-0.76, 0.5],
      [-0.76, -0.46],
    ]
    k.plate('paint', o, 0.035, [0, 0, 0], { color: TONE.black })
    k.trapezoid('cells', [-0.72, 0.5], [0.72, 0.5], [0.72, -0.46], [-0.72, -0.46], 0.02, {
      color: '#11131a',
    })
    k.at([0, 0, 0], [0, Math.PI, 0], () =>
      k.trapezoid('cells', [-0.72, 0.5], [0.72, 0.5], [0.72, -0.46], [-0.72, -0.46], 0.02, {
        color: '#11131a',
      })
    )
    for (const x of [-0.62, 0.62])
      k.cyl('metal', 0.022, 0.022, 0.05, [x, 0.42, 0], { rot: [Math.PI / 2, 0, 0], seg: 14 })
    // Camera pair and the two stub antennas along the top edge.
    k.box('paint', [0.26, 0.06, 0.07], [0, 0.58, 0], { color: TONE.copper })
    for (const x of [-0.06, 0.06])
      k.cyl('gloss', 0.018, 0.018, 0.02, [x, 0.585, 0.045], { rot: [Math.PI / 2, 0, 0], seg: 14 })
    for (const x of [-0.1, 0.1]) k.cyl('rubber', 0.012, 0.014, 0.1, [x, 0.66, 0], { seg: 10 })
  })
  for (const x of [-0.42, 0.42]) {
    k.tube('metal', [x, 0.62, 0.12], [x, 1.2, pz + 0.03], 0.014, { seg: 8 })
    k.tube('metal', [x, 0.62, pz], [x, 0.84, pz], 0.022, { color: TONE.darkGrey, seg: 8 })
  }
}

function flipWheel(k: Kit, x: number, z: number, r: number, w: number) {
  const face = z > 0 ? 1 : -1
  k.at([x, r, z], [Math.PI / 2, 0, 0], () => {
    const half = w / 2
    // The tyre: a smooth pale band with rounded shoulders, open inside.
    k.lathe(
      'paint',
      [
        [r * 0.8, -half + 0.01],
        [r * 0.95, -half],
        [r, -half * 0.72],
        [r, half * 0.72],
        [r * 0.95, half],
        [r * 0.8, half - 0.01],
      ],
      [0, 0, 0],
      { color: '#cdc8bb', seg: 56 }
    )
    k.lathe(
      'mesh',
      [
        [r * 0.8, half - 0.01],
        [r * 0.8, -half + 0.01],
      ],
      [0, 0, 0],
      { color: TONE.darkGrey, seg: 56 }
    )
    // Its rim: a ring joined to the hub by slim forked spokes.
    const y = face * w * 0.3
    k.torus('metal', r * 0.77, r * 0.025, [0, y, 0], { rot: [Math.PI / 2, 0, 0], seg: 56 })
    k.torus('metal', r * 0.6, r * 0.014, [0, y, 0], { rot: [Math.PI / 2, 0, 0], seg: 48 })
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      const at = (rad: number, da: number): V3 => [
        Math.cos(a + da) * rad,
        y,
        Math.sin(a + da) * rad,
      ]
      k.beam('metal', at(r * 0.16, 0), at(r * 0.6, 0), 0.014, 0.022)
      k.beam('metal', at(r * 0.6, 0), at(r * 0.77, 0.13), 0.01, 0.018)
      k.beam('metal', at(r * 0.6, 0), at(r * 0.77, -0.13), 0.01, 0.018)
    }
    k.cyl('metal', r * 0.15, r * 0.19, w * 0.36, [0, face * w * 0.2, 0], { color: TONE.black })
    k.cyl('metal', r * 0.08, r * 0.08, w * 0.4, [0, face * w * 0.24, 0], {
      color: TONE.steel,
      seg: 6,
    })
  })
}

export const SCOUTS = {
  'blue-origin-viper': { build: viper, sizeM: 2.5 },
  'astrolab-flip': { build: flip, sizeM: 2.32 },
  'astrolab-night': { build: flip, sizeM: 2.32 },
}
