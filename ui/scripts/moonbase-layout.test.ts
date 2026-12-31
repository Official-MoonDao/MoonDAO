/// <reference types="node" />
/// <reference types="mocha" />
/// <reference types="@react-three/fiber" />
import assert from 'assert'
import { BoxGeometry, Group, Mesh, PerspectiveCamera, Vector3 } from 'three'
import { SEED_ATLAS, projectById } from '../lib/lunar-atlas'
import { CREWED_PAD_R_M, crewedPadOf } from '../lib/lunar-atlas/baseplan'
import {
  clearOf,
  coveredBy,
  lensShift,
  nudge,
  placeName,
  slideLens,
  TAG_LIFT,
  tagPlace,
  type Names,
} from '../lib/lunar-atlas/clearView'
import { buildColonyLayout, raceShot } from '../lib/lunar-atlas/colonyLayout'
import { plotGroundM } from '../lib/lunar-atlas/footprints'
import { latLonToVector3, MOON_RADIUS_M } from '../lib/lunar-atlas/geo'
import { modelTop } from '../lib/lunar-atlas/modelTop'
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
  // The 3D view under the header, and the panel an open race lies in: down the left of a wide
  // screen, along the bottom of a phone. See BasePanel.module.css.
  const SCREENS = [
    { name: 'large desktop', width: 1920, height: 1016, right: 440, top: 24, bottomSheet: false },
    { name: 'laptop', width: 1280, height: 736, right: 404, top: 20, bottomSheet: false },
    { name: 'tablet', width: 820, height: 1116, right: 349, top: 13, bottomSheet: false },
    { name: 'phone', width: 390, height: 780, right: 390, top: 290, bottomSheet: true },
  ]
  for (const screen of SCREENS)
    it(`opens each race with every one of its machines clear of the panel, ${screen.name}`, () => {
      const dot = (a: readonly number[], b: readonly number[]) =>
        a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
      const { width, height } = screen
      const covered = coveredBy(screen, screen)
      const slide = lensShift(covered)
      for (const race of races) {
        const shot = raceShot(race.raceId, layout, projects, clearOf(screen, covered))
        assert.ok(shot, race.raceId)
        if (!shot!.framing) continue
        const near = capLocalDirection(shot!.fromDeg, 0)
        const right = capLocalDirection(shot!.fromDeg + 90, 0)
        const aim = latLonToVector3(shot!.lat, shot!.lon, 1)
        const { standoffM, eyeHeight, targetLift } = shot!.framing!
        // The scene's own lens, over the aim: right is +x and toward the camera is +z.
        const camera = new PerspectiveCamera(42, width / height, 0.1, 5000)
        camera.position.set(0, eyeHeight * MOON_RADIUS_M, standoffM)
        camera.lookAt(0, targetLift * MOON_RADIUS_M, 0)
        slideLens(camera, slide)
        camera.updateMatrixWorld()
        const onlyCrewed = race.projects.every((p) => crewedPadOf(p.id))
        let seen = 0
        for (const p of race.projects) {
          const plot = layout.plots.get(p.id)
          if (!plot || (crewedPadOf(p.id) ? !onlyCrewed : plot.raceId !== race.raceId)) continue
          seen += 1
          const off = plot.dir.map((v, i) => (v - aim[i]) * MOON_RADIUS_M)
          const awayM = standoffM - dot(off, near)
          assert.ok(awayM > 0, `${p.id} is behind the camera`)
          const seenAt = new Vector3(dot(off, right), 0, dot(off, near)).project(camera)
          const x = (width * (1 + seenAt.x)) / 2
          const y = (height * (1 - seenAt.y)) / 2
          const at = `${p.id} is at ${x.toFixed(0)}, ${y.toFixed(0)} px, ${race.raceId}`
          assert.ok(x > covered.left * width && x < width, at)
          assert.ok(y > 0 && y < height * (1 - covered.bottom), at)
        }
        assert.ok(seen >= 2, `${race.raceId} opens on ${seen} of its machines`)
      }
    })

  it('slides the lens without stretching the picture', () => {
    for (const { width, height } of SCREENS) {
      const across = (camera: PerspectiveCamera) => {
        camera.updateMatrixWorld()
        const [a, b] = [-1, 1].map((x) => new Vector3(x, 0, -20).project(camera))
        return { wide: b.x - a.x, middle: (a.x + b.x) / 2, y: a.y }
      }
      const still = across(new PerspectiveCamera(42, width / height, 0.1, 5000))
      const slid = new PerspectiveCamera(42, width / height, 0.1, 5000)
      slideLens(slid, { right: 0.15, up: 0.2 })
      const now = across(slid)
      assert.ok(Math.abs(now.wide - still.wide) < 1e-9, `${width}x${height}: ${now.wide}`)
      // Half a window is 1, so shares of the window count double.
      assert.ok(Math.abs(now.middle - 0.3) < 1e-9 && Math.abs(now.y - 0.4) < 1e-9)
    }
  })

  it('keeps the name of a machine at the edge readable', () => {
    const tag = { width: 120, height: 26 }
    const phone = { width: 390, covered: { left: 0, bottom: 0.6 } }
    const desktop = { width: 1440, covered: { left: 0.3, bottom: 0 } }
    const box = (at: { x: number; y: number }, view: typeof phone) => {
      const { x, y } = tagPlace(at, tag, view)
      const bottom = y - TAG_LIFT
      return { left: x - 60, right: x + 60, top: bottom - tag.height, bottom }
    }
    for (const view of [phone, desktop]) {
      const from = view.covered.left * view.width
      // The "Hide panels" button: 12 or 24 px off the corner.
      const button = view === phone ? { left: 334, bottom: 56 } : { left: 1272, bottom: 68 }
      for (const x of [0, 0.05, 0.16, 0.5, 0.9, 0.97, 1].map((s) => from + s * (view.width - from)))
        for (const y of [-40, 0, 30, 90, 200]) {
          const b = box({ x, y }, view)
          const at = `${x.toFixed(0)}, ${y} puts a name at ${JSON.stringify(b)}`
          assert.ok(b.left >= from && b.right <= view.width && b.top >= 0, at)
          assert.ok(b.right <= button.left || b.top >= button.bottom, at)
        }
    }
    // In the open it stays right over its machine.
    assert.deepEqual(tagPlace({ x: 195, y: 150 }, tag, phone), { x: 195, y: 150 })
    // It leaves with its machine, without a jump.
    assert.ok(box({ x: -200, y: 150 }, phone).right < 0)
    assert.ok(box({ x: 195, y: -200 }, phone).bottom < 0)
    for (let y = -120; y < 200; y += 1) {
      const [a, b] = [y, y + 1].map((v) => tagPlace({ x: 380, y: v }, tag, phone))
      assert.ok(Math.abs(a.x - b.x) < 5 && Math.abs(a.y - b.y) < 2, `a jump at ${y}`)
    }
  })

  it('hangs a name by how tall a machine stands, not how long it is', () => {
    // A rover 4 m long and 1 m high, on the ground at the south pole, where up is -y.
    const up = new Vector3(0, -1, 0)
    const model = new Group()
    assert.equal(modelTop(model, up), undefined)
    const rover = new Mesh(new BoxGeometry(4, 1, 2))
    rover.position.set(300, -1000.5, 200)
    model.add(rover)
    assert.equal(modelTop(model, up), 1001)
  })

  it('keeps two names from covering each other', () => {
    const name = (left: number, top: number) => ({
      left,
      right: left + 120,
      top,
      bottom: top + 26,
    })
    const other = name(0, 100)
    assert.equal(nudge(other, []), 0)
    assert.equal(nudge(other, [name(130, 100)]), 0)
    for (const top of [80, 95, 100, 105, 120]) {
      const by = nudge(name(60, top), [other])
      assert.ok(top + by >= other.bottom || top + 26 + by <= other.top, `${top} moves ${by}`)
      assert.ok(Math.abs(by) <= 30, `${top} moves ${by}`)
    }
    // At the top of the view the only way is down.
    assert.ok(nudge(name(60, 4), [name(0, 10)]) > 0)
    // Boxed in, it stays with its machine instead of wandering off.
    const wall = [40, 66, 92, 118, 144, 170].map((top) => name(0, top))
    assert.equal(nudge(name(60, 100), wall), 0)
  })

  it('moves the lower of two names, whichever is drawn first', () => {
    // A name of two lines at the top edge, and a short one it hangs over.
    const top = { left: 190, right: 330, top: 6, bottom: 46 }
    const low = { left: 185, right: 243, top: 38, bottom: 62 }
    for (const order of [
      ['a', 'b'],
      ['b', 'a'],
    ]) {
      const names: Names = new Map()
      // Twice, as the scene does on every frame: the first to be drawn has nobody to see yet.
      for (let frame = 0; frame < 2; frame += 1)
        for (const id of order) placeName(names, id, id === 'a' ? low : top)
      assert.equal(names.get('b')!.box.top, top.top)
      assert.ok(names.get('a')!.box.top >= top.bottom)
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
