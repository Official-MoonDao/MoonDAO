import {
  EVALUATIONS_BEFORE_SUBMIT,
  evaluationsSinceMs,
  shouldEvaluateFirst,
} from '@/lib/contributions/evaluateFirst'
import { MATCHUP_WINDOW_DAYS } from '@/lib/contributions/matchups'
import { countCitizens, countCountries } from '@/lib/dashboard/communityCounts'

const day = 24 * 60 * 60 * 1000
const now = new Date('2026-12-23T00:00:00Z').getTime()

describe('evaluate before submitting', () => {
  it('asks until enough evaluations are done', () => {
    const ask = (sinceSubmission: number) =>
      shouldEvaluateFirst({ sinceSubmission, canEvaluate: true })
    expect(ask(0)).to.equal(true)
    expect(ask(EVALUATIONS_BEFORE_SUBMIT - 1)).to.equal(true)
    expect(ask(EVALUATIONS_BEFORE_SUBMIT)).to.equal(false)
  })

  it('never stands in the way when the count is unknown or there is nothing to judge', () => {
    expect(shouldEvaluateFirst(null)).to.equal(false)
    expect(shouldEvaluateFirst({ sinceSubmission: 0, canEvaluate: false })).to.equal(false)
  })

  it('counts from the latest submission, ignoring other people and wallet case', () => {
    const entries = [
      { wallet: '0xabc', createdAt: (now - 20 * day) / 1000 },
      { wallet: '0xabc', createdAt: (now - 5 * day) / 1000 },
      { wallet: '0xdef', createdAt: (now - 1 * day) / 1000 },
    ]
    expect(evaluationsSinceMs(entries, '0xABC', now)).to.equal(now - 5 * day)
  })

  it('counts the whole window for someone who has not submitted', () => {
    expect(evaluationsSinceMs([], '0xabc', now)).to.equal(now - MATCHUP_WINDOW_DAYS * day)
  })
})

describe('dashboard community counts', () => {
  const groups = [
    { formattedAddress: 'Medellín, Antioquia, Colombia', citizens: [1, 2] },
    { formattedAddress: 'Bogotá, Colombia', citizens: [3] },
    { formattedAddress: 'Unknown', citizens: [4] },
    {},
  ]

  it('counts citizens and distinct countries', () => {
    expect(countCitizens(groups)).to.equal(4)
    expect(countCountries(groups)).to.equal(1)
  })

  it('reports zero rather than a made-up number when there is no data', () => {
    expect(countCountries([])).to.equal(0)
  })
})
