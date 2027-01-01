import { expect } from 'chai'
import { ethers } from 'ethers'
import { safeActionFailed } from '../lib/safe/executionResult'
import {
  toBaseUnits,
  treasuryTokenDecimals,
  treasuryTokenKey,
  typedAmount,
} from '../lib/safe/sendAmount'

const token = (symbol: string, decimals: number, balance: string, tokenAddress = '0xAbC') => ({
  tokenAddress,
  token: { symbol, decimals },
  balance,
})

describe('Treasury amounts', () => {
  it('counts a token without decimals in whole tokens', () => {
    const tickets = token('TICKET', 0, '40')
    expect(treasuryTokenDecimals(tickets)).to.equal(0)
    expect(toBaseUnits('5', treasuryTokenDecimals(tickets))).to.equal('5')
    expect(typedAmount('5', tickets)).to.equal('5')
    expect(typedAmount('41', tickets)).to.equal('40')
    expect(typedAmount('5.5', tickets)).to.equal(null)
  })

  it('keeps every digit, and never writes a large amount as 1e+21', () => {
    expect(toBaseUnits('1000', 18)).to.equal('1000000000000000000000')
    expect(toBaseUnits('0.1', 18)).to.equal('100000000000000000')
    expect(toBaseUnits('123456.123456789012345678', 18)).to.equal('123456123456789012345678')
    expect(toBaseUnits('1.1', 6)).to.equal('1100000')
  })

  it('stops at the balance, without rounding it up', () => {
    const mooney = token('MOONEY', 18, '123456123456789012345678')
    expect(typedAmount('999999', mooney)).to.equal('123456.123456789012345678')
    expect(toBaseUnits('123456.123456789012345678', 18)).to.equal(mooney.balance)
    expect(typedAmount('9', token('USDC', 6, '2000000'))).to.equal('2')
  })

  it('lets someone type an amount one key at a time', () => {
    const eth = { tokenAddress: null, token: null, balance: '1000000000000000000' }
    for (const value of ['', '.', '.5', '0', '0.', '0.0', '0.05', '1.']) {
      expect(typedAmount(value, eth), value).to.equal(value)
    }
    expect(typedAmount('1x', eth)).to.equal(null)
    expect(typedAmount('1e5', eth)).to.equal(null)
    // The balance didn't load, or is 0.
    expect(typedAmount('3', undefined)).to.equal('3')
    expect(typedAmount('3', { ...eth, balance: '0' })).to.equal('3')
  })

  it('tells two tokens with the same symbol apart', () => {
    const real = token('USDC', 6, '1', '0xAAA1')
    const copy = token('USDC', 18, '1', '0xBBB2')
    expect(treasuryTokenKey(real)).to.equal('0xaaa1')
    expect(treasuryTokenKey(copy)).to.equal('0xbbb2')
    expect(treasuryTokenKey({ tokenAddress: null, token: null, balance: '1' })).to.equal('native')
  })
})

describe('Safe execution result', () => {
  const SAFE = '0x1234567890123456789012345678901234567890'
  const log = (event: string, address = SAFE.toUpperCase().replace('0X', '0x')) => ({
    address,
    topics: [ethers.utils.id(event)],
  })

  it('sees the action inside fail, though the receipt says it succeeded', () => {
    expect(safeActionFailed({ logs: [log('ExecutionFailure(bytes32,uint256)')] }, SAFE)).to.be.true
  })

  it('leaves a transaction that worked alone', () => {
    const success = log('ExecutionSuccess(bytes32,uint256)')
    const otherSafe = log('ExecutionFailure(bytes32,uint256)', '0x' + '9'.repeat(40))
    expect(safeActionFailed({ logs: [success] }, SAFE)).to.be.false
    expect(safeActionFailed({ logs: [success, otherSafe] }, SAFE)).to.be.false
    expect(safeActionFailed({ logs: [{ address: SAFE, topics: [] }] }, SAFE)).to.be.false
    expect(safeActionFailed(undefined, SAFE)).to.be.false
  })
})
