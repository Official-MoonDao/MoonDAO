import assert from 'node:assert'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { LADDER_GOAL_IDS } from '../lib/deprize/capabilityLadder'
import { SEED_ATLAS } from '../lib/lunar-atlas'
import { clearOf, coveredBy, lensShift, NOTHING_COVERED } from '../lib/lunar-atlas/clearView'
import { arrivalLine, raceCopy, raceYears } from '../lib/lunar-atlas/raceCopy'
import { raceStill } from '../lib/lunar-atlas/raceStills'
import { teamMaker, teamName } from '../lib/lunar-atlas/teamName'
import { MOON_BASE_STEPS } from '../const/citizenHomeContent'

describe('the words on the Moon base panels', () => {
  it('has a short name, a question and a sentence for every race', () => {
    for (const goal of SEED_ATLAS.sharedGoals) {
      const copy = raceCopy(goal.id)
      assert.ok(copy, goal.id)
      assert.ok(copy!.question.endsWith('?'), goal.id)
      // One line of the panel at its narrowest.
      assert.ok(copy!.question.length <= 42, `${goal.id}: ${copy!.question}`)
      assert.ok(copy!.name.length <= 16, goal.id)
      assert.ok(copy!.detail.length <= 170, goal.id)
    }
  })

  it('asks what the homepage asks for the four races with a prize', () => {
    assert.strictEqual(LADDER_GOAL_IDS.length, 4)
    for (const id of LADDER_GOAL_IDS) {
      const copy = raceCopy(id)!
      const step = MOON_BASE_STEPS.find((s) => s.tab === copy.tab)
      assert.strictEqual(copy.question, step?.title)
    }
  })

  it("writes a race's years once when they are the same", () => {
    assert.strictEqual(raceYears({ from: '2026', to: '2028' }), '2026 to 2028')
    assert.strictEqual(raceYears({ from: '2050', to: '2050' }), '2050')
    assert.strictEqual(raceYears({ to: '2030' }), '2030')
    assert.strictEqual(raceYears(undefined), undefined)
  })

  it('names dated landings and only counts the ones without a date', () => {
    const dated = (id: string) => ({ projectId: id, project: id.toUpperCase(), milestone: 'Lands' })
    const undated = (id: string) => ({ projectId: id, project: id.toUpperCase() })
    assert.strictEqual(arrivalLine([]), 'nothing new')
    assert.strictEqual(arrivalLine([dated('a')]), 'A')
    assert.strictEqual(arrivalLine([dated('a'), dated('b')]), 'A and B')
    assert.strictEqual(arrivalLine([dated('a'), dated('a')]), 'A')
    assert.strictEqual(arrivalLine([dated('a'), dated('b'), dated('c')]), 'A, B and 1 more')
    assert.strictEqual(arrivalLine([dated('a'), undated('b')]), 'A, plus 1 with no date yet')
    assert.strictEqual(arrivalLine([undated('b'), undated('c')]), '2 with no date yet')
  })
})

describe('the part of the base the panel leaves free', () => {
  const desktop = { width: 1440, height: 836 }
  const phone = { width: 390, height: 780 }

  it('slides the picture right of a side panel and above a sheet', () => {
    const side = coveredBy(desktop, { right: 432, top: 24, bottomSheet: false })
    assert.deepStrictEqual(side, { left: 0.3, bottom: 0 })
    assert.deepStrictEqual(lensShift(side), { right: 0.15, up: 0 })
    const sheet = coveredBy(phone, { right: 390, top: 312, bottomSheet: true })
    assert.deepStrictEqual(sheet, { left: 0, bottom: 0.6 })
    assert.deepStrictEqual(lensShift(sheet), { right: 0, up: 0.3 })
  })

  it('gives a race less room the more is covered, and never none', () => {
    const open = clearOf(phone, NOTHING_COVERED)
    const sheet = clearOf(phone, { left: 0, bottom: 0.6 })
    assert.ok(sheet.up < open.up && sheet.down < open.down)
    assert.strictEqual(sheet.left, open.left)
    const full = coveredBy(phone, { right: 390, top: -50, bottomSheet: true })
    assert.ok(full.bottom < 1 && clearOf(phone, full).up > 2)
    // A machine at the edge of the clear part is still on the screen.
    const half = Math.tan((21 * Math.PI) / 180) * (phone.width / phone.height)
    assert.ok(open.left < half)
  })

  it('reads a panel that has not been measured yet as covering nothing', () => {
    assert.deepStrictEqual(
      coveredBy({ width: 0, height: 0 }, { right: 400, top: 0, bottomSheet: false }),
      NOTHING_COVERED
    )
  })
})

describe('what the base calls a team', () => {
  const project = (id: string) => SEED_ATLAS.projects.find((p) => p.id === id)!
  const maker = (id: string) => SEED_ATLAS.organizations.find((o) => o.id === project(id).orgId)

  it('names the flight in the race, as the homepage does', () => {
    const griffin = project('astrobotic-griffin')
    assert.strictEqual(teamName('shared-next-landing', griffin), 'Griffin Mission One')
    assert.strictEqual(teamName(undefined, griffin), griffin.name)
  })

  it('never says the same thing twice', () => {
    for (const goal of SEED_ATLAS.sharedGoals) {
      for (const id of goal.projectIds) {
        const name = teamName(goal.id, project(id))
        assert.notStrictEqual(
          teamMaker(name, project(id), maker(id)).toLowerCase(),
          name.toLowerCase(),
          id
        )
      }
    }
  })
})

describe('the stills phones see', () => {
  it('has a picture for every race', () => {
    for (const goal of SEED_ATLAS.sharedGoals.filter((g) => g.projectIds.length > 1)) {
      const still = raceStill(goal.id)
      assert.ok(still, goal.id)
      assert.ok(existsSync(path.join(__dirname, '..', 'public', still!)), still)
    }
    assert.strictEqual(raceStill(null), undefined)
  })
})
