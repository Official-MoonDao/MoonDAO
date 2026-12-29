import { expect } from 'chai'
import {
  cleanAmount,
  formatWeek,
  lengthsOnOffer,
  lockPower,
  lockWeeks,
  msToWeek,
  weekAfter,
  weekToMs,
} from '../lib/tokens/lockForm'

const DAY = 86400
const NOW = Date.UTC(2026, 11, 28, 15) / 1000 // a Monday

describe('lock form', () => {
  it('only offers dates the contract keeps as they are', () => {
    const { first, last } = lockWeeks(NOW)
    for (const week of [first, last]) {
      expect(new Date(weekToMs(week)).getUTCDay()).to.equal(4)
      expect((weekToMs(week) / 1000) % (7 * DAY)).to.equal(0)
      expect(msToWeek(weekToMs(week))).to.equal(week)
    }
    expect(formatWeek(first)).to.equal('January 7, 2027')
    expect(weekToMs(first) / 1000).to.be.greaterThan(NOW + 7 * DAY)
    expect(weekToMs(last) / 1000).to.be.at.most(NOW + 4 * 365 * DAY)
    expect(weekToMs(last + 1) / 1000).to.be.greaterThan(NOW + 4 * 365 * DAY)
  })

  it('extends a lock by at least a week, and not past four years', () => {
    const end = weekToMs(msToWeek((NOW + 30 * DAY) * 1000)) / 1000
    expect(weekToMs(lockWeeks(NOW, end).first) / 1000).to.equal(end + 7 * DAY)
    const longest = lockWeeks(NOW)
    const { first, last } = lockWeeks(NOW, weekToMs(longest.last) / 1000)
    expect(first).to.be.greaterThan(last)
  })

  it('turns a length into a date on offer', () => {
    const weeks = lockWeeks(NOW)
    expect(formatWeek(weekAfter(365, NOW, weeks))).to.equal('December 30, 2027')
    expect(weekAfter(1, NOW, weeks)).to.equal(weeks.first)
    expect(weekAfter(5000, NOW, weeks)).to.equal(weeks.last)
  })

  it('only offers lengths that make an existing lock longer', () => {
    const labels = (end?: number) => lengthsOnOffer(NOW, lockWeeks(NOW, end)).map((l) => l.label)
    expect(labels()).to.deep.equal(['3 months', '1 year', '2 years', '4 years'])
    expect(labels(weekToMs(msToWeek((NOW + 400 * DAY) * 1000)) / 1000)).to.deep.equal([
      '2 years',
      '4 years',
    ])
  })

  it('works out votes like the contract', () => {
    expect(lockPower(10_000, NOW + 4 * 365 * DAY, NOW)).to.deep.equal({
      vMooney: 10_000,
      votes: 100,
    })
    expect(lockPower(10_000, NOW + 365 * DAY, NOW)).to.deep.equal({ vMooney: 2500, votes: 50 })
    expect(lockPower(10_000, NOW - DAY, NOW).votes).to.equal(0)
  })

  it('cleans up a typed amount', () => {
    for (const [typed, amount] of [
      ['1,234.5', '1234.5'],
      ['-7 MOONEY', '7'],
      ['1.2.3', '1.23'],
      ['007', '7'],
      ['0.5', '0.5'],
      ['.5', '.5'],
      ['12.', '12.'],
      ['', ''],
    ]) {
      expect(cleanAmount(typed), typed).to.equal(amount)
    }
  })
})
