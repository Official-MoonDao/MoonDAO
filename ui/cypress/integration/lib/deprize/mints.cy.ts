import { DEPRIZE_MINT_ADDRESSES } from 'const/config'
import { deprizeMintAddresses } from '@/lib/deprize/mints'

const OLD = '0x1111111111111111111111111111111111111111'
const NEW = '0x2222222222222222222222222222222222222222'

describe('deprizeMintAddresses', () => {
  it('lists the current mint, then past ones', () => {
    expect(deprizeMintAddresses('arbitrum', { arbitrum: NEW }, { arbitrum: [OLD] })).to.deep.equal([
      NEW,
      OLD,
    ])
    expect(deprizeMintAddresses('arbitrum', { arbitrum: NEW }, {})).to.deep.equal([NEW])
  })

  it('is empty on a chain with no mint', () => {
    expect(deprizeMintAddresses('arbitrum-sepolia')).to.deep.equal([])
    expect(deprizeMintAddresses('base')).to.deep.equal([])
  })

  it('starts with the configured mint', () => {
    expect(deprizeMintAddresses('arbitrum')[0]).to.equal(DEPRIZE_MINT_ADDRESSES.arbitrum)
  })
})
