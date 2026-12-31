// How tall a machine really stands, read off its model. Its listed size is its largest
// dimension, which for a rover or a folded reactor is its length.
import * as THREE from 'three'

const BOX = new THREE.Box3()
const CORNER = new THREE.Vector3()

/** The model's highest point along `up`, or undefined while there is nothing to measure. */
export function modelTop(model: THREE.Object3D, up: THREE.Vector3): number | undefined {
  BOX.setFromObject(model)
  if (BOX.isEmpty()) return undefined
  let top = -Infinity
  for (const x of [BOX.min.x, BOX.max.x])
    for (const y of [BOX.min.y, BOX.max.y])
      for (const z of [BOX.min.z, BOX.max.z]) top = Math.max(top, CORNER.set(x, y, z).dot(up))
  return Number.isFinite(top) ? top : undefined
}
