import { earnedLabel, summarizeMine, totalEarned } from '../../../lib/contributions/mine'
import { comparePicks } from '../../../lib/dashboard/newPicks'

const paid = (cycleId: number, reward: Record<string, number>) => ({
  cycleId,
  result: { sharePct: 5, reward },
})

describe('my contributions', () => {
  it('counts a payout once, though it repeats on each entry of the quarter', () => {
    const q3 = paid(20263, { reward_usd: 100, reward_mooney: 2000 })
    expect(totalEarned([q3, q3, { cycleId: 20263 }, { ...q3, cycleId: 20262 }])).to.deep.equal({
      eth: 0,
      usd: 200,
      mooney: 4000,
    })
  })

  it('does not add the dollar value recorded beside an ETH payment', () => {
    const earned = totalEarned([
      paid(20261, { reward_eth: 0.1, reward_usd: 230, reward_vmooney: 500 }),
    ])
    expect(earned).to.deep.equal({ eth: 0.1, usd: 0, mooney: 500 })
  })

  it('totals in dollars, or shows ETH until its price is known', () => {
    expect(earnedLabel({ eth: 0.5, usd: 100 }, 2000)).to.equal('$1,100')
    expect(earnedLabel({ eth: 0.5, usd: 100 }, undefined)).to.equal('0.5 ETH + $100')
    expect(earnedLabel({ eth: 0, usd: 0 }, 2000)).to.equal(null)
  })

  it('tells no picks yet from picks that could not be read', () => {
    const entries = [{ cycleId: 20264 }, { cycleId: 20263 }]
    const standing = { entries: [{ wins: 2 }, { wins: 3 }] as any, share: 0.1 }
    expect(summarizeMine(entries, 20264, standing)).to.include({
      total: 2,
      thisQuarter: 1,
      picks: 5,
      share: 0.1,
    })
    expect(summarizeMine(entries, null, null)).to.include({ thisQuarter: 0, picks: null })
  })

  it('counts new picks against the last visit, not the last look', () => {
    const hour = 3600_000
    expect(comparePicks(null, 9, 0)).to.deep.equal({ added: 0, next: { picks: 9, at: 0 } })
    const seen = { picks: 9, at: 0 }
    expect(comparePicks(seen, 12, hour)).to.deep.equal({ added: 3, next: seen })
    expect(comparePicks(seen, 12, 24 * hour)).to.deep.equal({
      added: 3,
      next: { picks: 12, at: 24 * hour },
    })
    expect(comparePicks(seen, 4, hour).added).to.equal(0)
  })
})
