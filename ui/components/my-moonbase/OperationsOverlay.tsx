// The operations report, drawn on the plot: which roads carry power, where the
// blast, reactor and comms zones fall, and how each piece of hardware is doing.
//
// Nothing here takes a pointer event. The ground under it does.

import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import {
  CELL_M,
  GRID_CELLS,
  cellCenterM,
  cellEdgeM,
  footprintCenterM,
  parseCellKey,
  type MoonbaseLayout,
} from '@/lib/my-moonbase/grid'
import type { ItemState, OperationsReport, Zone } from '@/lib/my-moonbase/operations'

const POWERED = '#34d399'
const SOLAR = '#fcd34d'
const UNPOWERED = '#f87171'
const BLAST = '#f87171'
const REACTOR = '#fb923c'
const COMMS = '#67e8f9'

const STATE_COLOR: Record<ItemState, string> = {
  running: POWERED,
  limited: SOLAR,
  off: UNPOWERED,
}

const MAX_ROAD_TILES = GRID_CELLS * GRID_CELLS
const NO_RAYCAST = () => null
const FLAT: [number, number, number] = [-Math.PI / 2, 0, 0]

// A stripe down the middle of every road tile, colored by the power it carries.
function RoadPower({ roadPower }: { roadPower: ReadonlyMap<string, number> }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const matrix = new THREE.Matrix4()
    const color = new THREE.Color()
    let count = 0
    for (const [key, power] of roadPower) {
      const cell = parseCellKey(key)
      if (!cell || count >= MAX_ROAD_TILES) continue
      const c = cellCenterM(cell)
      matrix.makeTranslation(c.x, 0.2, c.z)
      mesh.setMatrixAt(count, matrix)
      mesh.setColorAt(count, color.set(power >= 1 ? POWERED : power > 0 ? SOLAR : UNPOWERED))
      count++
    }
    mesh.count = count
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  }, [roadPower])
  return (
    <instancedMesh
      ref={ref}
      args={[undefined, undefined, MAX_ROAD_TILES]}
      frustumCulled={false}
      raycast={NO_RAYCAST}
      renderOrder={2}
    >
      <boxGeometry args={[CELL_M * 0.42, 0.04, CELL_M * 0.42]} />
      <meshBasicMaterial transparent opacity={0.85} depthWrite={false} toneMapped={false} />
    </instancedMesh>
  )
}

function ZoneRing({
  zone,
  color,
  fill,
  lift,
}: {
  zone: Zone
  color: string
  fill: number
  lift: number
}) {
  const radiusM = zone.radius * CELL_M
  return (
    <group position={[cellEdgeM(zone.x), lift, cellEdgeM(zone.z)]} rotation={FLAT}>
      <mesh raycast={NO_RAYCAST} renderOrder={2}>
        <circleGeometry args={[radiusM, 72]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={fill}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh raycast={NO_RAYCAST} renderOrder={3}>
        <ringGeometry args={[Math.max(0, radiusM - 0.7), radiusM, 96]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.9}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}

export default function OperationsOverlay({
  layout,
  report,
}: {
  layout: MoonbaseLayout
  report: OperationsReport
}) {
  const marks = useMemo(
    () =>
      layout.items.flatMap((item) => {
        const state = report.items.get(item.id)
        if (!state) return []
        const center = footprintCenterM(item.x, item.z, item.span)
        return [{ id: item.id, x: center.x, z: center.z, edge: item.span * CELL_M - 0.3, state }]
      }),
    [layout.items, report.items]
  )
  return (
    <group>
      <RoadPower roadPower={report.roadPower} />
      {report.commsZones.map((zone) => (
        // An antenna with no power reaches nothing, so its ring is not drawn as coverage.
        <ZoneRing
          key={`comms:${zone.itemId}`}
          zone={zone}
          color={COMMS}
          fill={zone.eased ? 0.05 : 0}
          lift={0.07}
        />
      ))}
      {report.reactorZones.map((zone) => (
        <ZoneRing key={`reactor:${zone.itemId}`} zone={zone} color={REACTOR} fill={0.12} lift={0.09} />
      ))}
      {report.blastZones.map((zone) => (
        <ZoneRing key={`blast:${zone.itemId}`} zone={zone} color={BLAST} fill={0.14} lift={0.11} />
      ))}
      {marks.map((mark) => (
        <mesh
          key={mark.id}
          position={[mark.x, 0.14, mark.z]}
          rotation={FLAT}
          raycast={NO_RAYCAST}
          renderOrder={3}
        >
          <planeGeometry args={[mark.edge, mark.edge]} />
          <meshBasicMaterial
            color={STATE_COLOR[mark.state]}
            transparent
            opacity={0.3}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  )
}
