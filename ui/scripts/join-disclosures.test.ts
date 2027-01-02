/// <reference types="node" />
/// <reference types="mocha" />
import assert from 'assert'
import fs from 'fs'
import path from 'path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { unexpiredDirectory } from '../lib/join/unexpired'
import { Steps } from '../components/layout/Steps'
import CitizenPriceDetails from '../components/onboarding/CitizenPriceDetails'

const priceDetails = (
  price: Record<string, unknown> = {},
  quote: { yearUsd: number | null; listedEth: number | null } = { yearUsd: 55, listedEth: null }
) =>
  renderToStaticMarkup(
    createElement(CitizenPriceDetails, {
      price: {
        freeMint: false,
        trialDays: undefined,
        discountPercent: null,
        dueEth: 0.036,
        fullEth: 0.036,
        networkFeeEth: 0.00001,
        bridgeFeeEth: 0,
        mooneyShare: 0.25,
        ...price,
      } as any,
      chains: [],
      chain: undefined as any,
      selectChain: () => {},
      ...quote,
      locked: false,
    })
  )

describe('annual signup disclosures', () => {
  it('says what a paid citizenship buys, and that voting power is not automatic', () => {
    const html = priceDetails()
    assert.match(html, /0.036 ETH/)
    assert.match(html, /12 months/)
    assert.match(html, /Renew manually/)
    assert.match(html, /One quarter of paid Citizen dues buys MOONEY/)
    assert.match(html, /Voting power requires locked MOONEY/)
  })

  it('follows the split when the checkout sets it in ETH', () => {
    const html = priceDetails({ dueEth: 0.06134, mooneyShare: 0.01549 / 0.06134 })
    assert.match(html, /0.0613 ETH/)
    assert.match(html, /About a quarter of paid Citizen dues buys MOONEY/)
  })

  it('does not promise a MOONEY purchase when checkout is not live', () => {
    const html = priceDetails({ mooneyShare: null })
    assert.doesNotMatch(html, /buys MOONEY|\$0 |invite/)
    assert.match(html, /Renew manually/)
  })

  it('gives the ETH price after a trial when there is no dollar quote, and never a null', () => {
    const trial = { freeMint: true, trialDays: 30 }
    assert.match(
      priceDetails(trial, { yearUsd: null, listedEth: 0.036 }),
      /costs 0\.036 ETH a year/
    )
    assert.doesNotMatch(
      priceDetails(trial, { yearUsd: null, listedEth: null }),
      /\$|null|NaN|Staying after/
    )
  })

  it('says a free invite buys no MOONEY, and that a discount is for the first year', () => {
    assert.match(priceDetails({ freeMint: true }), /free invite does not buy MOONEY/)
    assert.match(priceDetails({ freeMint: true, trialDays: 30 }), /costs about \$55 a year/)
    const html = priceDetails({ discountPercent: 50, dueEth: 0.018 })
    assert.match(html, /50% off the first year. Later years are full price/)
  })

  it('seeds /citizen pricing on the server so first paint never flashes the stale fallback', () => {
    const citizenPage = fs.readFileSync(
      path.join(__dirname, '..', 'pages/citizen/index.tsx'),
      'utf8'
    )
    assert.match(citizenPage, /getStaticProps/)
    assert.match(citizenPage, /readPublicYearlyUsd/)
    assert.match(citizenPage, /yearQuote\(/)
    assert.doesNotMatch(citizenPage, /FALLBACK_/)
  })

  it('keeps short step labels visible on mobile viewports', () => {
    const html = renderToStaticMarkup(
      createElement(Steps, {
        steps: ['Profile', 'Checkout'],
        currStep: 0,
        lastStep: 0,
        setStep: () => {},
      })
    )
    assert.match(html, />Profile</)
    assert.match(html, />Checkout</)
    assert.doesNotMatch(html, /hidden sm:inline">Profile/)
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
    assert.deepStrictEqual(result, [{ id: 0 }])
  })

  it('leaves out entries whose expiry read fails', async () => {
    const rows = [{ id: 1 }, { id: 2 }]
    for (const failure of [
      { success: false, returnData: '0x' },
      { success: true, returnData: '0x' },
    ]) {
      const partial = await unexpiredDirectory(rows, new Set(), 100, async () => [
        expires(101),
        failure,
      ])
      assert.deepStrictEqual(partial, [{ id: 1 }])
    }
  })

  it('never adds expired or unchecked entries after a failed batch', async () => {
    const rows = Array.from({ length: 201 }, (_, id) => ({ id }))
    const result = await unexpiredDirectory(rows, new Set(), 100, async (ids) => {
      if (ids[0] === 0) throw new Error('simulated RPC outage')
      return [expires(101)]
    })
    assert.deepStrictEqual(result, [{ id: 200 }])
  })
})
