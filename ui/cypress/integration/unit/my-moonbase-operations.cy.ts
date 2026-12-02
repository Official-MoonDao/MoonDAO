/**
 * My Moonbase operations: the jobs each race's hardware does, and the
 * placement rules that decide how well a base runs.
 */

import { expect } from 'chai'
import { SEED_ATLAS } from '../../../lib/lunar-atlas/seed'
import { emptyLayout, type MoonbaseLayout, type PlacedItem } from '../../../lib/my-moonbase/grid'
import {
  BLAST_CELLS,
  COMMS_CELLS,
  HAUL_BY_HAND,
  JOBS,
  REACTOR_CELLS,
  analyzeBase,
  assetRoles,
  type Job,
  type OperationsReport,
} from '../../../lib/my-moonbase/operations'
import { isPredictableRace } from '../../../lib/my-moonbase/picks'

// One stand-in piece of hardware per job, named for the job it does.
const ROLES = new Map(
  JOBS.map((def) => [def.id as string, [{ job: def.id, goalId: def.goalIds[0] }]])
)
ROLES.set('crew-rover', [{ job: 'hauling', goalId: 'shared-lunar-rover' }])
ROLES.set('lander-prospector', [
  { job: 'delivery', goalId: 'shared-next-landing' },
  { job: 'prospecting', goalId: 'shared-ice' },
])

const asset = (ref: string, x: number, z: number, span = 1): PlacedItem => ({
  id: ref,
  kind: 'asset',
  ref,
  x,
  z,
  span,
  rot: 0,
})

const decor = (ref: string, x: number, z: number, span = 1): PlacedItem => ({
  id: `${ref}@${x},${z}`,
  kind: 'decor',
  ref,
  x,
  z,
  span,
  rot: 0,
})

/** A straight road along row `z`, from `x0` to `x1` inclusive. */
const road = (z: number, x0: number, x1: number): string[] => {
  const keys: string[] = []
  for (let x = x0; x <= x1; x++) keys.push(`${x},${z}`)
  return keys
}

const base = (items: PlacedItem[], roads: string[] = []): MoonbaseLayout => ({
  ...emptyLayout(),
  items,
  roads,
})

const analyze = (layout: MoonbaseLayout, inactiveIds?: ReadonlySet<string>): OperationsReport =>
  analyzeBase(layout, {
    rolesOf: (ref) => ROLES.get(ref),
    nameOf: (item) => item.ref,
    inactiveIds,
  })

const level = (report: OperationsReport, job: Job): number =>
  report.jobs.find((status) => status.job === job)?.level ?? -1

const kinds = (report: OperationsReport, itemId: string): string[] =>
  report.issues.filter((issue) => issue.itemId === itemId).map((issue) => issue.kind)

describe('My Moonbase operations', () => {
  describe('jobs', () => {
    it('gives every predictable race a job', () => {
      const withJob = new Set(JOBS.flatMap((def) => def.goalIds))
      for (const goal of SEED_ATLAS.sharedGoals.filter(isPredictableRace)) {
        expect(withJob.has(goal.id), goal.id).to.equal(true)
      }
    })

    it('names only races that exist', () => {
      const ids = new Set(SEED_ATLAS.sharedGoals.map((goal) => goal.id))
      for (const def of JOBS) {
        for (const goalId of def.goalIds) expect(ids.has(goalId), goalId).to.equal(true)
      }
    })

    it('gives hardware in two races both jobs', () => {
      const roles = assetRoles(SEED_ATLAS.sharedGoals)
      expect(roles.get('cnsa-change-7')?.map((role) => role.job)).to.have.members([
        'delivery',
        'prospecting',
      ])
      // Two races, one job.
      expect(new Set(roles.get('spacex-starship-hls')?.map((role) => role.job))).to.deep.equal(
        new Set(['delivery'])
      )
    })
  })

  describe('an empty plot', () => {
    it('is 0% operational with nothing to fix', () => {
      const report = analyze(base([]))
      expect(report.percent).to.equal(0)
      expect(report.issues).to.deep.equal([])
      expect(report.jobs.map((status) => status.job)).to.deep.equal(JOBS.map((def) => def.id))
    })
  })

  describe('power', () => {
    it('reaches hardware along a road from a reactor', () => {
      const report = analyze(base([asset('fission', 0, 1), asset('comms', 9, 1)], road(0, 0, 9)))
      expect(level(report, 'comms')).to.equal(1)
      expect(report.roadPower.get('5,0')).to.equal(1)
    })

    it('does not cross a gap in the road', () => {
      const roads = [...road(0, 0, 3), ...road(0, 5, 9)]
      const report = analyze(base([asset('fission', 0, 1), asset('comms', 9, 1)], roads))
      expect(level(report, 'comms')).to.equal(0)
      expect(kinds(report, 'comms')).to.include('no-power')
      expect(report.roadPower.get('7,0')).to.equal(0)
    })

    it('needs a road beside the hardware, not just near it', () => {
      const report = analyze(base([asset('fission', 0, 1), asset('comms', 9, 3)], road(0, 0, 9)))
      expect(level(report, 'comms')).to.equal(0)
      expect(kinds(report, 'comms')).to.deep.equal(['no-road'])
    })

    it('runs at reduced output on solar alone', () => {
      const report = analyze(
        base([decor('solar-array', 0, 1, 2), asset('comms', 9, 1)], road(0, 0, 9))
      )
      expect(level(report, 'comms')).to.equal(0.6)
      expect(kinds(report, 'comms')).to.deep.equal(['solar-only'])
    })

    it('says once that nothing makes power', () => {
      const report = analyze(base([asset('comms', 1, 1), asset('oxygen', 3, 1)], road(0, 0, 9)))
      expect(report.issues.filter((issue) => issue.kind === 'no-power')).to.have.length(0)
      expect(report.issues.filter((issue) => issue.kind === 'no-power-source')).to.have.length(1)
    })

    it('halves a source that stands off the road', () => {
      const report = analyze(base([asset('night', 5, 5)]))
      expect(level(report, 'night')).to.equal(0.5)
    })
  })

  describe('comms', () => {
    const powered = (x: number) =>
      base(
        [asset('fission', 0, 1), asset('comms', 1, 1), asset('hauling', x, 1)],
        road(0, 0, 39)
      )

    it('covers hardware within range', () => {
      expect(level(analyze(powered(1 + COMMS_CELLS)), 'hauling')).to.equal(1)
    })

    it('degrades hardware beyond it', () => {
      const report = analyze(powered(3 + COMMS_CELLS))
      expect(level(report, 'hauling')).to.equal(0.6)
      expect(kinds(report, 'hauling')).to.deep.equal(['out-of-range'])
    })

    it('links nothing without power', () => {
      const report = analyze(base([asset('comms', 1, 1), asset('delivery', 3, 1)], road(0, 0, 9)))
      expect(level(report, 'delivery')).to.equal(0.6)
    })
  })

  describe('blast zones', () => {
    const near = [asset('delivery', 10, 1), asset('night', 12, 1)]

    it('halve hardware beside a lander', () => {
      const report = analyze(base(near, road(0, 0, 20)))
      expect(level(report, 'night')).to.equal(0.5)
      expect(kinds(report, 'night')).to.deep.equal(['blast'])
      expect(report.blastZones).to.have.length(1)
      expect(report.blastZones[0].eased).to.equal(false)
    })

    it('clear at the edge of the zone', () => {
      const report = analyze(
        base([asset('delivery', 10, 1), asset('night', 11 + BLAST_CELLS, 1)], road(0, 0, 20))
      )
      expect(level(report, 'night')).to.equal(1)
    })

    it('shrink once a powered pad builder shares the lander road', () => {
      const report = analyze(base([...near, asset('pads', 14, 1)], road(0, 0, 20)))
      expect(level(report, 'night')).to.equal(1)
      expect(report.blastZones[0].eased).to.equal(true)
    })

    it('stay full when the pad builder is on other roads', () => {
      const roads = [...road(0, 0, 20), ...road(30, 0, 20)]
      const report = analyze(
        base([...near, asset('pads', 5, 31), asset('fission', 20, 31)], roads)
      )
      expect(level(report, 'night')).to.equal(0.5)
      expect(kinds(report, 'pads')).to.include('no-lander-road')
    })

    it('tell the visitor how far to move', () => {
      const report = analyze(base(near, road(0, 0, 20)))
      // One cell of gap, a five cell zone: four more to go.
      expect(report.issues[0].text).to.contain('4 cells')
    })
  })

  describe('reactors', () => {
    const beside = [asset('fission', 10, 1), asset('habitat', 15, 1), asset('delivery', 28, 1)]

    it('halve a habitat that stands too close', () => {
      const report = analyze(base(beside, road(0, 0, 30)))
      expect(kinds(report, 'habitat')).to.include('reactor')
      expect(report.reactorZones[0].radius).to.equal(0.5 + REACTOR_CELLS)
    })

    it('leave other hardware alone', () => {
      const report = analyze(
        base([asset('fission', 10, 1), asset('oxygen', 12, 1), asset('delivery', 14, 1)], road(0, 0, 30))
      )
      expect(kinds(report, 'oxygen')).to.not.include('reactor')
    })

    it('are shielded by four pallets of bricks', () => {
      const bricks = [decor('bricks', 9, 1), decor('bricks', 9, 2), decor('bricks', 10, 2), decor('bricks', 11, 2)]
      const report = analyze(base([...beside, ...bricks], road(0, 0, 30)))
      expect(kinds(report, 'habitat')).to.not.include('reactor')
      expect(report.reactorZones[0].eased).to.equal(true)
    })
  })

  describe('hauling', () => {
    const far = HAUL_BY_HAND + 6

    it('carries cargo a short way by hand', () => {
      const report = analyze(
        base([asset('delivery', 0, 1), asset('fission', 2, 1), asset('oxygen', 6, 1)], road(0, 0, 39))
      )
      expect(kinds(report, 'oxygen')).to.not.include('haul')
    })

    it('falls short without a rover', () => {
      const report = analyze(
        base([asset('delivery', 0, 1), asset('fission', 2, 1), asset('oxygen', far, 1)], road(0, 0, 39))
      )
      expect(kinds(report, 'oxygen')).to.include('haul')
    })

    it('reaches with a rover on the roads', () => {
      const report = analyze(
        base(
          [asset('delivery', 0, 1), asset('fission', 2, 1), asset('hauling', 4, 1), asset('oxygen', far, 1)],
          road(0, 0, 39)
        )
      )
      expect(kinds(report, 'oxygen')).to.not.include('haul')
    })

    it('reaches further with a crew rover', () => {
      const items = (rover: string) => [
        asset('delivery', 0, 1),
        asset('fission', 2, 1),
        asset(rover, 4, 1),
        asset('oxygen', 38, 1),
      ]
      expect(kinds(analyze(base(items('hauling'), road(0, 0, 39))), 'oxygen')).to.include('haul')
      expect(kinds(analyze(base(items('crew-rover'), road(0, 0, 39))), 'oxygen')).to.not.include('haul')
    })

    it('needs a lander to haul from', () => {
      const report = analyze(base([asset('fission', 2, 1), asset('habitat', 20, 1)], road(0, 0, 39)))
      expect(kinds(report, 'habitat')).to.include('haul')
    })
  })

  describe('the score', () => {
    // One of everything, on one road, spaced out of every zone.
    const working = () =>
      base(
        [
          asset('delivery', 0, 1),
          asset('pads', 2, 1),
          asset('hauling', 4, 1),
          asset('comms', 10, 1),
          asset('night', 16, 1),
          asset('prospecting', 18, 1),
          asset('oxygen', 20, 1),
          asset('habitat', 22, 1),
          asset('fission', 36, 1),
        ],
        road(0, 0, 39)
      )

    it('is 100% for a base with every job running', () => {
      const report = analyze(working())
      expect(report.issues).to.deep.equal([])
      expect(report.percent).to.equal(100)
      expect([...report.items.values()].every((state) => state === 'running')).to.equal(true)
    })

    it('drops a ninth for each job nothing does', () => {
      const layout = working()
      layout.items = layout.items.filter((item) => item.ref !== 'prospecting')
      expect(analyze(layout).percent).to.equal(89)
    })

    it('ignores a lot held for a changed prediction', () => {
      expect(analyze(working(), new Set(['prospecting'])).percent).to.equal(89)
    })

    it('counts the better of two items doing one job', () => {
      const layout = working()
      layout.items.push(asset('lander-prospector', 30, 5))
      const report = analyze(layout)
      expect(report.percent).to.equal(100)
      // The second lander is off the road, which costs nothing while the first delivers.
      const issue = report.issues.find((i) => i.itemId === 'lander-prospector' && i.kind === 'no-road')
      expect(issue?.loss).to.equal(0)
    })

    it('lists what is costing the most first', () => {
      const layout = working()
      // Cut the road: everything past the cut loses its power.
      layout.roads = layout.roads.filter((key) => key !== '30,0')
      layout.items = layout.items.map((item) =>
        item.ref === 'fission' ? item : item.ref === 'night' ? { ...item, x: 37 } : item
      )
      const report = analyze(layout)
      expect(report.percent).to.be.lessThan(60)
      const losses = report.issues.map((issue) => issue.loss)
      expect(losses).to.deep.equal([...losses].sort((a, b) => b - a))
    })
  })
})
