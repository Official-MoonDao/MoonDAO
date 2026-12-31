import { expect } from 'chai'
import fs from 'fs'
import path from 'path'
import type { DePrizeRaceBinding } from '../../../../lib/deprize/competitions'
import { FIELD_COLOR, OUTCOME_COLORS } from '../../../../lib/deprize/constants'
import { outcomeColors } from '../../../../lib/deprize/outcomeColors'
import { BASE_ARTWORK, prizeArtwork, targetYears } from '../../../../lib/deprize/presentation'
import { SEED_ATLAS } from '../../../../lib/lunar-atlas'
import { goalIndexCategory } from '../../../../lib/lunar-atlas/display'

const PUBLIC = path.resolve(__dirname, '../../../../public')

describe('deprize presentation', () => {
  it('writes a target window as plain years', () => {
    expect(targetYears({ from: '2030', to: '2032' })).to.equal('2030–2032')
    expect(targetYears({ from: '2027', to: '2027' })).to.equal('2027')
    expect(targetYears({ to: '2030' })).to.equal('by 2030')
    expect(targetYears({ from: '2028' })).to.equal('from 2028')
  })

  it('says nothing about dates it does not have', () => {
    expect(targetYears(undefined)).to.equal(undefined)
    expect(targetYears({})).to.equal(undefined)
    expect(targetYears({ from: ' ', to: '' })).to.equal(undefined)
  })

  it('has a picture file for every race', () => {
    for (const goal of SEED_ATLAS.sharedGoals) {
      const { src, focus } = prizeArtwork(goal.id, goalIndexCategory(goal))
      expect(fs.existsSync(path.join(PUBLIC, src)), `${goal.id}: ${src}`).to.equal(true)
      expect(focus).to.match(/^\d+% \d+%$/)
    }
    expect(prizeArtwork()).to.equal(BASE_ARTWORK)
  })
})

describe('deprize outcome colors', () => {
  const binding = (outcomes: Partial<DePrizeRaceBinding['outcomes'][number]>[]) =>
    ({ sharedGoalId: 'test', outcomes } as unknown as DePrizeRaceBinding)

  it('gives every competitor its own color, in on-chain order', () => {
    const colors = outcomeColors(OUTCOME_COLORS.length)
    expect(colors).to.deep.equal([...OUTCOME_COLORS])
    expect(new Set(colors).size).to.equal(OUTCOME_COLORS.length)
  })

  it('keeps a competitor’s color when others join after it', () => {
    expect(outcomeColors(5).slice(0, 3)).to.deep.equal(outcomeColors(3))
  })

  it('keeps gray for "any other team", wherever it sits', () => {
    const colors = outcomeColors(3, binding([{}, { field: true }, {}]))
    expect(colors[1]).to.equal(FIELD_COLOR)
    expect(colors[0]).to.equal(OUTCOME_COLORS[0])
    expect(colors[2]).to.equal(OUTCOME_COLORS[2])
    expect(OUTCOME_COLORS).to.not.include(FIELD_COLOR)
  })
})
