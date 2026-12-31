// The base's own equipment: machinery that belongs to no race.
import {
  SOLAR_BLANKET_H_M as BH,
  SOLAR_BLANKET_W_M as BW,
  SOLAR_BOTTOM_M,
  SOLAR_GAP_M,
  SOLAR_TOP_M,
} from '@/lib/lunar-atlas/baseplan'
import { Machine, TONE, type Kit, type V3 } from '../hardwareKit'

const KAPTON = '#b98a4a'

// A solar mast, after the concept picture NASA publishes with its Vertical Solar Array
// Technology project: three leveling legs, a boom that telescopes out of its own base, and
// two blankets hung from a spreader at the top, one either side of the boom. In metres;
// the cells face +X.
function solarMast(k: Kit) {
  const hub = 1.15
  k.around(3, () => {
    const foot: V3 = [2.35, 0.06, 0]
    const knee: V3 = [1.25, 0.78, 0]
    k.beam('foil', [0.28, hub, 0], knee, 0.24, 0.12, { color: KAPTON })
    k.tube('metal', knee, foot, 0.035, { color: TONE.steel })
    k.tube('metal', [0.24, 0.72, 0], [1.05, 0.86, 0], 0.028, { color: TONE.darkGrey })
    k.cyl('metal', 0.15, 0.2, 0.05, foot, { color: TONE.steel, seg: 18 })
    k.cyl('metal', 0.045, 0.045, 0.16, [2.35, 0.13, 0], { color: TONE.darkGrey, seg: 10 })
  })
  k.cyl('paint', 0.36, 0.42, 0.16, [0, hub + 0.02, 0], { color: TONE.white, seg: 28 })
  k.cyl('metal', 0.3, 0.3, 0.5, [0, 0.84, 0], { color: TONE.grey, seg: 24 })
  k.box('paint', [0.44, 0.3, 0.34], [-0.34, hub + 0.24, 0.1], { color: TONE.offWhite })
  k.box('foil', [0.3, 0.24, 0.3], [0.05, hub + 0.2, -0.36], { color: TONE.gold })

  // The boom: solid lower stages it slides out of, then open truss.
  const canister = 3.7
  k.cyl('foil', 0.17, 0.17, canister - hub, [0, (canister + hub) / 2, 0], {
    color: KAPTON,
    seg: 20,
  })
  for (const y of [hub + 0.5, canister])
    k.cyl('paint', 0.2, 0.2, 0.14, [0, y, 0], { color: TONE.white, seg: 20 })
  const r = 0.125
  const bay = 0.52
  const n = Math.floor((SOLAR_TOP_M - canister) / bay)
  const corner = (i: number, y: number): V3 => {
    const a = (i / 3) * Math.PI * 2
    return [Math.cos(a) * r, y, Math.sin(a) * r]
  }
  for (let i = 0; i < 3; i++) {
    k.tube('paint', corner(i, canister), corner(i, SOLAR_TOP_M), 0.016, { color: KAPTON, seg: 5 })
    for (let b = 0; b < n; b++) {
      const y = canister + b * bay
      k.tube('paint', corner(i, y), corner(i + 1, y), 0.009, { color: KAPTON, seg: 4 })
      k.tube('metal', corner(i, y), corner(i + 1, y + bay), 0.006, { color: TONE.steel, seg: 4 })
    }
  }
  for (const y of [7.2, SOLAR_BOTTOM_M - 0.35])
    k.cyl('paint', 0.17, 0.17, 0.2, [0, y, 0], { color: TONE.white, seg: 18 })

  // The blankets, hung in the plane of the boom so nothing stands in front of a cell.
  const off = SOLAR_GAP_M / 2 + BW / 2
  k.box('paint', [0.2, 0.26, 0.5], [0, SOLAR_TOP_M + 0.05, 0], { color: TONE.white })
  k.sides((s) => {
    const z = s * off
    k.box('paint', [0.16, 0.2, BW + 0.06], [0, SOLAR_TOP_M + 0.06, z], { color: TONE.offWhite })
    for (let i = 0; i < 4; i++)
      k.box('foil', [0.175, 0.12, 0.4], [0, SOLAR_TOP_M + 0.06, z + (i - 1.5) * 0.5], {
        color: KAPTON,
      })
    k.at([0, SOLAR_BOTTOM_M + BH / 2, z], [0, Math.PI / 2, 0], () => {
      const strips = 9
      const h = BH / strips
      for (let i = 0; i < strips; i++)
        k.panel([BW, h - 0.035], [0, (i + 0.5) * h - BH / 2, 0], {
          color: TONE.cellBlue,
          back: KAPTON,
          frame: TONE.grey,
          t: 0.012,
          margin: 0.02,
        })
      for (let i = 0; i <= strips; i++)
        k.box('metal', [BW + 0.04, 0.03, 0.03], [0, i * h - BH / 2, 0], { color: TONE.aluminium })
      for (const x of [-1, 1])
        k.tube(
          'metal',
          [x * (BW / 2 + 0.03), -BH / 2, 0],
          [x * (BW / 2 + 0.03), BH / 2, 0],
          0.012,
          {
            color: TONE.steel,
            seg: 5,
          }
        )
    })
    // Tension lines from the lower bar back to the boom.
    k.tube(
      'metal',
      [0, SOLAR_BOTTOM_M, s * (SOLAR_GAP_M / 2 + BW)],
      [0, SOLAR_BOTTOM_M - 1.6, s * r],
      0.008,
      { color: TONE.steel, seg: 4 }
    )
  })
}

export function SolarMast() {
  return <Machine name="solar-mast" build={solarMast} />
}
