// The two maps laid over the terrain around the base: craters, and the wheel tracks
// of everything that has driven off the road.
import * as THREE from 'three'
import { ROAD_RUNS, distToRoadM, withinDistrictGround } from '@/lib/lunar-atlas/baseplan'
import {
  GROUND_MAP_CENTRE,
  GROUND_MAP_SIDE_M,
  OUTPOST_FIELDS,
  OUTPOST_MAP_SIZE,
  buildGroundMap,
  scatterCraters,
  type GroundField,
} from '@/lib/lunar-atlas/groundMap'
import { MOON_RADIUS_M, type Vec3 } from '@/lib/lunar-atlas/geo'
import { CAP_EXTENT_M, capCenterDirection, capLocalDirection } from '@/lib/lunar-atlas/southpole'

const TRACK_MAP_SIZE = 2048
// A pressurised rover's gauge and the width of one of its ruts, in metres.
const GAUGE_M = 2.1
const RUT_M = 0.7
// The longest run off a street that still counts as a lot's own drive.
const MAX_DRIVE_M = 45

// Terrain uv -> ground-map uv, as (centre.x, centre.y, scale).
const frameOf = (centre: GroundField['centre'], sideM: number) =>
  new THREE.Vector3(
    0.5 + centre[0] / CAP_EXTENT_M,
    0.5 + centre[1] / CAP_EXTENT_M,
    CAP_EXTENT_M / sideM
  )
export const GROUND_MAP_FRAME = frameOf(GROUND_MAP_CENTRE, GROUND_MAP_SIDE_M)
export const OUTPOST_FRAMES = OUTPOST_FIELDS.map((f) => frameOf(f.centre, f.sideM))
export const TRACK_TEXEL = 1 / TRACK_MAP_SIZE

function finish(tex: THREE.Texture): THREE.Texture {
  tex.colorSpace = THREE.NoColorSpace
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.anisotropy = 16
  tex.needsUpdate = true
  return tex
}

export function makeGroundTexture(): THREE.Texture {
  const { size, data } = buildGroundMap()
  return finish(
    new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType)
  )
}

// Untouched ground: no slope, no change of tone.
export function makeFlatGroundTexture(): THREE.Texture {
  return finish(
    new THREE.DataTexture(
      new Uint8Array([128, 128, 128, 0]),
      1,
      1,
      THREE.RGBAFormat,
      THREE.UnsignedByteType
    )
  )
}

// Both outposts' maps side by side in one texture, so the ground pays for one lookup.
export function makeOutpostTexture(): THREE.Texture {
  const n = OUTPOST_MAP_SIZE
  const pair = new Uint8Array(n * 2 * n * 4)
  OUTPOST_FIELDS.forEach((field, k) => {
    const { data } = buildGroundMap(n, scatterCraters(field), field)
    for (let y = 0; y < n; y++)
      pair.set(data.subarray(y * n * 4, (y + 1) * n * 4), (y * 2 + k) * n * 4)
  })
  return finish(
    new THREE.DataTexture(pair, n * 2, n, THREE.RGBAFormat, THREE.UnsignedByteType)
  )
}

export type TrackPlot = { dir: Vec3; radiusM: number }

// Map-frame metres of a direction from the Moon's centre.
function planOf(dir: Vec3): { east: number; north: number } {
  const up = capCenterDirection()
  const e = capLocalDirection(0, 0)
  const n = capLocalDirection(90, 0)
  const len = Math.hypot(...dir)
  const dot = (v: Vec3) => ((dir[0] - up[0] * len) * v[0] + (dir[1] - up[1] * len) * v[1] + (dir[2] - up[2] * len) * v[2]) / len
  return { east: dot(e) * MOON_RADIUS_M, north: dot(n) * MOON_RADIUS_M }
}

function lcg(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 0x100000000
  }
}

type P = [number, number]

function nearestRoad(east: number, north: number): P {
  let best: P = [east, north]
  let bestD = Infinity
  for (const run of ROAD_RUNS) {
    const a = run.at(0, 0)
    const b = run.at(run.lengthM, 0)
    const de = b.east - a.east
    const dn = b.north - a.north
    const t = Math.min(
      1,
      Math.max(0, ((east - a.east) * de + (north - a.north) * dn) / (run.lengthM * run.lengthM))
    )
    const p: P = [a.east + de * t, a.north + dn * t]
    const d = Math.hypot(p[0] - east, p[1] - north)
    if (d < bestD) {
      bestD = d
      best = p
    }
  }
  return best
}

// Where vehicles have been: in from the road to every lot and round it, and a dozen
// long traverses out over open ground and back, which is most of what a rover on
// the Moon is for.
function trackPaths(plots: TrackPlot[]): P[][] {
  const rand = lcg(7919)
  const paths: P[][] = []

  for (const plot of plots) {
    const p = planOf(plot.dir)
    const [re, rn] = nearestRoad(p.east, p.north)
    const de = p.east - re
    const dn = p.north - rn
    const d = Math.hypot(de, dn) || 1
    // A lot past the end of the streets (the plan's fallback ground) has no drive.
    if (d > MAX_DRIVE_M) continue
    const passes = 2
    for (let k = 0; k < passes; k++) {
      const bow = (rand() - 0.5) * Math.min(14, d * 0.4)
      const slew = (rand() - 0.5) * 22
      const start: P = [re - (dn / d) * slew, rn + (de / d) * slew]
      const stop = plot.radiusM + 1.6 + rand() * 1.5
      const az0 = Math.atan2(start[1] - p.north, start[0] - p.east)
      const path: P[] = []
      const steps = 12
      const end: P = [p.east + Math.cos(az0) * stop, p.north + Math.sin(az0) * stop]
      for (let i = 0; i <= steps; i++) {
        const t = i / steps
        const s = Math.sin(t * Math.PI) * bow
        path.push([
          start[0] + (end[0] - start[0]) * t - (dn / d) * s,
          start[1] + (end[1] - start[1]) * t + (de / d) * s,
        ])
      }
      const turn = (rand() < 0.5 ? -1 : 1) * (0.7 + rand() * 1.6)
      for (let i = 1; i <= 48; i++) {
        const a = az0 + (turn * i) / 48
        const r = stop + Math.sin(i * 0.37 + k) * 0.5
        path.push([p.east + Math.cos(a) * r, p.north + Math.sin(a) * r])
      }
      paths.push(path)
    }
  }

  const half = GROUND_MAP_SIDE_M / 2
  for (let k = 0; k < 26; k++) {
    const run = ROAD_RUNS[Math.floor(rand() * ROAD_RUNS.length)]
    const from = run.at(rand() * run.lengthM, 0)
    // Off the side of the street that faces out of town, most of the time: the open
    // ground is where there is something to go and look at.
    const out = run.at(run.lengthM / 2, 30)
    const inn = run.at(run.lengthM / 2, -30)
    const far = (p: { east: number; north: number }) =>
      Math.hypot(p.east - GROUND_MAP_CENTRE[0], p.north - GROUND_MAP_CENTRE[1])
    const side = (far(out) > far(inn) ? 1 : -1) * (rand() < 0.8 ? 1 : -1)
    let heading = ((run.bearingDeg + side * 90 + (rand() - 0.5) * 90) * Math.PI) / 180
    let e = from.east
    let n = from.north
    let swing = 0
    const path: P[] = [[e, n]]
    for (let i = 0; i < 110; i++) {
      swing = swing * 0.86 + (rand() - 0.5) * 0.11
      // Drive round a lot rather than through it.
      if (withinDistrictGround(e + Math.cos(heading) * 9, n + Math.sin(heading) * 9, 3)) heading += 0.5
      heading += swing
      e += Math.cos(heading) * 4
      n += Math.sin(heading) * 4
      if (Math.max(Math.abs(e - GROUND_MAP_CENTRE[0]), Math.abs(n - GROUND_MAP_CENTRE[1])) > half) break
      path.push([e, n])
      if (i > 12 && distToRoadM(e, n) < 4) break
    }
    paths.push(path)
  }
  return paths
}

// One channel, 1 where a wheel has been. Row 0 is the SOUTH edge, like the ground map.
export function makeTrackTexture(plots: TrackPlot[]): THREE.Texture | null {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = TRACK_MAP_SIZE
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, TRACK_MAP_SIZE, TRACK_MAP_SIZE)

  const scale = TRACK_MAP_SIZE / GROUND_MAP_SIDE_M
  const x = (e: number) => (e - GROUND_MAP_CENTRE[0]) * scale + TRACK_MAP_SIZE / 2
  const y = (n: number) => (n - GROUND_MAP_CENTRE[1]) * scale + TRACK_MAP_SIZE / 2
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.globalCompositeOperation = 'lighten'

  const stroke = (path: P[], offM: number, widthM: number, tone: string) => {
    ctx.strokeStyle = tone
    ctx.lineWidth = widthM * scale
    ctx.beginPath()
    path.forEach((p, i) => {
      const a = path[Math.max(0, i - 1)]
      const b = path[Math.min(path.length - 1, i + 1)]
      const de = b[0] - a[0]
      const dn = b[1] - a[1]
      const l = Math.hypot(de, dn) || 1
      const px = x(p[0] - (dn / l) * offM)
      const py = y(p[1] + (de / l) * offM)
      if (i) ctx.lineTo(px, py)
      else ctx.moveTo(px, py)
    })
    ctx.stroke()
  }
  for (const path of trackPaths(plots)) {
    if (path.length < 2) continue
    stroke(path, 0, GAUGE_M + 1.3, 'rgb(48,48,48)')
    for (const side of [-1, 1]) stroke(path, (side * GAUGE_M) / 2, RUT_M, 'rgb(235,235,235)')
  }

  // Fade the last stretch out, so nothing stops dead at the edge of the map.
  ctx.globalCompositeOperation = 'multiply'
  const mid = TRACK_MAP_SIZE / 2
  const g = ctx.createRadialGradient(mid, mid, mid * 0.72, mid, mid, mid * 0.98)
  g.addColorStop(0, '#fff')
  g.addColorStop(1, '#000')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, TRACK_MAP_SIZE, TRACK_MAP_SIZE)

  const rgba = ctx.getImageData(0, 0, TRACK_MAP_SIZE, TRACK_MAP_SIZE).data
  const red = new Uint8Array(TRACK_MAP_SIZE * TRACK_MAP_SIZE)
  for (let i = 0; i < red.length; i++) red[i] = rgba[i * 4]
  return finish(
    new THREE.DataTexture(red, TRACK_MAP_SIZE, TRACK_MAP_SIZE, THREE.RedFormat, THREE.UnsignedByteType)
  )
}
