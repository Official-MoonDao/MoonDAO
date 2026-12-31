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
import { M_TO_UNITS } from '@/lib/lunar-atlas/southpole'

// Nearer than this the district's own beacon does the job.
const NEAR_M = 420
// Farther than this the whole ridge is in frame and a sign to it is noise.
const FAR_M = 6000
const EDGE_PX = 12
// Where an edge sign hangs, as a share of the height: level with the town in the opening
// view, clear of the panels above and below it.
const EDGE_HEIGHT = 0.6

const FORWARD = new THREE.Vector3()
const LOCAL = new THREE.Vector3()

export default function OutpostSign({
  at,
  name,
  distanceKm,
  opacity,
  onSelect,
  onHover,
}: {
  at: THREE.Vector3
  name: string
  distanceKm: string
  opacity: number
  onSelect: () => void
  onHover: (hovered: boolean) => void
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

    const cam = camera as THREE.PerspectiveCamera
    LOCAL.copy(at).applyMatrix4(cam.matrixWorldInverse)
    const rangeM = LOCAL.length() / M_TO_UNITS
    const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))
    const ahead = -LOCAL.z
    const x = ahead > 0 ? LOCAL.x / (ahead * tan * cam.aspect) : Math.sign(LOCAL.x) * 9
    const y = ahead > 0 ? LOCAL.y / (ahead * tan) : 9
    const inside = Math.abs(x) < 0.94 && Math.abs(y) < 0.94
    const side = inside ? 0 : Math.sign(x) || 1
    const px = inside
      ? Math.round(((x + 1) / 2) * size.width)
      : side < 0
      ? EDGE_PX
      : size.width - EDGE_PX
    const py = Math.round((inside ? (1 - y) / 2 : EDGE_HEIGHT) * size.height)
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
          className="pointer-events-auto absolute left-0 top-0 whitespace-nowrap rounded-full border border-white/15 bg-black/60 px-3 py-1.5 text-[11px] font-medium leading-none text-white/80 shadow-md backdrop-blur-sm transition-colors hover:border-white/35 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-white/70"
        >
          <span ref={left} aria-hidden style={{ display: 'none' }}>
            ←{' '}
          </span>
          {name} <span className="tabular-nums text-white/50">{distanceKm} km</span>
          <span ref={right} aria-hidden style={{ display: 'none' }}>
            {' '}
            →
          </span>
        </button>
      </Html>
    </group>
  )
}
