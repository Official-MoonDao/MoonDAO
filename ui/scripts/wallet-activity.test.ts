import { expect } from 'chai'
import {
  dollars,
  knownHoldings,
  shortAddress,
  tokenAmount,
  transferRow,
} from '../lib/treasury/walletActivity'

const WALLET = '0xce4a1E86a5c47CD677338f53DA22A91d85cab2c9'
const transfer = {
  hash: '0x1',
  from: WALLET.toLowerCase(),
  value: '500000000000000000',
  tokenDecimal: '18',
  tokenSymbol: 'WETH',
  timeStamp: '1700000000',
}

describe('treasury wallet', () => {
  it("doesn't round small amounts to nothing", () => {
    expect(tokenAmount(0.5)).to.equal('0.5')
    expect(tokenAmount(0.00001)).to.equal('under 0.0001')
    expect(tokenAmount(12.345)).to.equal('12.35')
    expect(tokenAmount(1234567.8)).to.equal('1,234,568')
    expect(tokenAmount(0)).to.equal('0')
    expect(tokenAmount(NaN)).to.equal('–')
    expect(dollars(NaN)).to.equal('–')
    expect(shortAddress(WALLET)).to.equal('0xce4a…b2c9')
  })

  it('lists known tokens, largest first, without counting MOONEY', () => {
    const rows = knownHoldings([
      { symbol: 'DAI', balance: 10, usd: 10 },
      { symbol: 'visit-scam.example', balance: 9e9, usd: 9e9 },
      { symbol: 'ETH', balance: 2, usd: 8000 },
      { symbol: 'USDC', balance: 0, usd: 0 },
      { symbol: 'MOONEY', balance: 5000, usd: 1 },
    ])
    expect(rows.map(({ symbol }) => symbol)).to.deep.equal(['ETH', 'DAI', 'MOONEY'])
    expect(rows[0].value).to.equal('$8,000')
    expect(rows[2].value).to.equal('Not counted')
  })

  it('describes a transfer', () => {
    expect(transferRow(transfer, WALLET)).to.deep.equal({
      hash: '0x1',
      sent: true,
      known: true,
      amount: '0.5 WETH',
      date: 'Nov 14, 2023',
    })
    const scam = transferRow(
      { ...transfer, from: '0x2', tokenSymbol: 'claim at x.example' },
      WALLET
    )
    expect(scam).to.include({ sent: false, known: false, amount: 'an unknown token' })
  })
})
