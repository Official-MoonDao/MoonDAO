import {
  refundButtonLabel,
  refundMinimumWei,
  refundTokenAmount,
} from '../../../../lib/mission/refundQuote'

const OWNER = '0x1111111111111111111111111111111111111111'
const OTHER = '0x2222222222222222222222222222222222222222'
const TOKENS = 1000n * 10n ** 18n
const quote = { owner: OWNER, tokenAmount: TOKENS, refundWei: 10n ** 18n }

describe('refund quote', () => {
  it('asks for at least 95% of the quoted refund', () => {
    expect(refundMinimumWei(quote, OWNER, TOKENS)).to.equal(95n * 10n ** 16n)
  })

  it('matches the wallet whatever its letter case', () => {
    const owner = '0xABCDEFabcdefABCDEFabcdefABCDEFabcdefABCD'
    expect(refundMinimumWei({ ...quote, owner }, owner.toLowerCase(), TOKENS)).to.not.equal(null)
  })

  it('refuses when there is no quote or the quote is zero', () => {
    expect(refundMinimumWei(null, OWNER, TOKENS)).to.equal(null)
    expect(refundMinimumWei({ ...quote, refundWei: 0n }, OWNER, TOKENS)).to.equal(null)
  })

  it('refuses a quote made for another wallet or another amount', () => {
    expect(refundMinimumWei(quote, OTHER, TOKENS)).to.equal(null)
    expect(refundMinimumWei(quote, OWNER, TOKENS + 1n)).to.equal(null)
    expect(refundMinimumWei(quote, undefined, TOKENS)).to.equal(null)
    expect(refundMinimumWei({ ...quote, tokenAmount: 0n }, OWNER, 0n)).to.equal(null)
  })

  it('never sends a minimum of zero', () => {
    expect(refundMinimumWei({ ...quote, refundWei: 1n }, OWNER, TOKENS)).to.equal(1n)
  })

  it('uses the balance, then credits, and treats a zero object as zero', () => {
    const zeroObject = { toString: () => '0' }
    expect(refundTokenAmount(5n, 7n)).to.equal(5n)
    expect(refundTokenAmount(zeroObject, 7n)).to.equal(7n)
    expect(refundTokenAmount(undefined, undefined)).to.equal(0n)
    expect(refundTokenAmount('not a number', null)).to.equal(0n)
  })

  it('only offers to redeem once a refund is confirmed', () => {
    expect(refundButtonLabel('loading', '0.0000')).to.equal('Calculating refund…')
    expect(refundButtonLabel('unavailable', '0.0000')).to.not.contain('Redeem')
    expect(refundButtonLabel('ready', '0.9500')).to.equal('Redeem 0.9500 ETH')
  })
})
