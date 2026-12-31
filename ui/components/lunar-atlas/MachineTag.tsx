// The name over a machine in the 3D base, with its chance of winning once a market prices it.
import { Html } from '@react-three/drei'
import { Fragment, useEffect, useRef } from 'react'
import * as THREE from 'three'
import {
  NOTHING_COVERED,
  TAG_LIFT,
  nudge,
  tagPlace,
  type Box,
  type Covered,
} from '@/lib/lunar-atlas/clearView'
import label from './SceneLabel.module.css'

// Reused by every name on every frame.
const AT = new THREE.Vector3()
// Where the names are on the screen, by machine. Each makes way for the ones before it in
// the alphabet, so two never step aside for each other.
const PLACED = new Map<string, Box>()

export default function MachineTag({
  id,
  position,
  name,
  chance,
  called,
  covered = NOTHING_COVERED,
  onSelect,
}: {
  id: string
  position: THREE.Vector3
  name: string
  chance?: number
  // Picked out: hovered, or chosen from the list.
  called: boolean
  covered?: Covered
  onSelect?: () => void
}) {
  const tag = useRef<HTMLButtonElement>(null)
  useEffect(() => () => void PLACED.delete(id), [id])

  const place = (
    at: THREE.Object3D,
    camera: THREE.Camera,
    view: { width: number; height: number }
  ): [number, number] => {
    AT.setFromMatrixPosition(at.matrixWorld).project(camera)
    const width = tag.current?.offsetWidth ?? 0
    const height = tag.current?.offsetHeight ?? 0
    const { x, y } = tagPlace(
      { x: ((AT.x + 1) / 2) * view.width, y: ((1 - AT.y) / 2) * view.height },
      { width, height },
      { width: view.width, covered }
    )
    // Not drawn yet, or behind the camera.
    if (!width || AT.z > 1) {
      PLACED.delete(id)
      return [x, y]
    }
    const bottom = y - TAG_LIFT
    const box = { left: x - width / 2, right: x + width / 2, top: bottom - height, bottom }
    const by = nudge(
      box,
      [...PLACED].filter(([other]) => other < id).map(([, taken]) => taken)
    )
    PLACED.set(id, { ...box, top: box.top + by, bottom: box.bottom + by })
    tag.current?.style.setProperty('--nudge', `${by.toFixed(1)}px`)
    return [x, y]
  }

  return (
    <Html
      position={position}
      center
      calculatePosition={place}
      zIndexRange={[20, 0]}
      style={{ pointerEvents: 'none' }}
    >
      {/* It hangs above the machine instead of over the middle of it: a 26 cm rover is a few
          pixels tall under a name of about 26. */}
      <div style={{ transform: `translateY(calc(-50% - ${TAG_LIFT}px))` }}>
        {/* A 38 cm rover is a hard thing to hit with a thumb. Its name isn't. The list in
            the panel does the same for a keyboard. */}
        <button
          ref={tag}
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.stopPropagation()
            onSelect?.()
          }}
          className={`${label.label} ${label.machine}`}
          data-called={called}
        >
          {/* A long name takes two lines on a phone. "Am-241" stays in one piece. */}
          <span>
            {name.split(' ').map((word, i) => (
              <Fragment key={i}>
                {i > 0 && ' '}
                <span className={label.word}>{word}</span>
              </Fragment>
            ))}
          </span>
          {chance !== undefined && <b>{Math.round(chance * 100)}%</b>}
        </button>
      </div>
    </Html>
  )
}
