import {
  NIGHT_SHIFT_END_OUTPUT_PERCENT,
  NIGHT_SHIFT_GOAL_ID,
  NIGHT_SHIFT_HOURS,
  NIGHT_SHIFT_MAX_KELVIN,
  NIGHT_SHIFT_WATTS,
  SPONSOR_PACKAGES,
  partnershipMailto,
} from 'const/nightShiftSponsorship'
import { SEED_ATLAS } from '@/lib/lunar-atlas/seed'
import { sharedGoalById } from '@/lib/lunar-atlas/selectors'

describe('Night Shift sponsorship offer', () => {
  const goal = sharedGoalById(SEED_ATLAS, NIGHT_SHIFT_GOAL_ID)
  const threshold = (id: string) => goal?.criteria?.find((c) => c.id === id)?.threshold ?? ''

  it('states the same bar as the public race criteria', () => {
    expect(threshold('ten-watts')).to.contain(`≥ ${NIGHT_SHIFT_WATTS}.0 We`)
    expect(threshold('ten-watts')).to.contain(`${NIGHT_SHIFT_HOURS} hours`)
    expect(threshold('environment')).to.contain(`≤ ${NIGHT_SHIFT_MAX_KELVIN} K`)
    expect(threshold('sustained-output')).to.contain(`≥ ${NIGHT_SHIFT_END_OUTPUT_PERCENT}%`)
    expect(threshold('procurable')).to.match(/invoice or published price/i)
  })

  it('splits every price fully between the purse and running costs', () => {
    for (const item of SPONSOR_PACKAGES) {
      expect(item.purseUSD + item.operationsUSD, item.id).to.equal(item.priceUSD)
      expect(item.purseUSD, item.id).to.be.greaterThan(item.operationsUSD)
    }
  })

  it('encodes the email subject', () => {
    expect(partnershipMailto('Night Shift')).to.contain(
      'subject=MoonDAO%20partnership%3A%20Night%20Shift'
    )
  })
})
