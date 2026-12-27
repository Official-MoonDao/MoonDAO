/// <reference types="node" />
/// <reference types="mocha" />
import assert from 'assert'
import { yearPrice } from '../components/home/citizen/yearPrice'

describe('homepage year price', () => {
  it('uses the live dollar quote, then ETH, then the terms with no figure', () => {
    assert.equal(
      yearPrice({ quotedUsd: 121, yearEthLabel: '0.036 ETH' }),
      'About $121 for 12 months'
    )
    assert.equal(
      yearPrice({ quotedUsd: null, yearEthLabel: '0.036 ETH' }),
      '0.036 ETH for 12 months'
    )
    assert.equal(yearPrice({ quotedUsd: null, yearEthLabel: null }), 'One payment, 12 months')
  })
})
