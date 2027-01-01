import { expect } from 'chai'
import { formatBalance, networkName, shortAddress, walletName } from './walletDisplay'

describe('wallet display', () => {
  it('keeps a small balance from reading as zero', () => {
    expect(formatBalance(0)).to.equal('0')
    expect(formatBalance(0.00003)).to.equal('0.00003')
    expect(formatBalance(0.00000004)).to.equal('under 0.000001')
    expect(formatBalance(0.02)).to.equal('0.02')
    expect(formatBalance(125000)).to.equal('125,000')
    expect(formatBalance(1.23456789)).to.equal('1.2346')
  })

  it('never prints NaN', () => {
    expect(formatBalance(NaN)).to.equal('')
    expect(formatBalance(Infinity)).to.equal('')
  })

  it('shortens an address and leaves a short one alone', () => {
    expect(shortAddress('0x1234567890abcdef1234567890abcdef12345678')).to.equal('0x1234…5678')
    expect(shortAddress('0x1234')).to.equal('0x1234')
  })

  it('names wallets the way their makers do', () => {
    expect(walletName('privy')).to.equal('MoonDAO wallet')
    expect(walletName('coinbase_wallet')).to.equal('Coinbase Wallet')
    expect(walletName('rainbow', 'Rainbow')).to.equal('Rainbow')
    expect(walletName('some_new_wallet')).to.equal('Some new wallet')
    expect(walletName(undefined)).to.equal('Wallet')
  })

  it('names a network, or says which one it is', () => {
    expect(networkName({ id: 42161, name: 'Arbitrum One' })).to.equal('Arbitrum')
    expect(networkName({ id: 11155111, name: 'Sepolia' })).to.equal('Sepolia')
    expect(networkName({ id: 5 })).to.equal('network 5')
  })
})
