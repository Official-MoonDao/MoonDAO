// Points of the plan as points of the scene: where a map-frame position is, and how high
// the rendered ground is there. Shared by everything that is laid on the terrain vertex
// by vertex.
import * as THREE from 'three'
import { CREWED_PAD_CORE_RISE_M, CREWED_PAD_R_M, type CrewedPad } from '@/lib/lunar-atlas/baseplan'
import { latLonToVector3, vector3ToLatLon } from '@/lib/lunar-atlas/geo'
import { capOffsetLatLon, M_TO_UNITS } from '@/lib/lunar-atlas/southpole'
import type { RadiusAt } from './useTerrainSampler'

// Clear of the terrain by a little more than the stains, which lie under the earthworks.
export const EARTHWORK_LIFT_M = 0.18

// A point on the plan, as a unit direction in scene space.
export function planDir(eastM: number, northM: number) {
  const ll = capOffsetLatLon(eastM, northM)
  const v = latLonToVector3(ll.lat, ll.lon, 1)
  return new THREE.Vector3(v[0], v[1], v[2]).normalize()
}

// Seats a direction on the rendered terrain, plus a rise in meters.
export function seat(dir: THREE.Vector3, radiusAt: RadiusAt, riseM: number) {
  const ll = vector3ToLatLon([dir.x, dir.y, dir.z])
  return dir.clone().multiplyScalar(radiusAt(ll.lat, ll.lon) + riseM * M_TO_UNITS)
}

// Scene radius of a crewed pad's apron, which is level and stands at the highest ground
// under it.
export function padApronRadius(pad: CrewedPad, radiusAt: RadiusAt): number {
  let max = 0
  for (const r of [0, 9, 18, CREWED_PAD_R_M]) {
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2
      const d = planDir(pad.east + Math.cos(a) * r, pad.north + Math.sin(a) * r)
      const ll = vector3ToLatLon([d.x, d.y, d.z])
      max = Math.max(max, radiusAt(ll.lat, ll.lon))
    }
  }
  return max + EARTHWORK_LIFT_M * M_TO_UNITS
}

// ...and of its thicker core, which is what the lander's feet stand on.
export function padCoreRadius(pad: CrewedPad, radiusAt: RadiusAt): number {
  return padApronRadius(pad, radiusAt) + CREWED_PAD_CORE_RISE_M * M_TO_UNITS
}
