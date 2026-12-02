/**
 * My Moonbase guide: the order a base is built in, the next thing to do, and
 * what a spot would do before anything is set down on it.
 */

import { expect } from 'chai'
import { SEED_ATLAS } from '../../../lib/lunar-atlas/seed'
import { emptyLayout, type MoonbaseLayout, type PlacedItem } from '../../../lib/my-moonbase/grid'
import {
  ISSUE_LABEL,
  STAGES,
  compareRacesByStage,
  judgePlacement,
  nextStep,
  stageNumber,
  type StageState,
} from '../../../lib/my-moonbase/guide'
import { JOBS, analyzeBase, type Issue } from '../../../lib/my-moonbase/operations'
import { isPredictableRace } from '../../../lib/my-moonbase/picks'

const ROLES = new Map(
  JOBS.map((def) => [def.id as string, [{ job: def.id, goalId: def.goalIds[0] }]])
)
const options = {
  rolesOf: (ref: string) => ROLES.get(ref),
  nameOf: (item: PlacedItem) => item.ref,
}

const asset = (ref: string, x: number, z: number): PlacedItem => ({
  id: ref,
  kind: 'asset',
  ref,
  x,
  z,
  span: 1,
  rot: 0,
})
const ghost = (kind: 'asset' | 'decor', ref: string, x: number, z: number, span = 1) => ({
  kind,
  ref,
  x,
  z,
  span,
  rot: 0 as const,
})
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

const states = (done: number, last: Partial<StageState> = {}): StageState[] =>
  STAGES.map((stage, index) =>
    index < done
      ? { goalId: stage.goalId, projectId: `p${index}`, itemId: `i${index}` }
      : index === done
      ? { goalId: stage.goalId, ...last }
      : { goalId: stage.goalId }
  )

const issue = (itemId: string | undefined, kind: Issue['kind']): Issue => ({
  itemId,
  kind,
  text: `${kind} text`,
  loss: 0,
})

describe('My Moonbase guide', () => {
  describe('the build order', () => {
    it('has one stage for every predictable race', () => {
      const predictable = SEED_ATLAS.sharedGoals.filter(isPredictableRace).map((goal) => goal.id)
      expect(STAGES.map((stage) => stage.goalId)).to.have.members(predictable)
    })

    it('starts with a landing and ends with a habitat', () => {
      expect(STAGES[0].goalId).to.equal('shared-next-landing')
      expect(STAGES[STAGES.length - 1].goalId).to.equal('shared-habitat')
      expect(stageNumber('shared-next-landing')).to.equal(1)
    })

    it('sorts races into it, with unknown ones last', () => {
      const sorted = [{ id: 'shared-habitat' }, { id: 'other' }, { id: 'shared-next-landing' }].sort(
        compareRacesByStage
      )
      expect(sorted.map((race) => race.id)).to.deep.equal([
        'shared-next-landing',
        'shared-habitat',
        'other',
      ])
    })

    it('has a short label for every cause', () => {
      const report = analyzeBase(base([asset('comms', 1, 1)]), options)
      for (const entry of report.issues) expect(ISSUE_LABEL[entry.kind]).to.be.a('string')
    })
  })

  describe('the next step', () => {
    it('is to predict the first race', () => {
      const step = nextStep(states(0), [])
      expect(step.kind).to.equal('predict')
      expect(step.kind === 'predict' && step.number).to.equal(1)
    })

    it('is to place what was just predicted', () => {
      const step = nextStep(states(0, { projectId: 'lander' }), [])
      expect(step).to.include({ kind: 'place', projectId: 'lander', number: 1 })
    })

    it('is to fix what was just placed, before moving on', () => {
      const step = nextStep(states(1), [issue('i0', 'no-road')])
      expect(step).to.include({ kind: 'fix', itemId: 'i0', number: 1 })
    })

    it('moves on past what only a later step can fix', () => {
      const step = nextStep(states(1), [issue('i0', 'solar-only')])
      expect(step).to.include({ kind: 'predict', number: 2 })
    })

    it('asks for power once something is waiting on it', () => {
      const step = nextStep(states(2), [issue(undefined, 'no-power-source')])
      expect(step).to.include({ kind: 'power', number: 2 })
    })

    it('does not ask a lone lander for power', () => {
      const step = nextStep(states(1), [issue(undefined, 'no-power-source')])
      expect(step.kind).to.equal('predict')
    })

    it('skips a race that cannot be predicted here', () => {
      const partial = states(0).filter((state) => state.goalId !== STAGES[0].goalId)
      const step = nextStep(partial, [])
      expect(step.kind === 'predict' && step.number).to.equal(2)
    })

    it('is done when every stage is placed and clean', () => {
      expect(nextStep(states(STAGES.length), []).kind).to.equal('done')
    })
  })

  describe('judging a spot', () => {
    const powered = base([asset('fission', 0, 1)], road(0, 0, 20))

    it('says when hardware works there, and what it adds', () => {
      const verdict = judgePlacement(powered, ghost('asset', 'night', 5, 1), options)
      expect(verdict?.tone).to.equal('good')
      expect(verdict?.lines[0]).to.equal('Works here')
      expect(verdict?.lines.join(' ')).to.contain('Running 11% → 22%')
    })

    it('says when hardware would have no road', () => {
      const verdict = judgePlacement(powered, ghost('asset', 'comms', 5, 8), options)
      expect(verdict?.tone).to.equal('bad')
      expect(verdict?.lines).to.include(ISSUE_LABEL['no-road'])
    })

    it('warns when a lander would blast what is already there', () => {
      const verdict = judgePlacement(powered, ghost('asset', 'delivery', 2, 1), options)
      expect(verdict?.tone).to.equal('warn')
      expect(verdict?.lines).to.include('Causes 1 problem nearby')
    })

    it('tells a solar array whether it reaches a road', () => {
      const on = judgePlacement(powered, ghost('decor', 'solar-array', 5, 1, 2), options)
      const off = judgePlacement(powered, ghost('decor', 'solar-array', 5, 8, 2), options)
      expect(on?.lines[0]).to.equal('Powers this road in daylight')
      expect(off?.lines[0]).to.equal('Not touching a road: powers nothing')
      expect(off?.tone).to.equal('warn')
    })

    it('has nothing to say about a boulder', () => {
      expect(judgePlacement(powered, ghost('decor', 'boulder', 5, 8), options)).to.equal(null)
    })

    it('judges a move against where the item stands now', () => {
      const layout = base([asset('fission', 0, 1), asset('night', 5, 8)], road(0, 0, 20))
      const verdict = judgePlacement(layout, ghost('asset', 'night', 5, 1), {
        ...options,
        moveId: 'night',
      })
      expect(verdict?.lines[0]).to.equal('Works here')
      // Off the road it ran at half. Beside it, in full.
      expect(verdict?.lines.join(' ')).to.contain('Running 17% → 22%')
    })
  })
})
