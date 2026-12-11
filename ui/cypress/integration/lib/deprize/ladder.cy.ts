/// <reference types="node" />
import fs from 'fs'
import path from 'path'
import {
  CAPABILITY_LADDER,
  LADDER_GOAL_IDS,
  getLadderForCompetition,
  isLadderGoal,
} from '@/lib/deprize/capabilityLadder'
import { findDePrizeIdForGoal } from '@/lib/deprize/competitions'
import { SEED_ATLAS } from '@/lib/lunar-atlas/seed'

const REPO_ROOT = path.resolve(__dirname, '../../../../../')
const CHAMBER_NEEDLE = ['NIGHT', 'SHIFT'].join('_')

describe('capability ladder', () => {
  it('CAPABILITY_LADDER has four rungs, 0..3, in order touchdown → first-tracks → ice → night-shift', () => {
    expect(CAPABILITY_LADDER.map((r) => r.rung)).to.deep.equal([0, 1, 2, 3])
    expect(CAPABILITY_LADDER.map((r) => r.key)).to.deep.equal([
      'touchdown',
      'first-tracks',
      'ice',
      'night-shift',
    ])
  })

  it('survives a supersede: with 23 superseding 22 under the same goal, getLadderForCompetition("sepolia", 23) keeps touchdown current and hrefs /deprize/sep/23', () => {
    const result = getLadderForCompetition('sepolia', 23, {
      findDePrizeIdForGoal: () => 23,
    })
    const touchdown = result.rungs.find((r) => r.key === 'touchdown')
    expect(touchdown?.status).to.equal('live')
    expect(touchdown?.current).to.equal(true)
    expect(touchdown?.href).to.equal('/deprize/sep/23')
    expect(result.currentKey).to.equal('touchdown')
    for (const rung of result.rungs) {
      expect(rung.href ?? '').to.not.include('22')
    }
  })

  it('every non-empty specHref resolves to a file that exists under docs/', () => {
    for (const rung of CAPABILITY_LADDER) {
      if (!rung.specHref) continue
      const file = rung.specHref.split('/docs/')[1]
      expect(file, rung.key).to.be.a('string').and.not.equal('')
      expect(fs.existsSync(path.join(REPO_ROOT, 'docs', file)), file).to.equal(true)
    }
  })

  it('getLadderForCompetition("sepolia", 1): public Touchdown is live, current, href /deprize/sep/1', () => {
    const result = getLadderForCompetition('sepolia', 1)
    const touchdown = result.rungs.find((r) => r.key === 'touchdown')
    expect(touchdown?.status).to.equal('live')
    expect(touchdown?.current).to.equal(true)
    expect(touchdown?.href).to.equal('/deprize/sep/1')
    expect(touchdown?.deprizeId).to.equal(1)
    expect(result.currentKey).to.equal('touchdown')
  })

  it('marks Sepolia First Tracks and Water Ice live and leaves Night Shift planned', () => {
    const result = getLadderForCompetition('sepolia', 1)
    const byKey = Object.fromEntries(result.rungs.map((rung) => [rung.key, rung]))
    expect(byKey['first-tracks']?.status).to.equal('live')
    expect(byKey['first-tracks']?.deprizeId).to.equal(2)
    expect(byKey['first-tracks']?.current).to.equal(false)
    expect(byKey['first-tracks']?.href).to.equal('/deprize/sep/2')
    expect(byKey['ice']?.status).to.equal('live')
    expect(byKey['ice']?.deprizeId).to.equal(3)
    expect(byKey['ice']?.current).to.equal(false)
    expect(byKey['ice']?.href).to.equal('/deprize/sep/3')
    expect(byKey['night-shift']?.status).to.equal('planned')
    expect(byKey['night-shift']?.deprizeId).to.equal(undefined)
    expect(byKey['night-shift']?.href).to.equal(undefined)
  })

  it('no ladder entry references the chamber spec', () => {
    for (const rung of CAPABILITY_LADDER) {
      expect(rung.specHref.includes(CHAMBER_NEEDLE), rung.key).to.equal(false)
    }
    expect(CAPABILITY_LADDER[3].key).to.equal('night-shift')
    expect(CAPABILITY_LADDER[3].specHref).to.equal('')
  })

  it('getLadderForCompetition("arbitrum", 1): Touchdown, First Tracks, and Water Ice are live, Night Shift planned', () => {
    const viewed = getLadderForCompetition('arbitrum', 1)
    expect(viewed.currentKey).to.equal('touchdown')
    expect(viewed.rungs.map((r) => [r.key, r.status, r.deprizeId, r.current])).to.deep.equal([
      ['touchdown', 'live', 1, true],
      ['first-tracks', 'live', 2, false],
      ['ice', 'live', 3, false],
      ['night-shift', 'planned', undefined, false],
    ])
    expect(viewed.rungs[0].href).to.equal('/deprize/arb/1')
    expect(viewed.rungs[1].href).to.equal('/deprize/arb/2')
    expect(viewed.rungs[2].href).to.equal('/deprize/arb/3')
  })

  it('getLadderForCompetition("sepolia", undefined) returns four rungs, none current', () => {
    const result = getLadderForCompetition('sepolia', undefined)
    expect(result.rungs).to.have.length(4)
    expect(result.rungs.every((r) => r.current === false)).to.equal(true)
    expect(result.currentKey).to.equal(undefined)
  })

  it('every status value in the union has a producer', () => {
    const live = getLadderForCompetition('sepolia', 2)
    expect(live.rungs[0].status).to.equal('live')
    const planned = getLadderForCompetition('sepolia', 2, {
      findDePrizeIdForGoal: () => undefined,
    })
    expect(planned.rungs[1].status).to.equal('planned')

    const rung0 = CAPABILITY_LADDER[0]
    const prev = rung0.statusOverride
    rung0.statusOverride = 'achieved'
    try {
      const retired = getLadderForCompetition('sepolia', 2)
      expect(retired.rungs[0].status).to.equal('achieved')
      expect(retired.rungs[0].deprizeId).to.equal(undefined)
    } finally {
      if (prev === undefined) delete rung0.statusOverride
      else rung0.statusOverride = prev
    }
  })
})

describe('LADDER_GOAL_IDS — which races the Moonbase calls real', () => {
  it('names one goal per rung, and every one exists on the atlas', () => {
    expect(LADDER_GOAL_IDS.length).to.equal(CAPABILITY_LADDER.length)
    const atlas = new Set(SEED_ATLAS.sharedGoals.map((g) => g.id))
    for (const id of LADDER_GOAL_IDS) {
      expect(atlas.has(id), `${id} is not an atlas goal`).to.equal(true)
    }
  })

  // The Moonbase legend must not split its race list on "has a DePrize on
  // the connected chain". These ids are the races we run, on every chain.
  // Both Sepolia and Arbitrum bind Touchdown, First Tracks, and Water Ice.
  it('lists the same races on Sepolia and on Arbitrum', () => {
    const bound = (chain: string) =>
      LADDER_GOAL_IDS.filter((id) => findDePrizeIdForGoal(chain, id) !== undefined)
    expect(bound('sepolia')).to.deep.equal([
      'shared-next-landing',
      'shared-first-tracks',
      'shared-ice',
    ])
    expect(bound('arbitrum')).to.deep.equal([
      'shared-next-landing',
      'shared-first-tracks',
      'shared-ice',
    ])
    for (const id of LADDER_GOAL_IDS) {
      expect(isLadderGoal(id), id).to.equal(true)
    }
  })

  it('excludes the capabilities we track but do not race', () => {
    for (const goal of SEED_ATLAS.sharedGoals) {
      if (LADDER_GOAL_IDS.includes(goal.id)) continue
      expect(isLadderGoal(goal.id), `${goal.id} should not be on the ladder`)
        .to.equal(false)
    }
    expect(isLadderGoal(undefined)).to.equal(false)
    expect(isLadderGoal('')).to.equal(false)
  })
})
