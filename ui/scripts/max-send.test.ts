import { expect } from 'chai'
import { L2_GAS_BUDGET_WEI } from '../lib/rpc/gasBudget'
import { maxSendAmount, sendReserveWei } from '../lib/tokens/maxSend'

const ETH = 10n ** 18n
const GWEI = 10n ** 9n

describe('Send Max', () => {
  it('keeps back the most a transfer can cost on Ethereum and Polygon', () => {
    // A plain transfer locks 21,000 gas at the highest fee.
    expect(sendReserveWei(1, 50n * GWEI) >= 21_000n * 50n * GWEI).to.equal(true)
    expect(sendReserveWei(1, 50n * GWEI)).to.equal(15n * 10n ** 14n)
    expect(sendReserveWei(137, 250n * GWEI)).to.equal(75n * 10n ** 14n)
  })

  it('keeps back the shared budget on L2s, and more when fees are high', () => {
    for (const chainId of [42161, 8453, 421614, 11155420]) {
      expect(sendReserveWei(chainId, GWEI / 50n)).to.equal(L2_GAS_BUDGET_WEI)
    }
    expect(sendReserveWei(42161, 100n * GWEI)).to.equal(3n * 10n ** 15n)
  })

  it('still keeps something back when the gas price is unknown', () => {
    for (const chainId of [1, 137, 42161, 8453, 11155111]) {
      expect(sendReserveWei(chainId) > 0n, String(chainId)).to.equal(true)
    }
  })

  it('takes the fee off the balance, and never goes below 0', () => {
    expect(maxSendAmount(2n * ETH, 18, ETH / 1000n)).to.equal('1.999')
    expect(maxSendAmount(ETH / 1000n, 18, ETH / 1000n)).to.equal('0')
    expect(maxSendAmount(1n, 18, ETH)).to.equal('0')
  })

  it('gives every digit of a token balance', () => {
    expect(maxSendAmount(123456123456789012345678n, 18)).to.equal('123456.123456789012345678')
    expect(maxSendAmount(1n, 7)).to.equal('0.0000001')
    expect(maxSendAmount(40n, 0)).to.equal('40')
  })
})
