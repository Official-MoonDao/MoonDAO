// The earth moved at the two outposts: landing patches, berms, and the reactors' cable.
//
// WHAT A SMALL LANDER STANDS ON
//
// Bare soil. A few-tonne lander does not get a paved pad in anybody's published plan;
// what it gets is a cleared patch and something for its spray to run into. The figures
// here are a NASA site plan for landing small cargo landers close together (Gelino et
// al., "Lunar Innovation Park", NTRS 20260000624, 2026): a 15 m patch, a berm 2.5 m high
// and 4.9 m through at the base on the side being protected, and 19.9 m from one lander
// to the next. They were taken from the extracts search engines show, not the paper.
//
// A berm is not a cure. Exhaust throws soil out at only 1 to 3 degrees, so a bank stops
// most of it, but if a landing digs a hole the soil leaves at a steeper angle and rains
// down past the bank (Metzger et al., "ISRU Implications for Lunar and Martian Plume
// Effects", arXiv 2104.06248). That is why the whole landing ground is also a kilometre
// from town (see OUTPOST_MIN_M in baseplan.ts).
//
// The published plan also digs each patch 0.8 m down. This does not: the terrain here is
// the measured surface of the ridge, and nothing on the base cuts into it.
import {
  BASE_PLAN,
  CITY_BLOCKS,
  ROAD_HALF_M,
  SPINE_BEARING_DEG,
  at,
  dirFor,
  districtRoads,
  spineCoords,
} from './baseplan'

export const LANDING_PATCH_R_M = 7.5
export const BERM_H_M = 2.5
export const BERM_BASE_M = 4.9

// How far round the lander its berm reaches either side of the line to town, degrees. The
// road side stops short of the haul road; the open side runs further.
const BERM_ROAD_SIDE_DEG = 38
const BERM_OPEN_SIDE_DEG = 62
const BERM_STEP_M = 0.7

// What exhaust does to the ground around a small lander: it sweeps the fine top layer off
// and leaves the soil 10 to 16% brighter. At Chang'e 3, a lander of this class, the
// brightened patch measured about 75 by 43 m from orbit (Clegg-Watkins et al., Icarus
// 273, 2016).
export const HALO_R_M = 28

export type PlanPoint = { east: number; north: number }

// The crest line of the berm that shields town from a lander standing at `p`: an arc
// round the lander, one patch out, facing up the avenue.
export function bermLine(p: PlanPoint): PlanPoint[] {
  const r = LANDING_PATCH_R_M + BERM_BASE_M / 2
  const onLeft = spineCoords(p).acrossM >= 0
  // Bearings are counter-clockwise, so the left (northwest) side is the larger angle.
  const from = onLeft ? -BERM_ROAD_SIDE_DEG : -BERM_OPEN_SIDE_DEG
  const to = onLeft ? BERM_OPEN_SIDE_DEG : BERM_ROAD_SIDE_DEG
  const n = Math.ceil((((to - from) * Math.PI) / 180) * (r / BERM_STEP_M))
  return Array.from({ length: n + 1 }, (_, i) => {
    const [de, dn] = dirFor(SPINE_BEARING_DEG + from + ((to - from) * i) / n)
    return { east: p.east + de * r, north: p.north + dn * r }
  })
}

// The reactors' cable to town: laid on the ground beside their track, not quite straight,
// because it comes off a reel on the back of a rover. It leaves the track near town and
// runs to the solar block, where the town's own power is gathered.
const CABLE_STEP_M = 4
const CABLE_OFF_M = -(ROAD_HALF_M * 0.72 + 1.6)
const CABLE_JOINS_TRACK_M = 45

export function reactorCable(): PlanPoint[] {
  const plan = BASE_PLAN.power
  const track = plan && districtRoads(plan)[0]
  if (!track) return []
  const [de, dn] = dirFor(track.bearingDeg)
  const out: PlanPoint[] = [at(CITY_BLOCKS.solar.alongM[1] + 9, -46)]
  for (let d = CABLE_JOINS_TRACK_M; d <= track.lengthM; d += CABLE_STEP_M) {
    const off =
      CABLE_OFF_M + 0.4 * Math.sin(d / 17) + 0.25 * Math.sin(d / 6.3 + 1.7) + 0.3 * Math.sin(d / 71)
    out.push({
      east: track.from.east + de * d - dn * off,
      north: track.from.north + dn * d + de * off,
    })
  }
  return out
}
