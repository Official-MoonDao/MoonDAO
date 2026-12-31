import { useFrame, useThree } from '@react-three/fiber'
import dynamic from 'next/dynamic'
import { useCallback, useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { STAGE_CAMERA, STAGE_MARKS, stageGround, type StageStep } from '@/lib/home/moonBaseStage'
import { projectById, SEED_ATLAS } from '@/lib/lunar-atlas'
import { dirAt, useSitedColony } from '@/lib/lunar-atlas/colonyLayout'
import { latLonToVector3, surfaceNormal } from '@/lib/lunar-atlas/geo'
import { capCenterLatLon, capOffsetLatLon, M_TO_UNITS } from '@/lib/lunar-atlas/southpole'
import { GLOBE_RADIUS } from '@/lib/lunar-atlas/textures'
import type { Project } from '@/lib/lunar-atlas/types'
import { EARTH_ANGULAR_RADIUS_RAD, EARTH_PORTRAIT_SCALE } from '@/components/lunar-atlas/EarthGlobe'
import useTerrainSampler from '@/components/lunar-atlas/useTerrainSampler'

const MoonGlobe = dynamic(() => import('@/components/lunar-atlas/MoonGlobe'), { ssr: false })

/**
 * `beauty` is the picture. `normals` paints every surface by the way it faces, which is
 * what the outlines are traced from. `matte` is white wherever there is ground or
 * hardware, so the script can tell them from the sky.
 */
export type StagePass = 'beauty' | 'normals' | 'matte'

export type StageShot = {
  /** Steps whose machines are standing. */
  steps: StageStep[]
  /** The town behind them. */
  town: boolean
  night: boolean
  pass: StagePass
}

// Midway round the year the sun never clears this ridge, whatever the hour.
const NIGHT = { lunarDay: 0, season: 0.5 }

function CameraAndPass({ pass }: { pass: StagePass }) {
  const { camera, gl, scene } = useThree()
  const radiusAt = useTerrainSampler()
  const override = useMemo(
    () => ({
      normals: new THREE.MeshNormalMaterial({ side: THREE.DoubleSide }),
      matte: new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }),
    }),
    []
  )

  useFrame(() => {
    if (!radiusAt) return
    const point = (aheadM: number, heightM: number) => {
      const { east, north } = stageGround(aheadM, 0)
      const ll = capOffsetLatLon(east, north)
      const { east: ce, north: cn } = stageGround(0, 0)
      const eye = capOffsetLatLon(ce, cn)
      const ground = radiusAt(eye.lat, eye.lon)
      return new THREE.Vector3(...latLonToVector3(ll.lat, ll.lon, ground + heightM * M_TO_UNITS))
    }
    const c = capCenterLatLon()
    const cam = camera as THREE.PerspectiveCamera
    const { heightM, pitchDeg, fov } = STAGE_CAMERA
    cam.up.set(...surfaceNormal(c.lat, c.lon))
    cam.position.copy(point(0, heightM))
    cam.lookAt(point(100, heightM + 100 * Math.tan((pitchDeg * Math.PI) / 180)))
    cam.fov = fov
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()

    const w = window as any
    w.__frames = (w.__frames ?? 0) + 1
    w.__marks = STAGE_MARKS.map((mark) => {
      const { east, north } = stageGround(mark.aheadM, mark.rightM)
      const ll = capOffsetLatLon(east, north)
      const v = new THREE.Vector3(...latLonToVector3(ll.lat, ll.lon, radiusAt(ll.lat, ll.lon)))
      v.project(cam)
      return { id: mark.projectId, step: mark.step, x: (v.x + 1) * 50, y: (1 - v.y) * 50 }
    })
    // Rocks, terrain and models stream in for a while after the globe says it is ready.
    let objects = 0
    const at = new THREE.Vector3()
    scene.traverse((o) => {
      objects++
      if (o.getWorldPosition(at).length() < GLOBE_RADIUS * 4) return
      at.project(cam)
      w.__earth = {
        x: (at.x + 1) * 50,
        y: (1 - at.y) * 50,
        angle: Math.atan(Math.tan(EARTH_ANGULAR_RADIUS_RAD) * EARTH_PORTRAIT_SCALE),
        fov,
      }
    })
    w.__streamed = `${objects}/${gl.info.memory.textures}`
  }, 0.5)

  // The two working passes are drawn over the finished frame, straight to the screen:
  // tone mapping and bloom would change the values the script reads back.
  useFrame(() => {
    if (pass === 'beauty') return
    const hidden: THREE.Object3D[] = []
    const at = new THREE.Vector3()
    scene.traverse((o) => {
      // The sky draws first, at negative render orders. Earth is a long way off.
      const sky = o.renderOrder < 0 || o.getWorldPosition(at).length() > GLOBE_RADIUS * 4
      // The stains round each machine are flat decals with no normals to draw.
      const flat = o instanceof THREE.Mesh && !o.geometry.attributes.normal
      // Pools of lamplight hang just over the ground and can't be seen by day. Painted
      // solid, they would stand above the horizon as hills.
      const glow =
        o instanceof THREE.Mesh &&
        [o.material].flat().some((m) => m.blending === THREE.AdditiveBlending)
      if ((sky || flat || glow) && o.visible) hidden.push(o)
    })
    for (const o of hidden) o.visible = false
    scene.overrideMaterial = override[pass]
    gl.setRenderTarget(null)
    gl.setClearColor('#000000', 1)
    gl.clear()
    gl.render(scene, camera)
    scene.overrideMaterial = null
    for (const o of hidden) o.visible = true
  }, 2)
  return null
}

/** Moon Base Zero with the homepage's line-up standing in front of it. */
export default function HomeStage() {
  const [shot, setShot] = useState<StageShot>({
    steps: ['land', 'drive', 'water', 'night'],
    town: true,
    night: false,
    pass: 'beauty',
  })
  const { layout, sitedTrees } = useSitedColony(SEED_ATLAS.projects, SEED_ATLAS.sharedGoals)

  useEffect(() => {
    ;(window as any).__setShot = (next: StageShot) => {
      ;(window as any).__frames = 0
      setShot(next)
    }
  }, [])

  // Everything in the line-up stands as scenery: no name card, no district, and no
  // second copy of the rovers driving round the town.
  const staged = useMemo(() => {
    const plots = new Map(layout.plots)
    const [slot] = [...plots.values()].map((plot) => plot.slot)
    const scenery = layout.scenery.filter(
      (item) => !STAGE_MARKS.some((mark) => mark.projectId === item.project.id)
    )
    for (const mark of STAGE_MARKS) {
      const project = projectById(SEED_ATLAS, mark.projectId)
      if (!project) throw new Error(`${mark.projectId} is not in the atlas`)
      const { east, north } = stageGround(mark.aheadM, mark.rightM)
      plots.delete(mark.projectId)
      // VIPER has a mark of its own, so MK1 stands without it.
      scenery.push({ project, dir: dirAt(east, north), slot, alone: true })
    }
    return { ...layout, plots, scenery }
  }, [layout])

  const stepOf = useMemo(() => new Map(STAGE_MARKS.map((m) => [m.projectId, m.step])), [])
  const style = useCallback(
    (project: Project) => {
      const step = stepOf.get(project.id)
      const visible = step ? shot.steps.includes(step) : shot.town
      return { visible, opacity: visible ? 1 : 0 }
    },
    [shot.steps, shot.town, stepOf]
  )

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: '#000' }}>
      <MoonGlobe
        trees={sitedTrees}
        organizations={SEED_ATLAS.organizations}
        layout={staged}
        getProjectStyle={style}
        cinematic
        interactive={false}
        sunPhase={shot.night ? NIGHT : undefined}
        onReady={() => ((window as any).__ready = true)}
      >
        <CameraAndPass pass={shot.pass} />
      </MoonGlobe>
    </div>
  )
}
