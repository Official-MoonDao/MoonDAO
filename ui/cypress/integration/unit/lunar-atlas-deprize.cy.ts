/**
 * Cross-check the Moon Base Zero atlas against the DePrize race binding, and
 * prove the Wave 2 merge helper accepts real SharedGoal values.
 */

import { expect } from 'chai'
import { readFileSync } from 'fs'
import { join } from 'path'
import {
  findDePrizeIdForGoal,
  getDePrizeRaceBinding,
  OPEN_FIELD_PROJECT_ID,
} from '../../../lib/deprize/competitions'
import { LADDER_GOAL_IDS } from '../../../lib/deprize/capabilityLadder'
import { BASE_PLAN } from '../../../lib/lunar-atlas/baseplan'
import { mergeLiveMarketInto } from '../../../lib/deprize/goal-market'
import { SEED_ATLAS } from '../../../lib/lunar-atlas/seed'
import { buildTechTrees, sharedGoalById } from '../../../lib/lunar-atlas/selectors'

describe('lunar-atlas × DePrize binding', () => {
  const binding = getDePrizeRaceBinding('sepolia', 1)
  const goal = sharedGoalById(SEED_ATLAS, 'shared-next-landing')
  const nightShift = sharedGoalById(SEED_ATLAS, 'shared-night-shift')

  it('binds Sepolia DePrize 1 to the Touchdown shared goal with matching projectIds', () => {
    expect(binding?.sharedGoalId).to.equal('shared-next-landing')
    expect(goal).to.exist
    const competitorIds = (binding?.outcomes ?? [])
      .filter((o) => !o.field)
      .map((o) => o.projectId)
    expect(competitorIds).to.have.length.greaterThan(0)
    expect(competitorIds).to.include('ispace-apex')
    for (const id of competitorIds) {
      expect(goal!.projectIds, `atlas goal missing ${id}`).to.include(id)
    }
  })

  it('merges live odds into the real SharedGoal without dropping atlas market fields', () => {
    expect(goal?.market?.resolutionAuthority).to.equal('senate')
    const live = {
      deprizeId: 9,
      oddsByProjectId: {
        'westinghouse-fission-surface-power': 0.4,
        'lockheed-fission-surface-power': 0.35,
        'ix-fission-surface-power': 0.15,
      },
      fieldOdds: 0.1,
      status: 'live' as const,
    }
    const next = mergeLiveMarketInto(
      [...SEED_ATLAS.sharedGoals],
      'shared-fission-power',
      live
    )
    const merged = next.find((g) => g.id === 'shared-fission-power')
    expect(merged?.market?.status).to.equal('live')
    expect(merged?.market?.impliedOdds?.[OPEN_FIELD_PROJECT_ID]).to.equal(0.1)
    // Atlas-only fields the panel still reads must survive the merge.
    expect(merged?.market?.resolutionAuthority).to.equal('senate')

    // buildTechTrees accepts the merged mutable array with no cast.
    const trees = buildTechTrees(SEED_ATLAS.projects, next)
    const power = trees.find((t) => t.goal?.id === 'shared-fission-power')
    expect(power?.goal?.market?.status).to.equal('live')
    expect(power?.goal?.market?.impliedOdds?.['westinghouse-fission-surface-power']).to.equal(
      0.4
    )
  })

  it('seeds Night Shift as an unbound planned race, one entry per company', () => {
    expect(nightShift).to.exist
    expect(nightShift!.title).to.match(/Night Shift/)
    expect(nightShift!.projectIds).to.deep.equal([
      'astrolab-night',
      'zeno-survive-the-night',
      'lunar-outpost-night',
      'firefly-night',
      'astrobotic-nite',
      'ispace-night',
    ])
    // Power chip only. `category` is the unique tech-tree race, and fission
    // already owns Power — Night Shift must not take that binding.
    expect(nightShift!.category).to.equal(undefined)
    expect(nightShift!.indexCategory).to.equal('power')
    expect(nightShift!.market?.status).to.equal('planned')
    expect(findDePrizeIdForGoal('sepolia', 'shared-night-shift')).to.equal(undefined)
    const companies = new Set<string>()
    for (const id of nightShift!.projectIds) {
      const project = SEED_ATLAS.projects.find((p) => p.id === id)
      expect(project, id).to.exist
      // Its own entry, never a machine from another race: backing FLIP to drive first is
      // not backing it to last the night.
      expect(project!.sharedGoalIds, id).to.deep.equal(['shared-night-shift'])
      companies.add(project!.orgId)
    }
    expect(companies.size, 'one slot per company').to.equal(nightShift!.projectIds.length)
    for (const orgId of companies) {
      const org = SEED_ATLAS.organizations.find((o) => o.id === orgId)
      expect(org?.kind, `${orgId} has to be a company`).to.equal('company')
    }
  })

  // The race is won on the Moon by working through the dark. The site must not describe the
  // chamber test it was first planned as, or a watt figure the draft rules do not ask for.
  it('describes the night on the Moon that the draft rules describe', () => {
    const draft = readFileSync(join(__dirname, '../../../../docs/DEPRIZE_LUNAR_NIGHT.md'), 'utf8')
    const text = JSON.stringify([nightShift!.description, nightShift!.criteria])
    expect(text).to.not.match(/chamber|torr|\bwatts?\b|\bWe\b/)
    expect(nightShift!.description).to.match(/at least 120 hours of unbroken darkness/)
    expect(nightShift!.description).to.match(/These rules are a draft/)
    expect(draft).to.match(/at least 120 hours/)
    expect(draft).to.match(/not approved, not registered, not open/)
    expect(nightShift!.criteria?.map((c) => c.id)).to.deep.equal([
      'company-run',
      'full-night',
      'clock-in',
      'own-power',
      'after-sunrise',
      'outside-word',
    ])
  })
})

describe('shipping races on the base', () => {
  // "On the ground" is asked of the base plan, not of the dataset's coordinates. Almost
  // nothing here carries real coordinates: the colony layout sites a competitor by its
  // hardware TYPE and lets the street plan decide where, which is why First Tracks' five
  // rovers stand in a district without one of them having a lat/lon.
  it('fields something the base plan can site in every one', () => {
    for (const id of LADDER_GOAL_IDS) {
      const goal = sharedGoalById(SEED_ATLAS, id)
      if (!goal) continue
      const couldStand = goal.projectIds.some((pid) => {
        const type = SEED_ATLAS.projects.find((p) => p.id === pid)?.type
        return type ? Boolean(BASE_PLAN[type]) : false
      })
      expect(couldStand, `${id} fields nothing the base plan can site`).to.equal(true)
    }
  })
})
