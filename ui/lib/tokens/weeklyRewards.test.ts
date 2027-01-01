import { expect } from 'chai'
import {
  addUp,
  formatEth,
  formatEthInUsd,
  formatVMooney,
  keepKnown,
  listNames,
} from './weeklyRewards'

const eth = (amount: number) => BigInt(Math.round(amount * 1e6)) * BigInt(1e12)

describe('weekly rewards', () => {
  it('adds up the networks that answered and names the ones that did not', () => {
    expect(
      addUp([
        { network: 'Ethereum', value: eth(0.5) },
        { network: 'Arbitrum', value: null },
        { network: 'Base', value: eth(0.25) },
      ])
    ).to.deep.equal({ total: eth(0.75), missing: ['Arbitrum'] })
  })

  it('has no total, rather than 0, when nothing could be read', () => {
    expect(addUp([{ network: 'Ethereum', value: null }])).to.deep.equal({
      total: null,
      missing: ['Ethereum'],
    })
  })

  it('keeps a real 0', () => {
    expect(addUp([{ network: 'Ethereum', value: BigInt(0) }]).total).to.equal(BigInt(0))
    expect(formatEth(BigInt(0))).to.equal('0 ETH')
  })

  it('keeps the last good answer when a refresh fails', () => {
    const previous = [
      { network: 'Ethereum', value: BigInt(3) },
      { network: 'Base', value: null },
    ]
    const next = [
      { network: 'Ethereum', value: null },
      { network: 'Base', value: BigInt(2) },
    ]
    expect(keepKnown(next, previous)).to.deep.equal([
      { network: 'Ethereum', value: BigInt(3) },
      { network: 'Base', value: BigInt(2) },
    ])
    expect(keepKnown(next, null)).to.equal(next)
  })

  it('does not round a small amount down to 0', () => {
    expect(formatEth(eth(0.00002))).to.equal('Under 0.0001 ETH')
    expect(formatEth(eth(0.1234))).to.equal('0.1234 ETH')
    expect(formatVMooney(BigInt(5))).to.equal('Under 0.0001')
    expect(formatVMooney(eth(0.0123))).to.equal('0.0123')
    expect(formatVMooney(eth(1234.56789))).to.equal('1,234.5679')
    expect(formatVMooney(BigInt(0))).to.equal('0')
  })

  it('leaves dollars out without a price, and when they would say $0.00', () => {
    expect(formatEthInUsd(eth(1), 0)).to.equal(null)
    expect(formatEthInUsd(eth(1), null)).to.equal(null)
    expect(formatEthInUsd(eth(0.000001), 3000)).to.equal(null)
    expect(formatEthInUsd(eth(0.5), 3000)).to.equal('$1,500.00')
  })

  it('lists names the way they are read out', () => {
    expect(listNames([])).to.equal('')
    expect(listNames(['Base'])).to.equal('Base')
    expect(listNames(['Ethereum', 'Arbitrum', 'Base'])).to.equal('Ethereum, Arbitrum and Base')
  })
})
