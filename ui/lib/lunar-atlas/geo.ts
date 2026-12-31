// Geo helpers for the Lunar Atlas globe.
//
// Converts selenographic lat/lon <-> positions on a three.js sphere, and
// provides great-circle utilities used for marker placement, clustering, and
// camera drill-in. Pure math (no three import) so it is unit-testable in the
// headless Cypress/mocha suite. Returned positions are plain [x, y, z] tuples
// the scene wraps in THREE.Vector3.
//
// Convention (matches a standard equirectangular texture on THREE.SphereGeometry
// whose seam sits at lon = ±180 and whose texture center column is lon = 0):
//
//   phi   = (90 - lat) * DEG2RAD   // polar angle from the +Y (north) pole
//   theta = (lon + 180) * DEG2RAD
//   x = -R * sin(phi) * cos(theta)
//   y =  R * cos(phi)
//   z =  R * sin(phi) * sin(theta)

// Mean lunar radius in meters (IAU). Used for real-world distance conversions.
export const MOON_RADIUS_M = 1737400

const DEG2RAD = Math.PI / 180
const RAD2DEG = 180 / Math.PI

export type Vec3 = [number, number, number]

// Normalize a longitude into [-180, 180).
export function normalizeLon(lon: number): number {
  let l = ((lon + 180) % 360 + 360) % 360 - 180
  // Map an exact +180 back to -180 for a single canonical seam value.
  if (l === 180) l = -180
  return l
}

// Clamp a latitude to the valid [-90, 90] range.
export function clampLat(lat: number): number {
  return Math.max(-90, Math.min(90, lat))
}

// lat/lon (degrees) -> position on a sphere of the given radius (default unit).
export function latLonToVector3(
  lat: number,
  lon: number,
  radius = 1
): Vec3 {
  const phi = (90 - clampLat(lat)) * DEG2RAD
  const theta = (normalizeLon(lon) + 180) * DEG2RAD
  const sinPhi = Math.sin(phi)
  return [
    -radius * sinPhi * Math.cos(theta),
    radius * Math.cos(phi),
    radius * sinPhi * Math.sin(theta),
  ]
}

// Inverse of latLonToVector3. Radius is inferred from the vector length, so
// this round-trips for any sphere radius.
export function vector3ToLatLon(v: Vec3): { lat: number; lon: number } {
  const [x, y, z] = v
  const r = Math.sqrt(x * x + y * y + z * z)
  if (r === 0) return { lat: 0, lon: 0 }
  const phi = Math.acos(Math.max(-1, Math.min(1, y / r)))
  const theta = Math.atan2(z, -x) // == (lon + 180) in radians
  return {
    lat: 90 - phi * RAD2DEG,
    lon: normalizeLon(theta * RAD2DEG - 180),
  }
}

// Outward surface normal (unit vector) at a lat/lon — the "up" direction used
// to orient markers and seat 3D models flush on the surface.
export function surfaceNormal(lat: number, lon: number): Vec3 {
  const v = latLonToVector3(lat, lon, 1)
  return v // already unit length on a unit sphere
}

// Great-circle central angle (radians) between two lat/lon points.
export function centralAngle(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const lat1 = a.lat * DEG2RAD
  const lat2 = b.lat * DEG2RAD
  const dLat = (b.lat - a.lat) * DEG2RAD
  const dLon = (b.lon - a.lon) * DEG2RAD
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2
  return 2 * Math.asin(Math.min(1, Math.sqrt(s)))
}

// Great-circle surface distance between two lat/lon points, in meters.
export function surfaceDistanceM(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number }
): number {
  return centralAngle(a, b) * MOON_RADIUS_M
}

function dot3(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
function norm3(a: Vec3): Vec3 {
  const l = Math.sqrt(dot3(a, a)) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
function cross3(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ]
}

// Spread overlapping points apart for legibility. Points whose pairwise angular
// separation is below `thresholdRad` are treated as a cluster and arranged on a
// small ring (angular radius ~`spreadRad`) around the cluster centroid. Returns
// unit direction vectors keyed by id. Single points are returned unchanged.
// Used to fan out the tightly-packed South-Pole projects so their markers don't
// overlap, without meaningfully misrepresenting their (already approximate)
// locations.
export function declusterDirections(
  points: { id: string; lat: number; lon: number }[],
  spreadRad = 0.05,
  thresholdRad = 0.11
): Map<string, Vec3> {
  const dirs = points.map((p) => ({
    id: p.id,
    dir: norm3(latLonToVector3(p.lat, p.lon, 1)),
  }))

  // Union-find clustering by angular proximity.
  const parent = dirs.map((_, i) => i)
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  const cosThreshold = Math.cos(thresholdRad)
  for (let i = 0; i < dirs.length; i++) {
    for (let j = i + 1; j < dirs.length; j++) {
      if (dot3(dirs[i].dir, dirs[j].dir) > cosThreshold) {
        parent[find(i)] = find(j)
      }
    }
  }

  const clusters = new Map<number, number[]>()
  for (let i = 0; i < dirs.length; i++) {
    const root = find(i)
    if (!clusters.has(root)) clusters.set(root, [])
    clusters.get(root)!.push(i)
  }

  const result = new Map<string, Vec3>()
  clusters.forEach((members) => {
    if (members.length === 1) {
      const d = dirs[members[0]]
      result.set(d.id, d.dir)
      return
    }
    // Centroid direction.
    let cx = 0
    let cy = 0
    let cz = 0
    for (const m of members) {
      cx += dirs[m].dir[0]
      cy += dirs[m].dir[1]
      cz += dirs[m].dir[2]
    }
    const centroid = norm3([cx, cy, cz])
    // Tangent basis at the centroid.
    const seed: Vec3 =
      Math.abs(centroid[1]) > 0.99 ? [1, 0, 0] : [0, 1, 0]
    const u = norm3(cross3(seed, centroid))
    const v = cross3(centroid, u)
    // Grow the ring slightly for larger clusters so dots keep clear, but cap
    // the growth: a big cluster must not fan markers so far from the pole
    // that their displayed positions misrepresent the (already approximate)
    // real locations. At the cap, ring circumference still separates ~a dozen
    // markers comfortably.
    const spread = Math.min(
      spreadRad * (1 + (members.length - 2) * 0.12),
      spreadRad * 1.6
    )
    const cosS = Math.cos(spread)
    const sinS = Math.sin(spread)
    members.forEach((m, k) => {
      const theta = (k / members.length) * Math.PI * 2
      const tangent: Vec3 = [
        u[0] * Math.cos(theta) + v[0] * Math.sin(theta),
        u[1] * Math.cos(theta) + v[1] * Math.sin(theta),
        u[2] * Math.cos(theta) + v[2] * Math.sin(theta),
      ]
      result.set(
        dirs[m].id,
        norm3([
          centroid[0] * cosS + tangent[0] * sinS,
          centroid[1] * cosS + tangent[1] * sinS,
          centroid[2] * cosS + tangent[2] * sinS,
        ])
      )
    })
  })

  return result
}

// Spherical centroid of a set of lat/lon points: the normalized mean of their
// unit direction vectors. Used to place one tech-tree site marker for a group
// of member projects. Degenerate sets (antipodal points cancelling out) fall
// back to the first point's direction.
export function centroidDirection(
  points: { lat: number; lon: number }[]
): Vec3 {
  let x = 0
  let y = 0
  let z = 0
  for (const p of points) {
    const v = latLonToVector3(p.lat, p.lon, 1)
    x += v[0]
    y += v[1]
    z += v[2]
  }
  const len = Math.sqrt(x * x + y * y + z * z)
  if (len < 1e-9) {
    return points.length
      ? latLonToVector3(points[0].lat, points[0].lon, 1)
      : [0, 1, 0]
  }
  return [x / len, y / len, z / len]
}

// Up vector for an orbit (top-down) camera framing at a lat/lon. An orbit
// camera looks straight down the surface normal, which leaves "up"
// underdetermined — and a raw world-Y up degenerates at the poles (parallel
// to the view axis), making orbit controls erratic there. Project world-Y
// onto the plane perpendicular to the normal so equatorial views keep their
// familiar orientation, and fall back to world-Z near the poles.
export function orbitUpVector(lat: number, lon: number): Vec3 {
  const n = surfaceNormal(lat, lon)
  const project = (ref: Vec3): Vec3 => {
    const d = dot3(ref, n)
    return [ref[0] - n[0] * d, ref[1] - n[1] * d, ref[2] - n[2] * d]
  }
  let up = project([0, 1, 0])
  if (dot3(up, up) < 0.05) up = project([0, 0, 1])
  return norm3(up)
}

// A camera position + look target for drilling into a lat/lon region. The
// camera sits along the surface normal at `distance` sphere-radii out; the
// scene animates toward this framing. `radius` is the globe's render radius.
export function drillInFraming(
  lat: number,
  lon: number,
  radius = 1,
  distanceRadii = 1.9
): { position: Vec3; target: Vec3 } {
  const target = latLonToVector3(lat, lon, radius)
  const n = surfaceNormal(lat, lon)
  return {
    position: [
      target[0] + n[0] * radius * distanceRadii,
      target[1] + n[1] * radius * distanceRadii,
      target[2] + n[2] * radius * distanceRadii,
    ],
    target,
  }
}

// Three-quarter "hero" framing for a single site: the eye ~30 m up and ~75 m
// back, looking down at ~22° so the installation's form reads — not a top-down
// birdseye, not a horizon-height squint. targetLift aims at mid-model.
//
// Those numbers describe a TEN METRE installation, which is what every
// competitor on the base was within a factor of a few of until First Tracks
// arrived with a field running from a 2 m FLIP down to a 38 cm Iris.
export const HERO_SUBJECT_M = 10

// The camera's own floors, which the framing below has to respect. Duplicated
// from MoonGlobe as plain numbers so this stays a pure module — the assertions
// in the geo suite are what keep the two honest.
export const HERO_EYE_FLOOR_M = 3.2
export const HERO_STANDOFF_FLOOR_M = 6

// The hero framing, scaled to the thing it is framing.
//
// Held fixed, it stands 75 m off and aims 10 m ABOVE the ground — a good shot
// of a 10 m reactor and a useless one of a 38 cm rover, because the camera
// ends up pointed at empty sky some twenty-six vehicle-heights over its
// subject's head with the subject itself a few pixels tall down in the corner.
// Clicking a First Tracks entrant genuinely looked like nothing had loaded.
//
// Only SMALLER subjects are scaled. Everything at or above 10 m keeps exactly
// the framing it has today, so this cannot quietly re-frame the rest of the
// base while fixing the rovers.
//
// The floors are the camera's limits rather than taste. The eye may not go
// below CAMERA_CLEARANCE, and the standoff has to stay outside the controls'
// minimum distance or OrbitControls shoves the camera back out on the
// first frame and undoes the framing — which is why heroMinDistanceM is
// derived from this same function rather than written down twice.
export type HeroFraming = {
  standoffM: number
  eyeHeight: number
  standoff: number
  targetLift: number
}
export function heroFraming(subjectM?: number): HeroFraming {
  const k = Math.min(1, (subjectM ?? HERO_SUBJECT_M) / HERO_SUBJECT_M)
  const standoffM = Math.max(75 * k, HERO_STANDOFF_FLOOR_M)
  return {
    standoffM,
    eyeHeight: Math.max(30 * k, HERO_EYE_FLOOR_M) / MOON_RADIUS_M,
    standoff: standoffM / MOON_RADIUS_M,
    // Aim at the middle of the subject. This is the part that matters most for
    // small hardware: the distance only makes it small, the aim point moves it
    // out of shot altogether.
    targetLift: (10 * k) / MOON_RADIUS_M,
  }
}

// One machine of a group, as the camera sees it: meters to the right of the middle of the
// group's ground, meters nearer than it, the ground it covers and how tall it stands.
export type InShot = { rightM: number; nearM: number; radiusM: number; heightM: number }

// The part of the screen a race's machines have to stand in: the tangent of the angle off
// the middle to each side, and degrees up and down. The lens is 42 degrees tall. On a wide
// screen the race's card covers the left, the list of races the right and the timeline the
// bottom fifth. On a phone the card covers the scene until it is closed.
export type ClearOfPanels = { left: number; right: number; up: number; down: number }
export const CLEAR_WIDE: ClearOfPanels = { left: 0.26, right: 0.37, up: 14, down: 10.5 }
export const CLEAR_PHONE: ClearOfPanels = { left: 0.3, right: 0.3, up: 14, down: 10.5 }
export const SHOT_NEAREST_M = 32
const SHOT_FARTHEST_M = 600

// The hero shot for a whole race: from the nearest place that has every machine in the
// clear part of the screen, at the hero shot's own angle. A field of small rovers parked
// close together is seen from half as far as a field of habitats. `asideM` is how far to
// the right of the middle of the ground to aim, which is what keeps a machine out from
// behind the wider panel.
export function groupFraming(
  group: readonly InShot[],
  clear: ClearOfPanels = CLEAR_WIDE
): HeroFraming & { asideM: number } {
  const deg = (rad: number) => (rad * 180) / Math.PI
  const liftM = Math.min(10, Math.max(1, ...group.map((g) => g.heightM / 2)))
  const aimAt = (standoffM: number): number | undefined => {
    const eyeM = 0.4 * standoffM
    const axis = Math.atan2(eyeM - liftM, standoffM)
    let least = -Infinity
    let most = Infinity
    for (const g of group) {
      const awayM = standoffM - g.nearM
      if (awayM <= g.radiusM + 5) return undefined
      if (deg(Math.atan2(eyeM, awayM - g.radiusM) - axis) > clear.down) return undefined
      if (deg(axis - Math.atan2(eyeM - g.heightM, awayM)) > clear.up) return undefined
      const depthM = Math.hypot(awayM, eyeM)
      least = Math.max(least, g.rightM + g.radiusM - clear.right * depthM)
      most = Math.min(most, g.rightM - g.radiusM + clear.left * depthM)
    }
    return least <= most ? (least + most) / 2 : undefined
  }
  let standoffM = SHOT_NEAREST_M
  let asideM = aimAt(standoffM)
  while (asideM === undefined && standoffM < SHOT_FARTHEST_M) {
    standoffM += 1
    asideM = aimAt(standoffM)
  }
  return {
    standoffM,
    eyeHeight: (0.4 * standoffM) / MOON_RADIUS_M,
    standoff: standoffM / MOON_RADIUS_M,
    targetLift: liftM / MOON_RADIUS_M,
    asideM: asideM ?? 0,
  }
}

// How close the user may then zoom. Inside the standoff, so a drill-in never
// starts already clamped, and never past the 12 m that reads as "close enough"
// for the base at large.
export function heroMinDistanceM(subjectM?: number): number {
  return Math.min(12, heroFraming(subjectM).standoffM * 0.7)
}

// A cinematic, low-angle "from the surface" camera framing for a lat/lon. The
// camera sits just above the ground a short distance away and looks across the
// surface at a point slightly above it (where an on-surface model sits), so the
// lunar horizon falls behind the subject rather than looking straight down.
// All offsets are expressed as fractions of `radius`.
export function surfaceViewFraming(
  lat: number,
  lon: number,
  radius = 1,
  opts?: {
    eyeHeight?: number
    standoff?: number
    targetLift?: number
    bearingRad?: number
    // Where the camera is coming FROM (world space, typically its current
    // position). The framing then stands off on THAT side, so flying to a
    // subject zooms straight in instead of swinging around to a fixed
    // bearing — which parked the camera behind whatever was clicked.
    approachFrom?: Vec3
  }
): { position: Vec3; target: Vec3 } {
  const eyeHeight = (opts?.eyeHeight ?? 0.06) * radius
  const standoff = (opts?.standoff ?? 0.18) * radius
  const targetLift = (opts?.targetLift ?? 0.028) * radius

  const surface = latLonToVector3(lat, lon, radius)
  const n = surfaceNormal(lat, lon) // unit

  // A stable horizontal (tangent) direction at this point; near the poles the
  // world-Y reference degenerates, so fall back to world-Z.
  const ref: Vec3 = Math.abs(n[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]
  let t = norm3(cross3(ref, n))
  if (opts?.approachFrom) {
    // Tangential component of the approach vector: the compass side the
    // camera already sits on, with any radial (overhead) part removed.
    const a = opts.approachFrom
    const v: Vec3 = [a[0] - surface[0], a[1] - surface[1], a[2] - surface[2]]
    const radial = dot3(v, n)
    const tang: Vec3 = [
      v[0] - n[0] * radial,
      v[1] - n[1] * radial,
      v[2] - n[2] * radial,
    ]
    // Straight overhead has no usable bearing — keep the stable fallback.
    if (dot3(tang, tang) > 1e-12) t = norm3(tang)
  } else if (opts?.bearingRad) {
    const b = opts.bearingRad
    const t2 = cross3(n, t) // second tangent, completes the basis
    t = norm3([
      t[0] * Math.cos(b) + t2[0] * Math.sin(b),
      t[1] * Math.cos(b) + t2[1] * Math.sin(b),
      t[2] * Math.cos(b) + t2[2] * Math.sin(b),
    ])
  }

  const target: Vec3 = [
    surface[0] + n[0] * targetLift,
    surface[1] + n[1] * targetLift,
    surface[2] + n[2] * targetLift,
  ]
  const position: Vec3 = [
    surface[0] + n[0] * eyeHeight + t[0] * standoff,
    surface[1] + n[1] * eyeHeight + t[1] * standoff,
    surface[2] + n[2] * eyeHeight + t[2] * standoff,
  ]
  return { position, target }
}

// A framing for a subject that is ABOVE the surface rather than on it — the
// relay satellites, which are the only such subject here.
//
// The eye RISES above the station and stands off to one side, so the shot looks
// DOWN at the spacecraft with the lunar surface filling the frame behind it.
// That is the opposite of what "look up at a satellite" suggests, and it is the
// right way round for two reasons. Against black sky a spacecraft has nothing to
// be seen against and no sense of altitude; against the ground several hundred
// meters below it, it has both. And it is the composition every real photograph
// of a lunar orbiter uses, for exactly that reason.
//
// Offsets are fractions of `stationRadius`, matching the other framings here.
export function skyViewFraming(
  lat: number,
  lon: number,
  // Distance from the sphere centre to the subject — NOT the ground radius.
  stationRadius: number,
  // Direction (from the sphere centre) of what the shot should look back over.
  // The camera stands off on the far side of the subject from this, which is
  // what puts it in the background: pass the settlement's centre and the
  // settlement ends up behind the satellite.
  backdrop: Vec3,
  opts?: { rise?: number; standoff?: number }
): { position: Vec3; target: Vec3 } {
  const rise = (opts?.rise ?? 0.1) * stationRadius
  const standoff = (opts?.standoff ?? 0.09) * stationRadius

  const target = latLonToVector3(lat, lon, stationRadius)
  const n = surfaceNormal(lat, lon)

  // Tangential direction pointing away from the backdrop. The difference of the
  // two unit directions already lies almost in the tangent plane; projecting the
  // radial part out makes it exactly so.
  const b = norm3(backdrop)
  const v: Vec3 = [n[0] - b[0], n[1] - b[1], n[2] - b[2]]
  const radial = dot3(v, n)
  let away: Vec3 = [
    v[0] - n[0] * radial,
    v[1] - n[1] * radial,
    v[2] - n[2] * radial,
  ]
  // A subject directly over the backdrop has no "away" side; any bearing will
  // do, so fall back to a stable tangent as the surface framing does.
  if (dot3(away, away) < 1e-12) {
    const ref: Vec3 = Math.abs(n[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]
    away = cross3(ref, n)
  }
  away = norm3(away)

  return {
    position: [
      target[0] + n[0] * rise + away[0] * standoff,
      target[1] + n[1] * rise + away[1] * standoff,
      target[2] + n[2] * rise + away[2] * standoff,
    ],
    target,
  }
}
