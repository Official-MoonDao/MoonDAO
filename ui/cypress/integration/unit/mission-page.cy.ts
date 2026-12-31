import { reachedContributorTier } from 'const/missionContributorTiers'
import { tokensPerEth } from '@/lib/mission/tokensPerEth'

const ruleset = (weight: string, reservedPercent: number) => [
  { weight: BigInt(weight) },
  { reservedPercent },
]

describe('tokensPerEth', () => {
  it('counts only the part a contributor keeps', () => {
    expect(tokensPerEth(ruleset('1000000000000000000000', 5000))).to.equal(500)
    expect(tokensPerEth(ruleset('1000000000000000000000', 0))).to.equal(1000)
  })

  it('has no rate without rules, or when nothing is issued', () => {
    expect(tokensPerEth(undefined)).to.equal(null)
    expect(tokensPerEth([])).to.equal(null)
    expect(tokensPerEth(ruleset('0', 0))).to.equal(null)
  })
})

describe('reachedContributorTier', () => {
  it('finds the highest tier an amount covers', () => {
    expect(reachedContributorTier(4, 99.99)).to.equal(null)
    expect(reachedContributorTier(4, 100)?.title).to.equal('Overview Crew')
    expect(reachedContributorTier(4, 9_999)?.title).to.equal('Horizon Collector')
    expect(reachedContributorTier('4', 50_000)?.title).to.equal('Kármán Circle')
  })

  it('has nothing for other missions or an empty amount', () => {
    expect(reachedContributorTier(3, 1_000)).to.equal(null)
    expect(reachedContributorTier(4, NaN)).to.equal(null)
  })
})
