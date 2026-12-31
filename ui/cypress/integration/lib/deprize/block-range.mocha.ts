import { expect } from 'chai'
import { readBlockRange } from '../../../../lib/deprize/blockRange'

const tooWide = new Error('query spans too many blocks')
const isTooWide = (error: unknown) => error === tooWide

/** A node that refuses ranges wider than `limit` and returns one row per 1,000 blocks. */
function node(limit: bigint) {
  const calls: Array<[bigint, bigint]> = []
  const read = async (from: bigint, to: bigint) => {
    calls.push([from, to])
    if (to - from + 1n > limit) throw tooWide
    const rows: bigint[] = []
    for (let b = ((from + 999n) / 1000n) * 1000n; b <= to; b += 1000n) rows.push(b)
    return rows
  }
  return { calls, read }
}

describe('readBlockRange', () => {
  it('uses one request when the node takes the whole range', async () => {
    const { calls, read } = node(1_000_000n)
    const rows = await readBlockRange({
      fromBlock: 1n,
      toBlock: 5_000n,
      minStep: 2_000n,
      read,
      isTooWide,
    })
    expect(calls).to.have.length(1)
    expect(rows).to.deep.equal([1000n, 2000n, 3000n, 4000n, 5000n])
  })

  it('halves the step instead of dropping to thousands of small requests', async () => {
    // The live case: 18.6 million blocks against a node that allows 10 million.
    const { calls, read } = node(10_000_000n)
    const rows = await readBlockRange({
      fromBlock: 518_890_846n,
      toBlock: 537_544_593n,
      minStep: 2_000n,
      read,
      isTooWide,
    })
    expect(calls).to.have.length(3)
    expect(rows).to.have.length(18_654)
    expect(new Set(rows).size).to.equal(rows.length)
  })

  it('covers every block once, with no gap at the end', async () => {
    const { calls, read } = node(3_000n)
    await readBlockRange({ fromBlock: 10n, toBlock: 20_011n, minStep: 2_000n, read, isTooWide })
    const served = calls.filter(([from, to]) => to - from + 1n <= 3_000n)
    expect(served[0][0]).to.equal(10n)
    expect(served[served.length - 1][1]).to.equal(20_011n)
    served.slice(1).forEach(([from], i) => expect(from).to.equal(served[i][1] + 1n))
  })

  it('stops when the smallest step is refused, and passes other errors on', async () => {
    const strict = node(10n)
    const refused = await readBlockRange({
      fromBlock: 0n,
      toBlock: 100_000n,
      minStep: 2_000n,
      read: strict.read,
      isTooWide,
    }).catch((e) => e)
    expect(refused).to.equal(tooWide)

    const broken = new Error('network down')
    const other = await readBlockRange({
      fromBlock: 0n,
      toBlock: 100_000n,
      minStep: 2_000n,
      read: async () => {
        throw broken
      },
      isTooWide,
    }).catch((e) => e)
    expect(other).to.equal(broken)
  })

  it('asks for nothing when the range is empty', async () => {
    const { calls, read } = node(10n)
    expect(
      await readBlockRange({ fromBlock: 5n, toBlock: 4n, minStep: 2n, read, isTooWide })
    ).to.deep.equal([])
    expect(calls).to.have.length(0)
  })
})
