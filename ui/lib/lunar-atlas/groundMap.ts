// Craters at the scale a person sees, for the ground the base stands on.
//
// The DEM bottoms out around 10 m and the tiling detail (detailTile.ts) covers
// everything under a couple of metres, which left a gap exactly where the eye
// looks for the Moon: craters from two metres to fifty. Without them the plain
// around the settlement reads as putty, whatever the light does.
//
// This fills the gap with non-repeating maps, one centred on the town and one on each
// outpost, so a crater can know what it is near. None is ever dug under a road, a
// competitor's lot, a solar mast or the crewed pad.
//
// Shading only: the map carries slope, not height, exactly like the terrain's own
// normals, so everything seated by useTerrainSampler still meets the ground.
//
// No three import: a pure array producer, like detailTile.ts, so it can be tested
// without a GPU.
import {
  STARSHIP_PAD,
  LANDING_ALONG_M,
  REACTOR_TRACK_ALONG_M,
  REACTOR_TRACK_BEARING_DEG,
  REACTOR_TRACK_M,
  ROAD_HALF_M,
  at,
  dirFor,
  distToRoadM,
  withinDistrictGround,
} from './baseplan'

// Map-frame metres (east, north of the ridge centre) of the middle of the map, and
// its side. The town runs about 410 m along the spine; this holds it with open
// ground on every side.
export const GROUND_MAP_CENTRE: readonly [number, number] = [85, 65]
export const GROUND_MAP_SIDE_M = 720
export const GROUND_MAP_SIZE = 2048

// Craters scattered per square metre, before any are turned away.
const DENSITY = 5200 / (720 * 720)
const MIN_R_M = 1.1
const MAX_R_M = 27
// Cumulative size-frequency slope. Small lunar craters run near -2 once a surface
// is saturated, and this ridge is.
const SIZE_SLOPE = 1.95
// How far an ejecta blanket reaches, in crater radii.
const REACH = 2.3
// Craters thin out toward the edge of the map, so the map has no edge. In half-sides.
const THIN_FROM = 0.64
const THIN_TO = 0.96

export type GroundField = { centre: readonly [number, number]; sideM: number; seed: number }

export const TOWN_FIELD: GroundField = {
  centre: GROUND_MAP_CENTRE,
  sideM: GROUND_MAP_SIDE_M,
  seed: 48271,
}

// The two outposts, each on a smaller map at a coarser grain: a visitor sees them for
// one race at a time, not from every camera on the site.
export const OUTPOST_MAP_SIDE_M = 560
export const OUTPOST_MAP_SIZE = 1024
const landingMiddle = at(LANDING_ALONG_M, 0)
const trackStart = at(REACTOR_TRACK_ALONG_M, 0)
const [trackE, trackN] = dirFor(REACTOR_TRACK_BEARING_DEG)
export const OUTPOST_FIELDS: readonly [GroundField, GroundField] = [
  {
    centre: [
      (landingMiddle.east + STARSHIP_PAD.east) / 2,
      (landingMiddle.north + STARSHIP_PAD.north) / 2,
    ],
    sideM: OUTPOST_MAP_SIDE_M,
    seed: 90001,
  },
  {
    centre: [
      trackStart.east + trackE * REACTOR_TRACK_M,
      trackStart.north + trackN * REACTOR_TRACK_M,
    ],
    sideM: OUTPOST_MAP_SIDE_M,
    seed: 31337,
  },
]

export type Crater = {
  east: number
  north: number
  r: number
  // 1 is a sharp young bowl with a bright blanket, 0 is nearly erased.
  fresh: number
  seed: number
}

function lcg(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 0x100000000
  }
}

export function scatterCraters(field: GroundField = TOWN_FIELD): Crater[] {
  const [cx, cy] = field.centre
  const half = field.sideM / 2
  const count = Math.round(DENSITY * field.sideM * field.sideM)
  const rand = lcg(field.seed)
  const lo = Math.pow(MIN_R_M, -SIZE_SLOPE)
  const hi = Math.pow(MAX_R_M, -SIZE_SLOPE)
  const out: Crater[] = []
  for (let i = 0; i < count; i++) {
    const east = cx + (rand() - 0.5) * field.sideM
    const north = cy + (rand() - 0.5) * field.sideM
    const r = Math.pow(lo + rand() * (hi - lo), -1 / SIZE_SLOPE)
    // Most craters are old. The cube leaves a handful of sharp ones, which is what
    // makes them read as recent.
    const fresh = Math.pow(rand(), 2.6)
    const seed = rand()
    const keep = rand()

    const off = Math.hypot(east - cx, north - cy)
    const t = Math.min(1, Math.max(0, (off / half - THIN_FROM) / (THIN_TO - THIN_FROM)))
    if (keep < t * t * (3 - 2 * t)) continue
    if (off + r * REACH > half) continue
    // The rim and the thick of the blanket stay off anything built; the thin outer
    // blanket may lap a verge.
    if (distToRoadM(east, north) < ROAD_HALF_M + r * 1.35) continue
    if (withinDistrictGround(east, north, r * 1.35)) continue
    out.push({ east, north, r, fresh, seed })
  }
  return out
}

// Height in crater radii at `t` radii from the centre: a bowl, a raised rim, and a
// blanket that runs out to nothing with no crease.
export function craterHeight(t: number, fresh: number): number {
  const depth = 0.09 + 0.27 * fresh
  const rim = 0.018 + 0.075 * fresh
  if (t >= REACH) return 0
  if (t < 1) return rim - (depth + rim) * Math.pow(1 - t * t, 1.35)
  const f = (REACH - t) / (REACH - 1)
  return rim * f * f * f
}

export type GroundMap = {
  size: number
  // RGBA bytes, row 0 at the SOUTH edge. R and G are the east and north slopes
  // around 128; B is albedo around 128; A is the squared slope, so the shader can
  // recover the roughness a mip level averages away.
  data: Uint8Array
}

const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)))

export function buildGroundMap(
  size = GROUND_MAP_SIZE,
  craters = scatterCraters(),
  field: GroundField = TOWN_FIELD
): GroundMap {
  const height = new Float32Array(size * size)
  const albedo = new Float32Array(size * size)
  const px = field.sideM / size
  const west = field.centre[0] - field.sideM / 2
  const south = field.centre[1] - field.sideM / 2

  for (const c of craters) {
    const cx = (c.east - west) / px
    const cy = (c.north - south) / px
    const reach = (c.r * REACH * 1.12) / px
    const x0 = Math.max(0, Math.floor(cx - reach))
    const x1 = Math.min(size - 1, Math.ceil(cx + reach))
    const y0 = Math.max(0, Math.floor(cy - reach))
    const y1 = Math.min(size - 1, Math.ceil(cy + reach))
    const p1 = c.seed * 6.283
    const p2 = c.seed * 41.7
    const rays = 7 + Math.floor(c.seed * 6)
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5 - cx) * px
        const dy = (y + 0.5 - cy) * px
        const az = Math.atan2(dy, dx)
        // Nothing hits the ground in a perfect circle twice.
        const wobble = 1 + 0.055 * Math.sin(2 * az + p1) + 0.035 * Math.sin(5 * az + p2)
        const t = Math.hypot(dx, dy) / (c.r * wobble)
        if (t >= REACH) continue
        const i = y * size + x
        height[i] += craterHeight(t, c.fresh) * c.r
        // Fresh ejecta is brighter than the matured soil it lands on, in rays.
        if (c.fresh > 0.2) {
          const out = t < 1 ? 0.75 + 0.25 * t : (REACH - t) / (REACH - 1)
          const ray = t < 1 ? 1 : 0.62 + 0.38 * Math.sin(rays * az + p2)
          albedo[i] += (c.fresh - 0.2) * 0.42 * out * out * ray
        }
      }
    }
  }

  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    const yp = Math.min(size - 1, y + 1)
    const ym = Math.max(0, y - 1)
    for (let x = 0; x < size; x++) {
      const xp = Math.min(size - 1, x + 1)
      const xm = Math.max(0, x - 1)
      const gx = (height[y * size + xp] - height[y * size + xm]) / (2 * px)
      const gy = (height[yp * size + x] - height[ym * size + x]) / (2 * px)
      const i = (y * size + x) * 4
      data[i] = clampByte(128 + gx * 127)
      data[i + 1] = clampByte(128 + gy * 127)
      data[i + 2] = clampByte(128 + albedo[y * size + x] * 127)
      data[i + 3] = clampByte((gx * gx + gy * gy) * 255)
    }
  }
  return { size, data }
}
