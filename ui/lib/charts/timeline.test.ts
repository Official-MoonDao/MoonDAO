import assert from 'node:assert/strict'
import { DAY_SECONDS, lastDays, shortNumbers, timelinePoints } from './timeline'

const at = (day: number) => day * DAY_SECONDS
const range: [number, number] = [at(10), at(14)]
const direct = {
  timestampField: 'timestamp',
  valueField: 'value',
  dataProcessing: 'direct' as const,
  fillMissingDays: true,
}

describe('timeline points', () => {
  it('covers the asked number of days, today included', () => {
    const [from, to] = lastDays(7, at(20) + 3600)
    assert.equal(from, at(14))
    assert.equal(to, at(21))
  })

  it('holds the last known value on days without one', () => {
    const rows = [
      { timestamp: at(8), value: 5 },
      { timestamp: at(12) + 60, value: 9 },
    ]
    assert.deepEqual(
      timelinePoints(rows, range, direct).map(({ value }) => value),
      [5, 5, 9, 9]
    )
  })

  it('draws nothing for the days before the first known value', () => {
    const points = timelinePoints([{ timestamp: at(12), value: 9 }], range, direct)
    assert.deepEqual(points, [
      { timestamp: at(12), value: 9 },
      { timestamp: at(13), value: 9 },
    ])
  })

  it('counts rows up when the chart is cumulative', () => {
    const rows = [at(11), at(9), at(12)].map((timestamp) => ({ timestamp }))
    assert.deepEqual(
      timelinePoints(rows, range, {
        ...direct,
        dataProcessing: 'cumulative',
        fillMissingDays: false,
      }).map(({ value }) => value),
      [1, 2, 3, 3]
    )
  })

  it('has no points without data', () => {
    assert.deepEqual(timelinePoints([], range, direct), [])
  })

  it('writes axis labels short, but never the same one twice', () => {
    assert.deepEqual([0, 400_000, 1_200_000].map(shortNumbers(1_200_000, 1_200_000)), [
      '0',
      '400K',
      '1.2M',
    ])
    assert.deepEqual([1_102_000, 1_106_000].map(shortNumbers(1_110_000, 12_000)), [
      '1.102M',
      '1.106M',
    ])
    assert.equal(shortNumbers(5, 5)(3), '3')
  })
})
