/// <reference types="node" />
/// <reference types="mocha" />
import assert from 'assert'
import fs from 'fs'
import path from 'path'
import { VERIFIED_TOTALS } from '../lib/home/homeTotals'
import { formatCountStat, resolveCitizenCount } from '../lib/stats/publicFigures'
import {
  displayedYearUsd,
  FALLBACK_CITIZEN_YEAR_USD,
  FALLBACK_TEAM_YEAR_USD,
  formatYearlyUsd,
  citizenMooneyWei,
  nonprofitTeamYearWei,
  publicYearWei,
  SECONDS_PER_YEAR,
  withMooneyQuarter,
  quotedYearUsd,
  yearlyUsd,
  yearPriceLabel,
  yearQuote,
} from '../lib/subscription/publicYearPrice'

const uiRoot = path.join(__dirname, '..')

describe('public citizen count', () => {
  it('shows the same figure as the homepage when supply is missing or zero', () => {
    assert.strictEqual(resolveCitizenCount(null), VERIFIED_TOTALS.citizens)
    assert.strictEqual(resolveCitizenCount(undefined), VERIFIED_TOTALS.citizens)
    assert.strictEqual(resolveCitizenCount(0), VERIFIED_TOTALS.citizens)
    assert.strictEqual(resolveCitizenCount(Number.NaN), VERIFIED_TOTALS.citizens)
  })

  it('keeps a real supply', () => {
    assert.strictEqual(resolveCitizenCount(641), 641)
    assert.strictEqual(resolveCitizenCount(641.8), 641)
  })

  it('does not format a literal zero', () => {
    assert.strictEqual(formatCountStat(0, '', '+'), '')
    assert.strictEqual(
      formatCountStat(resolveCitizenCount(null), '', '+'),
      `${VERIFIED_TOTALS.citizens}+`
    )
    assert.strictEqual(formatCountStat(8, '$', 'M+'), '$8M+')
    assert.strictEqual(formatCountStat(12_000, '', '+'), '12,000+')
    const initial = [
      formatCountStat(resolveCitizenCount(null), '', '+'),
      formatCountStat(8, '$', 'M+'),
      formatYearlyUsd(0),
    ].join(' ')
    assert.ok(!initial.includes('0+ Citizens'))
    assert.ok(!initial.includes('$0M+'))
    assert.ok(!initial.includes('~$0'))
  })
})

describe('public yearly USD', () => {
  it('prices a citizen year with the MOONEY quarter and a team year at the standard price', () => {
    const perSecond = BigInt(1_000_000_000)
    const treasury = perSecond * BigInt(SECONDS_PER_YEAR)
    assert.strictEqual(
      publicYearWei({
        kind: 'citizen',
        pricePerSecond: perSecond,
        citizenCheckoutLive: false,
      }),
      treasury
    )
    assert.strictEqual(
      publicYearWei({
        kind: 'citizen',
        pricePerSecond: perSecond,
        citizenCheckoutLive: true,
      }),
      withMooneyQuarter(treasury)
    )
    assert.strictEqual(
      publicYearWei({
        kind: 'team',
        pricePerSecond: perSecond,
        citizenCheckoutLive: false,
      }),
      treasury
    )
    assert.strictEqual(
      publicYearWei({
        kind: 'citizen',
        pricePerSecond: BigInt(0),
        citizenCheckoutLive: true,
      }),
      BigInt(0)
    )
  })

  it('keeps the lower team price apart, since only listed wallets are charged it', () => {
    const perSecond = BigInt(9_804_033_486)
    const standard = publicYearWei({
      kind: 'team',
      pricePerSecond: perSecond,
      citizenCheckoutLive: false,
    })
    const nonprofit = nonprofitTeamYearWei(perSecond, BigInt(601))!
    assert.strictEqual(nonprofit, (standard * BigInt(399)) / BigInt(1000))
    assert.strictEqual(Math.round((Number(standard) / 1e18) * 1613.96), 499)
    assert.strictEqual(Math.round((Number(nonprofit) / 1e18) * 1613.96), 199)
    // No discount on the contract means no such price to show.
    assert.strictEqual(nonprofitTeamYearWei(perSecond, BigInt(0)), null)
    assert.strictEqual(nonprofitTeamYearWei(BigInt(0), BigInt(601)), null)
  })

  it('counts the MOONEY part of a citizen year only once the checkout is live', () => {
    const perSecond = BigInt(1_000)
    const treasury = perSecond * BigInt(SECONDS_PER_YEAR)
    assert.strictEqual(citizenMooneyWei(perSecond, true), withMooneyQuarter(treasury) - treasury)
    assert.strictEqual(citizenMooneyWei(perSecond, false), BigInt(0))
    assert.strictEqual(citizenMooneyWei(BigInt(0), true), BigInt(0))
  })

  it('converts ETH to a positive USD amount and never falls through to zero', () => {
    assert.strictEqual(
      yearlyUsd({
        yearEth: 0.036,
        ethUsd: 4000,
        fallbackEth: 0.036,
        fallbackUsd: FALLBACK_CITIZEN_YEAR_USD,
      }),
      144
    )
    assert.strictEqual(
      yearlyUsd({
        yearEth: null,
        ethUsd: 4000,
        fallbackEth: 0.036,
        fallbackUsd: FALLBACK_CITIZEN_YEAR_USD,
      }),
      144
    )
    assert.strictEqual(
      yearlyUsd({
        yearEth: null,
        ethUsd: null,
        fallbackEth: 0.036,
        fallbackUsd: FALLBACK_CITIZEN_YEAR_USD,
      }),
      FALLBACK_CITIZEN_YEAR_USD
    )
    assert.ok(FALLBACK_CITIZEN_YEAR_USD > 0)
    assert.ok(FALLBACK_TEAM_YEAR_USD > 0)
    assert.strictEqual(formatYearlyUsd(0), `~$${FALLBACK_CITIZEN_YEAR_USD} / Year`)
    assert.strictEqual(formatYearlyUsd(1260, FALLBACK_TEAM_YEAR_USD), '~$1,260 / Year')
    assert.ok(!formatYearlyUsd(0).includes('~$0'))
    assert.ok(!formatYearlyUsd(1260, FALLBACK_TEAM_YEAR_USD).includes('ETH'))
  })

  it('quotes dollars only from a real contract price and ETH quote', () => {
    assert.strictEqual(quotedYearUsd(0.036, 3500), 126)
    assert.strictEqual(quotedYearUsd(0.036, 7000), 252)
    assert.strictEqual(quotedYearUsd(null, 3500), null)
    assert.strictEqual(quotedYearUsd(0.036, null), null)
  })

  it('labels a year in dollars, then ETH, and never with a made-up figure', () => {
    assert.strictEqual(yearPriceLabel(yearQuote(0.36, 3500)), '~$1,260 / Year')
    assert.strictEqual(yearPriceLabel(yearQuote(0.036, null)), '0.036 ETH / Year')
    assert.strictEqual(yearPriceLabel(yearQuote(null, 3500)), 'Priced in ETH')
    assert.strictEqual(yearPriceLabel(yearQuote(null, null)), 'Priced in ETH')
  })

  it('prefers a live USD quote, then the server quote, and ignores zeros', () => {
    assert.strictEqual(displayedYearUsd(0, 140, 126), 140)
    assert.strictEqual(displayedYearUsd(undefined, undefined, 126), 126)
    assert.strictEqual(displayedYearUsd(151.4, 140, 126), 151)
  })
})

describe('server HTML does not start public stats at zero', () => {
  it('CountUp paints its target instead of useState(0)', () => {
    const source = fs.readFileSync(path.join(uiRoot, 'components/home/landing/CountUp.tsx'), 'utf8')
    assert.ok(source.includes('useState(to)'))
    assert.ok(!source.includes('useState(0)'))
    assert.ok(source.includes('formatCountStat'))
  })

  it('/join reads its price on the server and never makes one up', () => {
    const source = fs.readFileSync(path.join(uiRoot, 'pages/join.tsx'), 'utf8')
    assert.ok(!source.includes('citizenUsdPrice || 0'))
    assert.ok(!source.includes('teamUsdPrice || 0'))
    assert.ok(!source.includes('Arbitrum ETH'))
    assert.ok(source.includes('readCitizenYearPrice()'))
  })

  it('no page or checkout shows a placeholder price', () => {
    for (const file of [
      'pages/index.tsx',
      'pages/join.tsx',
      'pages/dude-perfect.tsx',
      'lib/citizen/useCitizenOffer.ts',
      'lib/home/readCitizenYearPrice.ts',
      'pages/citizen/index.tsx',
      'pages/team/index.tsx',
      'pages/citizenship/[[...angle]].tsx',
      'components/onboarding/CitizenTier.tsx',
      'components/onboarding/TeamTier.tsx',
      'lib/onboarding/useTeamCheckout.ts',
    ]) {
      const source = fs.readFileSync(path.join(uiRoot, file), 'utf8')
      assert.ok(!source.includes('FALLBACK_'), file)
    }
  })
})
