/// <reference types="node" />
/// <reference types="mocha" />
import assert from 'assert'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { unexpiredDirectory } from '../lib/join/unexpired'
import SignupPrice from '../components/onboarding/SignupPrice'

describe('annual signup disclosures', () => {
  it('shows the public price, not a promised invite discount or automatic voting power', () => {
    const html = renderToStaticMarkup(
      createElement(SignupPrice, {
        kind: 'citizen',
        priceEth: 0.05,
        priceUsd: 145.6,
        hasInvite: true,
        includesMooney: true,
      })
    )
    assert.match(html, /~\$146 \/ Year \(0.05 ETH\)/)
    assert.match(html, /Verified discounts/)
    assert.match(html, /sponsored invite does not buy MOONEY/)
    assert.match(html, /One quarter of paid Citizen dues buys MOONEY/)
    assert.match(html, /Voting power requires locked MOONEY/)
  })

  it('does not promise a MOONEY purchase when checkout is not live', () => {
    const html = renderToStaticMarkup(
      createElement(SignupPrice, {
        kind: 'citizen',
        priceEth: null,
        priceUsd: 0,
        hasInvite: false,
        includesMooney: false,
      })
    )
    assert.doesNotMatch(html, /buys MOONEY|\$0 |invite/)
    assert.match(html, /Renew manually/)
  })

  it('keeps the live Team price when there is no USD quote', () => {
    const html = renderToStaticMarkup(
      createElement(SignupPrice, { kind: 'team', priceEth: 0.25, priceUsd: 0 })
    )
    assert.match(html, /0.25 ETH \/ Year/)
    assert.match(html, /12 months/)
    assert.doesNotMatch(html, /MOONEY|\$/)
  })
})

const expires = (time: number) => ({
  success: true,
  returnData: `0x${time.toString(16).padStart(64, '0')}`,
})

describe('unexpired directory', () => {
  it('checks unique, unblocked IDs including zero and excludes expiry at the cutoff', async () => {
    const rows = [0, 1, 2, 2, '3', '', null, -1].map((id) => ({ id }))
    const result = await unexpiredDirectory(rows, new Set([1]), 100, async (ids) => {
      assert.deepStrictEqual(ids, [0, 2, 3])
      return [expires(101), expires(100), expires(99)]
    })
    assert.deepStrictEqual(result, { valid: [{ id: 0 }], count: 1 })
  })

  it('distinguishes no unexpired memberships from unavailable reads', async () => {
    const rows = [{ id: 1 }, { id: 2 }]
    const empty = await unexpiredDirectory(rows, new Set(), 100, async () => [
      expires(1),
      expires(2),
    ])
    assert.deepStrictEqual(empty, { valid: [], count: 0 })
    for (const failure of [
      { success: false, returnData: '0x' },
      { success: true, returnData: '0x' },
    ]) {
      const partial = await unexpiredDirectory(rows, new Set(), 100, async () => [
        expires(101),
        failure,
      ])
      assert.deepStrictEqual(partial, { valid: [{ id: 1 }], count: null })
    }
  })

  it('never adds expired or unchecked entries after a failed batch', async () => {
    const rows = Array.from({ length: 201 }, (_, id) => ({ id }))
    const result = await unexpiredDirectory(rows, new Set(), 100, async (ids) => {
      if (ids[0] === 0) throw new Error('simulated RPC outage')
      return [expires(101)]
    })
    assert.deepStrictEqual(result, { valid: [{ id: 200 }], count: null })
  })
})
