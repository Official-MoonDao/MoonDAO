/// <reference types="node" />
/// <reference types="mocha" />
import assert from 'assert'
import { countProjectRows, mergeTotals, VERIFIED_TOTALS } from '../lib/home/homeTotals'
import { raceLeaders } from '../lib/home/raceLeaders'

describe('homepage totals', () => {
  const options = {
    fundedStatuses: [0, 2],
    isBlocked: (row: { id: number }) => row.id === 4,
  }

  it('counts funded projects and leaves out blocked and unfunded rows', () => {
    const rows = [
      { id: 1, MDP: 10, active: 0 },
      { id: 2, MDP: 11, active: 2 },
      { id: 3, MDP: 12, active: 1 },
      { id: 4, MDP: 13, active: 0 },
    ]
    assert.strictEqual(countProjectRows(rows, options).projects, 2)
  })

  it('takes the latest proposal number and ignores test rows', () => {
    const rows = [
      { id: 1, MDP: 281, active: 1 },
      { id: 2, MDP: 999, active: 1 },
      { id: 3, MDP: 1000, active: 1 },
    ]
    assert.strictEqual(countProjectRows(rows, options).proposals, 281)
    assert.strictEqual(countProjectRows([], options).proposals, 0)
  })

  it('uses live numbers as they grow and the verified ones when a read fails', () => {
    assert.deepStrictEqual(mergeTotals({}), VERIFIED_TOTALS)
    assert.deepStrictEqual(mergeTotals({ citizens: null, projects: 0 }), VERIFIED_TOTALS)
    assert.strictEqual(mergeTotals({ citizens: 300 }).citizens, 300)
    assert.strictEqual(mergeTotals({ citizens: 300 }).projects, VERIFIED_TOTALS.projects)
  })
})

describe('race leaders', () => {
  it('ranks by chance and rounds', () => {
    assert.deepStrictEqual(raceLeaders(['a', 'b', 'c', 'd'], [10.4, 40.2, 30.6, 18.8]), [
      { name: 'b', percent: 40 },
      { name: 'c', percent: 31 },
      { name: 'd', percent: 19 },
    ])
  })

  it('names nobody when a price is missing or the field is level', () => {
    assert.strictEqual(raceLeaders(['a', 'b'], [60, NaN]), null)
    assert.strictEqual(raceLeaders(['a', 'b'], [60]), null)
    assert.strictEqual(raceLeaders(['a', 'b'], [50, 50]), null)
    assert.strictEqual(raceLeaders([], []), null)
  })
})
