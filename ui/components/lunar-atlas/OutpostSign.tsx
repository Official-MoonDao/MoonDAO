// A signpost to a district that stands out of town.
//
// The landing ground and the reactors are a kilometre from the habitats, on purpose (see
// OUTPOST_MIN_M in baseplan.ts), so from the town they are out of frame or too far off
// for their beacon to be seen. This says which way they are and how far, at the edge of
// the picture when they are outside it and over the place itself when they are inside.
import { Html } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import { NOTHING_COVERED, type Covered } from '@/lib/lunar-atlas/clearView'
import { M_TO_UNITS } from '@/lib/lunar-atlas/southpole'
import label from './SceneLabel.module.css'

// Nearer than this the district's own beacon does the job.
const NEAR_M = 420
// Farther than this the whole ridge is in frame and a sign to it is noise.
const FAR_M = 6000
const EDGE_PX = 12
// Where an edge sign hangs, as a share of the height the page's panel leaves free: level
// with the town in the opening view.
const EDGE_HEIGHT = 0.6
// Over a phone's sheet there is no room beside the town, so it hangs in the sky above it.
const SKY_HEIGHT = 0.3

const FORWARD = new THREE.Vector3()
const LOCAL = new THREE.Vector3()
const ON_SCREEN = new THREE.Vector3()

export default function OutpostSign({
  at,
  name,
  distanceKm,
  opacity,
  onSelect,
  onHover,
  covered = NOTHING_COVERED,
}: {
  at: THREE.Vector3
  name: string
  distanceKm: string
  opacity: number
  onSelect: () => void
  onHover: (hovered: boolean) => void
  covered?: Covered
}) {
  const { camera, size } = useThree()
  const anchor = useRef<THREE.Group>(null)
  const button = useRef<HTMLButtonElement>(null)
  const left = useRef<HTMLSpanElement>(null)
  const right = useRef<HTMLSpanElement>(null)
  const drawn = useRef('')

  useFrame(() => {
    const g = anchor.current
    const el = button.current
    if (!g || !el) return
    // Html hides itself when its own anchor is behind the eye, which is where the thing it
    // points at often is. So the anchor rides ahead of the camera.
    g.position
      .copy(camera.position)
      .addScaledVector(camera.getWorldDirection(FORWARD), M_TO_UNITS * 20)

    LOCAL.copy(at).applyMatrix4(camera.matrixWorldInverse)
    const rangeM = LOCAL.length() / M_TO_UNITS
    const ahead = LOCAL.z < 0
    // Through the camera's own lens, which the page slides clear of its panel.
    ON_SCREEN.copy(LOCAL).applyMatrix4(camera.projectionMatrix)
    const leftPx = covered.left * size.width
    const freePx = size.width - leftPx
    const freeHigh = size.height * (1 - covered.bottom)
    const atX = ahead ? ((ON_SCREEN.x + 1) / 2) * size.width : Math.sign(LOCAL.x) * 1e6
    const atY = ((1 - ON_SCREEN.y) / 2) * size.height
    const margin = freePx * 0.03
    const inside =
      ahead &&
      atX > leftPx + margin &&
      atX < size.width - margin &&
      atY > size.height * 0.03 &&
      atY < freeHigh
    const side = inside ? 0 : Math.sign(atX - (leftPx + freePx / 2)) || 1
    const px = inside
      ? Math.round(atX)
      : side < 0
      ? Math.round(leftPx) + EDGE_PX
      : size.width - EDGE_PX
    const py = Math.round(inside ? atY : (covered.bottom > 0 ? SKY_HEIGHT : EDGE_HEIGHT) * freeHigh)
    const show = rangeM > NEAR_M && rangeM < FAR_M

    const key = `${px},${py},${side},${show}`
    if (key === drawn.current) return
    drawn.current = key
    el.style.visibility = show ? 'visible' : 'hidden'
    el.style.transform = `translate(${px}px, ${py}px) translate(${
      side === 0 ? '-50%, -100%' : side < 0 ? '0, -50%' : '-100%, -50%'
    })`
    if (left.current) left.current.style.display = side < 0 ? 'inline' : 'none'
    if (right.current) right.current.style.display = side > 0 ? 'inline' : 'none'
  })

  return (
    <group ref={anchor}>
      <Html
        calculatePosition={() => [0, 0]}
        zIndexRange={[15, 0]}
        style={{ pointerEvents: 'none', width: 0, height: 0 }}
      >
        <button
          ref={button}
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onSelect()
          }}
          onPointerEnter={() => onHover(true)}
          onPointerLeave={() => onHover(false)}
          style={{ opacity, visibility: 'hidden' }}
          className={`${label.label} ${label.sign}`}
        >
          <span ref={left} aria-hidden style={{ display: 'none' }}>
            ←
          </span>
          {name}
          <span className={label.far}>{distanceKm} km</span>
          <span ref={right} aria-hidden style={{ display: 'none' }}>
            →
          </span>
        </button>
      </Html>
    </group>
  )
}
