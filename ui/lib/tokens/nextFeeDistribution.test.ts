import { expect } from 'chai'
import { nextFeeDistribution } from './nextFeeDistribution'

const DAY = 24 * 60 * 60
const now = 1_800_000_000

describe('nextFeeDistribution', () => {
  it('gives the end of the week on the chain that pays first', () => {
    const weeks = [
      { start: BigInt(now - 2 * DAY), count: BigInt(1) },
      { start: BigInt(now - 3 * DAY), count: BigInt(4) },
    ]
    expect(nextFeeDistribution(weeks, now * 1000)).to.equal((now + 4 * DAY) * 1000)
  })

  it('ignores a chain nobody checked in on, whose week ended long ago', () => {
    const weeks = [
      { start: now - 13 * DAY, count: 0 },
      { start: now - 6 * DAY, count: 1 },
    ]
    expect(nextFeeDistribution(weeks, now * 1000)).to.equal((now + DAY) * 1000)
  })

  it('is due now once a checked-in week is over', () => {
    expect(nextFeeDistribution([{ start: now - 8 * DAY, count: 2 }], now * 1000)).to.equal(0)
  })

  it('is unknown until somebody checks in', () => {
    expect(nextFeeDistribution([{ start: now - 8 * DAY, count: 0 }], now * 1000)).to.equal(null)
    expect(nextFeeDistribution([], now * 1000)).to.equal(null)
  })
})
