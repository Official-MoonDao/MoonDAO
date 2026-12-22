import {
  PRIZE_FIGURES,
  SPONSORED_PRIZES,
  SPONSOR_PACKAGES,
  partnershipMailto,
} from 'const/prizeSponsorship'
import { LADDER_GOAL_IDS } from '@/lib/deprize/capabilityLadder'
import { isDePrizeGoalMarketBound } from '@/lib/deprize/competitions'
import { SEED_ATLAS } from '@/lib/lunar-atlas/seed'
import { sharedGoalById } from '@/lib/lunar-atlas/selectors'

describe('Prize sponsorship offer', () => {
  const threshold = (goalId: string, id: string) =>
    sharedGoalById(SEED_ATLAS, goalId)?.criteria?.find((c) => c.id === id)?.threshold ?? ''
  const statement = (goalId: string, id: string) =>
    sharedGoalById(SEED_ATLAS, goalId)?.criteria?.find((c) => c.id === id)?.statement ?? ''

  it('offers every prize on the ladder, in ladder order', () => {
    expect(SPONSORED_PRIZES.map((prize) => prize.goalId)).to.deep.equal([...LADDER_GOAL_IDS])
  })

  it('calls a prize open only when it is open on Arbitrum', () => {
    for (const prize of SPONSORED_PRIZES) {
      expect(prize.status === 'open', prize.slug).to.equal(
        isDePrizeGoalMarketBound('arbitrum', prize.goalId)
      )
    }
  })

  it('states the same bars as the public race criteria', () => {
    expect(threshold('shared-next-landing', 'surface-data')).to.contain(
      `≥ ${PRIZE_FIGURES.touchdownDataHours} hours`
    )
    expect(statement('shared-first-tracks', 'drive')).to.contain(
      `at least ${PRIZE_FIGURES.firstTracksMetres} metres`
    )
    const night = 'shared-night-shift'
    expect(threshold(night, 'ten-watts')).to.contain(`≥ ${PRIZE_FIGURES.nightShiftWatts}.0 We`)
    expect(threshold(night, 'ten-watts')).to.contain(`${PRIZE_FIGURES.nightShiftHours} hours`)
    expect(threshold(night, 'environment')).to.contain(`≤ ${PRIZE_FIGURES.nightShiftMaxKelvin} K`)
    expect(threshold(night, 'sustained-output')).to.contain(
      `≥ ${PRIZE_FIGURES.nightShiftEndOutputPercent}%`
    )
    expect(threshold(night, 'procurable')).to.match(/invoice or published price/i)
  })

  it('splits every price fully between the purse and running costs', () => {
    for (const item of SPONSOR_PACKAGES) {
      expect(item.purseUSD + item.operationsUSD, item.id).to.equal(item.priceUSD)
      expect(item.purseUSD, item.id).to.be.greaterThan(item.operationsUSD)
    }
  })

  it('encodes the email subject', () => {
    expect(partnershipMailto('New prize')).to.contain(
      'subject=MoonDAO%20partnership%3A%20New%20prize'
    )
  })
})
