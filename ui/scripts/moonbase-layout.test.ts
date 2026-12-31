/// <reference types="node" />
/// <reference types="mocha" />
/// <reference types="@react-three/fiber" />
import assert from 'assert'
import { SEED_ATLAS, projectById } from '../lib/lunar-atlas'
import { CREWED_PAD_R_M, crewedPadOf } from '../lib/lunar-atlas/baseplan'
import { buildColonyLayout, raceShot } from '../lib/lunar-atlas/colonyLayout'
import { plotGroundM } from '../lib/lunar-atlas/footprints'
import { latLonToVector3, MOON_RADIUS_M } from '../lib/lunar-atlas/geo'
import { buildTechTrees } from '../lib/lunar-atlas/selectors'
import { capLocalDirection } from '../lib/lunar-atlas/southpole'
import {
  CARRIED_BY,
  SAME_VEHICLE,
  hasOwnModel,
  plotRadiusM,
} from '../components/lunar-atlas/ProjectModel'
import { MACHINES } from '../components/lunar-atlas/models'

const { projects, sharedGoals } = SEED_ATLAS
const races = buildTechTrees(projects, sharedGoals)
  .filter((t) => t.goal)
  .map((t) => ({ ...t, projects: t.projects.filter((p) => t.goal!.projectIds.includes(p.id)) }))
const layout = buildColonyLayout(races)

const metersApart = (a: readonly number[], b: readonly number[]) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * MOON_RADIUS_M

describe('Moon Base Zero, as laid out', () => {
  it('gives every race ground of its own', () => {
    for (const race of races) {
      assert.ok(layout.districts.get(race.raceId), race.raceId)
      const theirs = [...layout.plots.values()].filter((plot) => plot.raceId === race.raceId)
      assert.ok(theirs.length > 0, `${race.raceId} has nothing standing in it`)
    }
  })

  it('draws every competitor, once, as itself', () => {
    for (const race of races) {
      for (const p of race.projects) {
        assert.ok(hasOwnModel(p) || p.type === 'mass_driver', `${p.id} has a model of its own`)
        // VIPER stands beside the lander that carries it, and IM-4 is a Nova-C.
        const host = CARRIED_BY[p.id] ?? SAME_VEHICLE[p.id] ?? p.id
        assert.ok(layout.plots.has(host), `${p.id} stands somewhere`)
      }
    }
    for (const { project } of layout.scenery) {
      assert.ok(!layout.plots.has(project.id), `${project.id} is drawn twice`)
    }
  })

  it('stands nothing inside anything else', () => {
    const lots = [...layout.plots].map(([id, plot]) => ({
      id,
      dir: plot.dir,
      radiusM: plotRadiusM(projectById(SEED_ATLAS, id)!),
    }))
    lots.forEach((a, i) => {
      for (const b of lots.slice(i + 1)) {
        const gap = metersApart(a.dir, b.dir) - a.radiusM - b.radiusM
        assert.ok(gap > 1, `${a.id} and ${b.id} are ${gap.toFixed(1)} m apart`)
      }
    })
  })

  it('gives each machine room for what is really drawn', () => {
    for (const [id, machine] of Object.entries(MACHINES)) {
      const project = projectById(SEED_ATLAS, id)
      if (!project) continue
      const radiusM = plotGroundM(project)
      assert.ok(radiusM, `${id} has no footprint`)
      assert.strictEqual(radiusM, plotRadiusM(project), id)
      // Nothing is wider than twice its largest dimension, or an empty lot.
      if (!crewedPadOf(id) && project.type !== 'lander') {
        assert.ok(radiusM! < machine.sizeM, `${id} keeps ${radiusM} m for ${machine.sizeM} m`)
      }
    }
  })

  // The camera's own numbers: a 42 degree lens, on a screen 1440 by 900 where the race's card
  // ends 408 px from the left edge and the list of races starts 280 px from the right.
  it('opens each race with every one of its machines clear of the page', () => {
    const half = Math.tan((21 * Math.PI) / 180)
    const dot = (a: readonly number[], b: readonly number[]) =>
      a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
    for (const race of races) {
      const shot = raceShot(race.raceId, layout, projects)
      assert.ok(shot, race.raceId)
      if (!shot!.framing) continue
      const near = capLocalDirection(shot!.fromDeg, 0)
      const right = capLocalDirection(shot!.fromDeg + 90, 0)
      const aim = latLonToVector3(shot!.lat, shot!.lon, 1)
      const { standoffM, eyeHeight, targetLift } = shot!.framing!
      const eyeM = eyeHeight * MOON_RADIUS_M
      const axis = Math.atan2(eyeM - targetLift * MOON_RADIUS_M, standoffM)
      const onlyCrewed = race.projects.every((p) => crewedPadOf(p.id))
      let seen = 0
      for (const p of race.projects) {
        const plot = layout.plots.get(p.id)
        if (!plot || (crewedPadOf(p.id) ? !onlyCrewed : plot.raceId !== race.raceId)) continue
        seen += 1
        const off = plot.dir.map((v, i) => (v - aim[i]) * MOON_RADIUS_M)
        const awayM = standoffM - dot(off, near)
        assert.ok(awayM > 0, `${p.id} is behind the camera`)
        const x = 720 + (dot(off, right) / Math.hypot(awayM, eyeM) / half) * 450
        const y = 450 + (Math.tan(Math.atan2(eyeM, awayM) - axis) / half) * 450
        assert.ok(x > 408 && x < 1160, `${p.id} is at ${x.toFixed(0)} px across, ${race.raceId}`)
        assert.ok(y > 150 && y < 780, `${p.id} is at ${y.toFixed(0)} px down, ${race.raceId}`)
      }
      assert.ok(seen >= 2, `${race.raceId} opens on ${seen} of its machines`)
    }
  })

  it('keeps the crewed landers on their pads', () => {
    for (const id of ['spacex-starship-hls', 'blue-origin-blue-moon-mk2']) {
      const pad = crewedPadOf(id)!
      const spot = layout.plots.get(id) ?? layout.scenery.find((s) => s.project.id === id)
      assert.ok(spot, id)
      assert.ok(Math.hypot(spot!.slot.east - pad.east, spot!.slot.north - pad.north) < 1e-6, id)
      assert.strictEqual(plotRadiusM(projectById(SEED_ATLAS, id)!), CREWED_PAD_R_M)
    }
  })
})
