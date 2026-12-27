/// <reference types="node" />
/// <reference types="mocha" />
import assert from 'assert'
import { trainingSaving, VERIFIED_CLASS } from '../lib/home/trainingSaving'

const BEFORE = new Date('2027-01-05T12:00:00Z')

describe('homepage training saving', () => {
  it('is the markup a Citizen does not pay on the next class', () => {
    assert.equal(trainingSaving([VERIFIED_CLASS], BEFORE), 100)
  })

  it('ignores merch, ended classes and prices in other currencies', () => {
    const others = [
      { ...VERIFIED_CLASS, title: 'The Inspired 24 - 3" Sticker', price: '8.00' },
      { ...VERIFIED_CLASS, price: '500', endTime: 1700000000 },
      { ...VERIFIED_CLASS, price: '0.3', currency: 'ETH' },
    ]
    assert.equal(trainingSaving(others, BEFORE), null)
    assert.equal(trainingSaving([...others, VERIFIED_CLASS], BEFORE), 100)
  })

  it('goes away once the class is over', () => {
    assert.equal(trainingSaving([VERIFIED_CLASS], new Date('2027-03-01T00:00:00Z')), null)
  })
})
