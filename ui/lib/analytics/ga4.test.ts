/// <reference types="node" />
/// <reference types="mocha" />
import assert from 'assert'
import fs from 'fs'
import path from 'path'
import vm from 'vm'
import {
  peekCitizenReferral,
  takeCitizenReferral,
  updateCitizenReferral,
} from '../citizen/referral'
import { analyticsDefault, COOKIE_CONSENT_EXEMPT_REGIONS } from '../geo/countryCode'
import { mintClaim, reportRecoveredMint } from '../onboarding/recoveredMint'
import {
  readCitizenOnrampProvider,
  rememberCitizenOnrampProvider,
} from '../onramp/citizenOnrampProvider'
import { applyAnalyticsConsent } from './consent'
import {
  buildGtagInitScript,
  buildPiiStripScript,
  buildPagePath,
  CITIZEN_SIGNUP_STEPS,
  type CitizenSignupStep,
  classifyMintError,
  ctaLocationFromContext,
  flushPendingGa4,
  GA_MEASUREMENT_ID,
  getAttribution,
  joinCtaParams,
  normalizeWalletType,
  planForJoinHref,
  resetAnalyticsState,
  setAttributionGetter,
  setIsCitizen,
  trackBeginCheckout,
  trackCitizenInAppAction,
  trackCitizenInAppBrowser,
  trackCitizenOnrampOpened,
  trackCitizenOnrampReturned,
  trackCitizenPhotoUploaded,
  trackCitizenProfileError,
  trackCitizenProfileSubmitted,
  trackCitizenSignupStep,
  trackCitizenshipLandingView,
  classifyProfileError,
  trackExtendCitizenshipError,
  trackExtendCitizenshipOpen,
  trackExtendCitizenshipSubmit,
  trackExtendCitizenshipSuccess,
  cleanHistoryTarget,
  installGa4HistoryGuards,
  isPiiQueryKey,
  stripPiiFromUrl,
  stripPiiSearch,
  trackForecastSubmitted,
  trackExternalMarketClick,
  trackExternalMarketsView,
  trackForecastShared,
  trackJoinCtaClick,
  trackMintError,
  trackMintSuccess,
  trackMissionContribution,
  trackMoonbaseEngaged,
  trackProposalVote,
  reportAnalyticsConsent,
  trackSignUp,
  trackSponsorCtaClick,
  gaDebugEnabled,
  isMoonbasePath,
  normalizePathname,
  rememberEntryPath,
  transactionIdFromReceipt,
} from './ga4'
import * as metaPixel from './metaPixel'
import { MINT_MARKER_KEY_PREFIX } from './mintMarkers'

const TX = `0x${'ab'.repeat(32)}`
const WALLET = `0x${'cd'.repeat(20)}`
const RECEIPT = { status: 'success', transactionHash: TX }

function installGtag() {
  const calls: unknown[][] = []
  const gtag = (...args: unknown[]) => {
    calls.push(args)
  }
  ;(global as { window?: unknown }).window = { gtag }
  return calls
}

function includes(actual: unknown, expected: Record<string, unknown>) {
  assert.equal(typeof actual, 'object')
  assert.notEqual(actual, null)
  for (const [key, value] of Object.entries(expected)) {
    assert.deepStrictEqual((actual as Record<string, unknown>)[key], value)
  }
}

describe('buildPagePath', () => {
  it('keeps the question mark between pathname and search', () => {
    assert.strictEqual(buildPagePath('/mission/4', 'tab=about'), '/mission/4?tab=about')
    assert.strictEqual(buildPagePath('/mission/4', '?tab=about'), '/mission/4?tab=about')
    assert.strictEqual(
      buildPagePath('/network', 'tab=citizens&page=2'),
      '/network?tab=citizens&page=2'
    )
    assert.strictEqual(
      buildPagePath('/join', '?utm_source=instagram'),
      '/join?utm_source=instagram'
    )
  })

  it('leaves a path with no search unchanged', () => {
    assert.strictEqual(buildPagePath('/join', ''), '/join')
    assert.strictEqual(buildPagePath('/join', '?'), '/join')
    assert.strictEqual(buildPagePath('/join', null), '/join')
    assert.strictEqual(buildPagePath('/join'), '/join')
  })
})

describe('gtag init script', () => {
  const script = buildGtagInitScript(GA_MEASUREMENT_ID)

  it('sends a single config and does not override page_path or send_page_view', () => {
    const configs = script.match(/gtag\('config'/g) || []
    assert.strictEqual(configs.length, 1)
    assert.equal(script.includes('page_path'), false)
    assert.equal(script.includes('send_page_view'), false)
    assert.equal(script.includes(`gtag('config', '${GA_MEASUREMENT_ID}'`), true)
  })

  it('sets traffic_type internal from the internal=1 cookie', () => {
    assert.equal(script.includes("get('internal') === '1'"), true)
    assert.equal(script.includes('internal=1; Path=/'), true)
    assert.equal(script.includes("config.traffic_type = 'internal'"), true)
  })

  it('falls back to the MoonDAO stream id', () => {
    assert.equal(buildGtagInitScript('not-an-id').includes(GA_MEASUREMENT_ID), true)
    assert.equal(buildGtagInitScript('<script>').includes('<script>'), false)
  })

  it('sets both consent defaults and any stored choice before gtag config', () => {
    const grantedDefault = script.indexOf(
      "gtag('consent', 'default', { 'analytics_storage': 'granted'"
    )
    const deniedDefault = script.indexOf(
      "gtag('consent', 'default', { 'analytics_storage': 'denied', 'ad_storage': 'denied'"
    )
    const stored = script.indexOf("localStorage.getItem('cookie_consent')")
    const grantUpdate = script.indexOf("cc === 'true'")
    const denyUpdate = script.indexOf("cc === 'false'")
    const config = script.indexOf("gtag('config'")
    assert.ok(grantedDefault >= 0)
    assert.ok(grantedDefault < deniedDefault)
    assert.ok(deniedDefault < stored)
    assert.ok(stored < grantUpdate)
    assert.ok(grantUpdate < denyUpdate)
    assert.ok(denyUpdate < config)
    assert.deepStrictEqual(JSON.parse(script.match(/'region': (\[[\s\S]*?\])/)?.[1] || 'null'), [
      ...COOKIE_CONSENT_EXEMPT_REGIONS,
    ])
    for (const region of COOKIE_CONSENT_EXEMPT_REGIONS) {
      assert.strictEqual(analyticsDefault(region), 'on')
    }
    // setAnalyticsConsent persists JSON.stringify(true|false), which is these exact strings.
    assert.strictEqual(JSON.stringify(true), 'true')
    assert.strictEqual(JSON.stringify(false), 'false')
  })

  it('applies a stored grant or denial before the config hit', () => {
    const granted = runInitScript('true').map((call) => call[0])
    const denied = runInitScript('false').map((call) => call[0])
    const unset = runInitScript(null)
    const thrown = runInitScript(new Error('storage blocked'))
    assert.deepStrictEqual(granted, ['js', 'consent', 'consent', 'consent', 'config'])
    assert.deepStrictEqual(denied, ['js', 'consent', 'consent', 'consent', 'config'])
    assert.deepStrictEqual(
      unset.map((call) => call[0]),
      ['js', 'consent', 'consent', 'config']
    )
    assert.deepStrictEqual(
      thrown.map((call) => call[0]),
      ['js', 'consent', 'consent', 'config']
    )

    const grantedCalls = runInitScript('true')
    const configAt = grantedCalls.findIndex((call) => call[0] === 'config')
    const updateAt = grantedCalls.findIndex((call) => call[0] === 'consent' && call[1] === 'update')
    assert.ok(updateAt > 0 && updateAt < configAt)
    assert.deepStrictEqual(grantedCalls[1][2], {
      analytics_storage: 'granted',
      region: [...COOKIE_CONSENT_EXEMPT_REGIONS],
    })
    assert.deepStrictEqual(grantedCalls[2][2], {
      analytics_storage: 'denied',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      wait_for_update: 500,
    })
    assert.deepStrictEqual(grantedCalls[updateAt][2], { analytics_storage: 'granted' })
    assert.deepStrictEqual(runInitScript('false')[3][2], { analytics_storage: 'denied' })
    assert.equal(
      unset.some((call) => call[1] === 'update'),
      false
    )
    assert.equal(
      runInitScript('null').some((call) => call[1] === 'update'),
      false
    )
  })
})

function runInitScript(consent: string | null | Error) {
  const script = buildGtagInitScript(GA_MEASUREMENT_ID)
  const sandbox: Record<string, any> = {
    URLSearchParams,
    document: { cookie: '' },
    localStorage: {
      getItem(key: string) {
        if (key !== 'cookie_consent') return null
        if (consent instanceof Error) throw consent
        return consent
      },
    },
    location: { search: '' },
  }
  sandbox.window = sandbox
  vm.createContext(sandbox)
  vm.runInContext(script, sandbox)
  // Values created inside the vm have that realm's prototypes, so copy them
  // into this realm before deepStrictEqual.
  // dataLayer is an array from the vm realm. Copy with this realm's Array.from
  // so deepStrictEqual does not reject it for a foreign prototype.
  return Array.from(sandbox.dataLayer as ArrayLike<ArrayLike<unknown>>, (entry) =>
    Array.from(entry, (value) => copyOutOfVm(value))
  )
}

function copyOutOfVm(value: unknown): unknown {
  if (typeof value === 'string') return `${value}`
  if (typeof value === 'number' || typeof value === 'boolean' || value == null) return value
  if (Array.isArray(value)) return Array.from(value, (item) => copyOutOfVm(item))
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(value as object)) {
      out[`${key}`] = copyOutOfVm((value as Record<string, unknown>)[key])
    }
    return out
  }
  return value
}

describe('ga4 events', () => {
  afterEach(() => {
    resetAnalyticsState()
    delete (global as { window?: unknown }).window
  })

  it('sends sponsor clicks with only the action and location', () => {
    const calls = installGtag()
    trackSponsorCtaClick({ action: 'book_call', cta_location: 'hero' })
    trackSponsorCtaClick({ action: 'email', cta_location: '' })
    assert.deepStrictEqual(calls, [
      ['event', 'sponsor_cta_click', { action: 'book_call', cta_location: 'hero' }],
    ])
  })

  it('does not throw when gtag is missing and flushes once it exists', () => {
    ;(global as { window?: unknown }).window = {}
    assert.doesNotThrow(() => trackJoinCtaClick({ cta_location: 'hero', plan: 'citizen' }))
    const calls = installGtag()
    flushPendingGa4()
    assert.deepStrictEqual(calls, [
      ['event', 'join_cta_click', { cta_location: 'hero', plan: 'citizen' }],
    ])
    flushPendingGa4()
    assert.strictEqual(calls.length, 1)
  })

  it('no-ops on the server', () => {
    assert.doesNotThrow(() =>
      trackBeginCheckout({
        plan: 'citizen',
        payment_method: 'crypto',
        value_eth: 0.036,
        value: 120,
      })
    )
  })

  it('sends begin_checkout with numeric value and value_eth', () => {
    const calls = installGtag()
    trackBeginCheckout({
      plan: 'citizen',
      payment_method: 'crypto',
      value_eth: 0.036,
      value: 120,
    })
    trackBeginCheckout({
      plan: 'citizen',
      payment_method: 'crypto',
      value_eth: Number.NaN,
      value: 120,
    })
    assert.deepStrictEqual(calls, [
      [
        'event',
        'begin_checkout',
        {
          plan: 'citizen',
          payment_method: 'crypto',
          value_eth: 0.036,
          currency: 'USD',
          value: 120,
        },
      ],
    ])
  })

  it('sends one event name per citizen sign-up step', () => {
    const calls = installGtag()
    for (const step of CITIZEN_SIGNUP_STEPS) trackCitizenSignupStep(step)
    trackCitizenSignupStep('not_a_step' as CitizenSignupStep)
    assert.deepStrictEqual(
      calls,
      CITIZEN_SIGNUP_STEPS.map((step) => ['event', `citizen_signup_${step}`, { plan: 'citizen' }])
    )
  })

  it('keeps citizen sign-up event names within the GA4 limit', () => {
    for (const step of CITIZEN_SIGNUP_STEPS) {
      assert.ok(`citizen_signup_${step}`.length <= 40, step)
    }
  })

  it('counts confirmed purchases with a tx hash, without claiming USD revenue', () => {
    const calls = installGtag()
    trackMintSuccess({
      plan: 'citizen',
      receipt: RECEIPT,
      memberWei: BigInt(1),
      payment_method: 'crypto',
    })
    assert.deepStrictEqual(
      calls.map((call) => call[1]),
      ['citizen_mint_success', 'purchase']
    )
    includes(calls[0][2], {
      plan: 'citizen',
      settlement: 'paid',
      membership_action: 'acquisition',
      transaction_id: TX,
      payment_method: 'crypto',
    })
    assert.deepStrictEqual(calls[1][2], {
      transaction_id: TX,
      settlement: 'paid',
      membership_action: 'acquisition',
      payment_method: 'crypto',
      items: [{ item_id: 'citizen', item_name: 'Citizenship' }],
    })
  })

  it('gates GA4 and consented Meta purchases on member payment, never relayer spend or quotes', () => {
    const calls = installGtag()
    const pixelCalls: unknown[][] = []
    const originalId = metaPixel.META_PIXEL_ID
    Object.assign(window, {
      location: { pathname: '/citizen' },
      localStorage: { getItem: (key: string) => (key === 'cookie_consent' ? 'true' : null) },
      fbq: (...args: unknown[]) => pixelCalls.push(args),
    })
    Object.assign(metaPixel, { META_PIXEL_ID: '123456789012345' })
    try {
      const mint = {
        plan: 'citizen',
        payment_method: 'crypto',
        receipt: RECEIPT,
        memberWei: BigInt(1),
        value: 120,
        value_eth: 0.036,
      } as const
      const cases = [
        ['included', { mint_type: 'sponsored' }],
        ['included', { mint_type: 'paid', memberWei: BigInt(0) }],
        ['included', { plan: 'team', memberWei: BigInt(0) }],
        [
          'included',
          { mint_type: 'discount', receipt: { ...RECEIPT, memberSettlement: 'included' } },
        ],
        ['unknown', { mint_type: 'discount' }],
        ['unknown', { memberWei: undefined }],
        ['unknown', { memberWei: BigInt(-1) }],
        ['unknown', { receipt: { ...RECEIPT, status: 'reverted' } }],
        ['unknown', { receipt: { ...RECEIPT, transactionHash: WALLET } }],
      ] as const
      for (const [settlement, overrides] of cases) {
        const before = calls.length
        trackMintSuccess({ ...mint, ...overrides })
        assert.strictEqual(calls.length, before + 1)
        includes(calls[before][2], { settlement, payment_method: undefined, value: undefined })
      }
      trackExtendCitizenshipSuccess({ receipt: RECEIPT, years: 1, memberWei: BigInt(1) })
      assert.ok(!calls.some((call) => call[1] === 'purchase'))
      assert.ok(!JSON.stringify(calls).includes('"value'))
      assert.deepStrictEqual(pixelCalls, [])
      trackMintSuccess({ ...mint, mint_type: 'paid' })
      assert.deepStrictEqual(pixelCalls, [
        ['track', 'Purchase', { content_name: 'Citizenship' }, { eventID: TX }],
      ])
    } finally {
      Object.assign(metaPixel, { META_PIXEL_ID: originalId })
      metaPixel.resetMetaPixelState()
    }
  })

  describe('a citizenship found after its payment looked lost', () => {
    const DAY_MS = 24 * 60 * 60 * 1000
    const OTHER_WALLET = `0x${'12'.repeat(20)}`
    const OTHER_TX = `0x${'ef'.repeat(32)}`
    const payment = {
      kind: 'tx_submitted_unverified' as const,
      mode: 'direct' as const,
      address: WALLET,
      txHash: TX,
      chainId: 42161,
      memberWei: '36',
      paymentMethod: 'card' as const,
    }
    const paidInThisTab = {
      plan: 'citizen',
      receipt: RECEIPT,
      memberWei: BigInt(36),
      payment_method: 'card',
      mint_type: 'paid',
    } as const
    let calls: unknown[][]
    let storage: Storage

    const installStorage = (initial: Record<string, string>) => {
      storage = memoryStorage(initial)
      Object.assign(window, { localStorage: storage })
    }
    const names = () => calls.map((call) => call[1])
    const markers = () =>
      Array.from({ length: storage.length }, (_, index) => storage.key(index) || '').filter((key) =>
        key.startsWith(MINT_MARKER_KEY_PREFIX)
      )
    /** One tab's report. Each status is one answer from the network. */
    const recover = async (changes: object, ...statuses: unknown[]) => {
      const waits: number[] = []
      const before = calls.length
      await reportRecoveredMint(
        { ...payment, submittedAt: Date.now(), ...changes },
        {
          readReceiptStatus: async () => {
            const status = statuses.shift()
            if (status instanceof Error) throw status
            return status
          },
          delay: async (ms) => void waits.push(ms),
        }
      )
      return { sent: names().slice(before), waits }
    }

    beforeEach(() => {
      calls = installGtag()
      installStorage({ cookie_consent: 'true' })
    })

    it('keeps asking the network until the payment is confirmed', async () => {
      const { sent, waits } = await recover({}, null, new Error('offline'), '0x1')
      assert.deepStrictEqual(sent, ['citizen_mint_success', 'purchase'])
      assert.deepStrictEqual(waits, [1000, 3000])
      includes(calls[1][2], { transaction_id: TX, settlement: 'paid', payment_method: 'card' })
      const crossChain = { mode: 'cross_chain', address: OTHER_WALLET, txHash: OTHER_TX }
      assert.deepStrictEqual((await recover(crossChain, 'success')).sent, [
        'citizen_mint_success',
        'purchase',
      ])
    })

    it('counts a purchase only when the network confirmed what the member paid', async () => {
      const notPurchases: [object, unknown][] = [
        [{ memberWei: undefined }, '0x1'],
        [{ mode: 'discount' }, '0x1'],
        [{ mode: 'discount' }, undefined],
        [{ mode: 'free', txHash: undefined, chainId: undefined }, undefined],
      ]
      for (const [changes, status] of notPurchases) {
        installStorage({ cookie_consent: 'true' })
        assert.deepStrictEqual((await recover(changes, status)).sent, ['citizen_mint_success'])
      }
    })

    it('counts nothing for a payment the network rejected or cannot confirm', async () => {
      for (const status of ['0x0', 'reverted']) {
        assert.deepStrictEqual((await recover({}, status)).sent, [])
        assert.deepStrictEqual((await recover({ mode: 'discount' }, status)).sent, [])
      }
      const unread = await recover({ mode: 'cross_chain' })
      assert.deepStrictEqual(unread.sent, [])
      assert.deepStrictEqual(unread.waits, [1000, 3000, 9000])
      assert.deepStrictEqual((await recover({ txHash: undefined })).sent, [])
      assert.deepStrictEqual(markers(), [])
      // Nothing was claimed, so the tab that can read the payment still counts it.
      assert.deepStrictEqual((await recover({}, '0x1')).sent, ['citizen_mint_success', 'purchase'])
    })

    it('does not count a payment sent more than a day ago', async () => {
      let asked = false
      await reportRecoveredMint(
        { ...payment, submittedAt: Date.now() - DAY_MS - 1000 },
        {
          readReceiptStatus: async () => {
            asked = true
            return '0x1'
          },
        }
      )
      assert.deepStrictEqual(names(), [])
      assert.strictEqual(asked, false)
      assert.deepStrictEqual(markers(), [])
      const recent = await recover({ submittedAt: Date.now() - DAY_MS + 60_000 }, '0x1')
      assert.deepStrictEqual(recent.sent, ['citizen_mint_success', 'purchase'])
    })

    it('lets only one tab count a payment', async () => {
      assert.deepStrictEqual((await recover({}, '0x1')).sent, ['citizen_mint_success', 'purchase'])
      const sameWallet = WALLET.toUpperCase().replace('0X', '0x')
      assert.deepStrictEqual((await recover({ address: sameWallet }, '0x1')).sent, [])
      trackMintSuccess({ ...paidInThisTab, claim: mintClaim(WALLET, TX.toUpperCase()) })
      assert.strictEqual(calls.length, 2)
      // Another wallet's payment is a different citizenship.
      const other = await recover({ address: OTHER_WALLET, txHash: OTHER_TX }, '0x1')
      assert.deepStrictEqual(other.sent, ['citizen_mint_success', 'purchase'])
    })

    it('never lets a tab without proof take the purchase from the tab that has it', async () => {
      const pixelCalls: unknown[][] = []
      const originalId = metaPixel.META_PIXEL_ID
      Object.assign(window, {
        location: { pathname: '/citizen' },
        fbq: (...args: unknown[]) => pixelCalls.push(args),
      })
      Object.assign(metaPixel, { META_PIXEL_ID: '123456789012345' })
      try {
        // Only the server knows a discount was paid, so this tab cannot say.
        assert.deepStrictEqual((await recover({ mode: 'discount' }, '0x1')).sent, [
          'citizen_mint_success',
        ])
        const confirmed = {
          ...paidInThisTab,
          receipt: { ...RECEIPT, memberSettlement: 'paid' },
          mint_type: 'discount',
          claim: mintClaim(WALLET, TX),
        } as const
        trackMintSuccess(confirmed)
        trackMintSuccess(confirmed)
        assert.deepStrictEqual(names(), ['citizen_mint_success', 'purchase'])
        assert.deepStrictEqual(pixelCalls, [
          ['track', 'Purchase', { content_name: 'Citizenship' }, { eventID: TX }],
        ])
      } finally {
        Object.assign(metaPixel, { META_PIXEL_ID: originalId })
        metaPixel.resetMetaPixelState()
      }
    })

    it('counts a free citizenship once, whichever tab finds it', async () => {
      const free = { mode: 'free', txHash: undefined, chainId: undefined, memberWei: undefined }
      const claimed = {
        ...paidInThisTab,
        mint_type: 'sponsored',
        claim: mintClaim(WALLET),
      } as const
      trackMintSuccess(claimed)
      assert.deepStrictEqual(names(), ['citizen_mint_success'])
      assert.deepStrictEqual((await recover(free)).sent, [])

      installStorage({ cookie_consent: 'true' })
      assert.deepStrictEqual((await recover(free)).sent, ['citizen_mint_success'])
      assert.deepStrictEqual((await recover(free)).sent, [])
      trackMintSuccess(claimed)
      assert.strictEqual(calls.length, 2)
    })

    it('keeps a marker only while analytics is on, and never the wallet or payment', async () => {
      for (const consent of [undefined, 'false']) {
        installStorage(consent ? { cookie_consent: consent } : {})
        await recover({}, '0x1')
        assert.deepStrictEqual(markers(), [])
      }
      installStorage({ cookie_consent: 'true' })
      await recover({}, '0x1')
      assert.strictEqual(markers().length, 2)
      for (const key of markers()) {
        assert.ok(!key.includes(WALLET.slice(2)) && !key.includes(TX.slice(2)))
        assert.ok(Math.abs(Date.now() - Number(storage.getItem(key))) < 60_000)
      }
      applyAnalyticsConsent(false)
      assert.deepStrictEqual(markers(), [])
    })

    it('forgets a marker after a day and clears old ones away', () => {
      const realNow = Date.now
      const start = realNow()
      try {
        Date.now = () => start
        assert.strictEqual(mintClaim(WALLET, TX)('purchase'), true)
        assert.strictEqual(mintClaim(WALLET, TX)('purchase'), false)
        assert.strictEqual(mintClaim(OTHER_WALLET)('mint'), true)
        Date.now = () => start + DAY_MS + 1
        assert.strictEqual(mintClaim(WALLET, TX)('purchase'), true)
        assert.strictEqual(markers().length, 1)
      } finally {
        Date.now = realNow
      }
    })

    it('never throws into the checkout', async () => {
      const realWarn = console.warn
      console.warn = () => {}
      try {
        const broken = () => {
          throw new Error('broken')
        }
        const submitted = { ...payment, submittedAt: Date.now() }
        await reportRecoveredMint(null, { readReceiptStatus: broken })
        await reportRecoveredMint(submitted, { readReceiptStatus: broken, delay: broken })
        await reportRecoveredMint(submitted, {
          readReceiptStatus: async () => '0x1',
          track: broken,
        })
        assert.deepStrictEqual(names(), [])
      } finally {
        console.warn = realWarn
      }
    })
  })

  it('fires team_mint_success beside purchase', () => {
    const calls = installGtag()
    trackMintSuccess({
      plan: 'team',
      receipt: RECEIPT,
      memberWei: BigInt(1),
      payment_method: 'card',
    })
    assert.strictEqual(calls[0][1], 'team_mint_success')
    includes(calls[1][2], {
      items: [{ item_id: 'team', item_name: 'Team' }],
    })
  })

  it('drops a non-hash transaction id and wallet-looking strings', () => {
    const calls = installGtag()
    assert.strictEqual(transactionIdFromReceipt({ transactionHash: 'team-mint-4' }), undefined)
    assert.strictEqual(transactionIdFromReceipt({ transactionHash: TX }), TX)
    trackMintSuccess({
      plan: 'citizen',
      memberWei: BigInt(1),
      receipt: { ...RECEIPT, transactionHash: WALLET },
      payment_method: 'crypto',
    })
    assert.strictEqual((calls[0][2] as { transaction_id?: string }).transaction_id, undefined)
    assert.strictEqual(calls.length, 1)
  })

  it('merges attribution into mint, purchase, and mint_error only', () => {
    const calls = installGtag()
    setAttributionGetter(() => ({
      utm_source: 'instagram',
      gclid: 'abc',
      value: 1,
      email: 'person@example.com',
      address: WALLET,
      referredBy: WALLET,
      first_referrer: 'https://example.com/private',
      referrer: 'https://example.com/private',
      landing_page: `/citizen/${WALLET}`,
      name: 'Ada',
    }))
    assert.deepStrictEqual(getAttribution(), {
      utm_source: 'instagram',
      gclid: 'abc',
    })
    trackMintSuccess({
      plan: 'citizen',
      memberWei: BigInt(1),
      receipt: RECEIPT,
      payment_method: 'crypto',
    })
    trackMintError({ plan: 'citizen', error_type: 'rejected', step: 'mint' })
    trackJoinCtaClick({ cta_location: 'nav', plan: 'citizen' })
    const success = calls[0][2] as Record<string, unknown>
    const purchase = calls[1][2] as Record<string, unknown>
    const failure = calls[2][2] as Record<string, unknown>
    const click = calls[3][2] as Record<string, unknown>
    assert.strictEqual(success.utm_source, 'instagram')
    assert.strictEqual(success.value, undefined)
    assert.strictEqual(success.email, undefined)
    assert.strictEqual(success.address, undefined)
    assert.strictEqual(purchase.gclid, 'abc')
    assert.strictEqual(purchase.value, undefined)
    assert.ok(!JSON.stringify(calls).includes(WALLET))
    assert.ok(!JSON.stringify(calls).includes('example.com'))
    includes(failure, {
      utm_source: 'instagram',
      plan: 'citizen',
      error_type: 'rejected',
      step: 'mint',
    })
    assert.deepStrictEqual(click, {
      cta_location: 'nav',
      plan: 'citizen',
      utm_source: 'instagram',
    })
    assert.strictEqual((click as { email?: string }).email, undefined)
  })

  it('survives an attribution getter that throws', () => {
    const calls = installGtag()
    setAttributionGetter(() => {
      throw new Error('utm lookup failed')
    })
    assert.deepStrictEqual(getAttribution(), {})
    trackMintError({ mission_id: '4', error_type: 'network', step: 'contribute' })
    assert.deepStrictEqual(calls[0][2], {
      mission_id: '4',
      error_type: 'network',
      step: 'contribute',
    })
  })

  it('sets is_citizen as the strings true and false', () => {
    const calls = installGtag()
    setIsCitizen(true)
    setIsCitizen(false)
    assert.deepStrictEqual(calls, [
      ['set', 'user_properties', { is_citizen: 'true' }],
      ['set', 'user_properties', { is_citizen: 'false' }],
    ])
  })

  it('classifies mint failures and sends the other events', () => {
    const calls = installGtag()
    assert.strictEqual(classifyMintError({ code: 4001, message: 'User rejected' }), 'rejected')
    assert.strictEqual(
      classifyMintError({ message: 'insufficient funds for gas' }),
      'insufficient_funds'
    )
    assert.strictEqual(classifyMintError({ message: 'card declined' }), 'card_declined')
    assert.strictEqual(classifyMintError({ message: 'network timeout' }), 'network')
    trackMissionContribution({
      mission_id: '4',
      value_eth: 0.01,
      value: 30,
      transaction_id: TX,
      payment_method: 'crypto',
    })
    trackSignUp({ cta_location: 'footer' })
    trackProposalVote(42)
    assert.deepStrictEqual(
      calls.map((call) => call[1]),
      ['mission_contribution', 'sign_up', 'proposal_vote']
    )
    assert.deepStrictEqual(calls[1][2], { method: 'kit', cta_location: 'footer' })
    assert.deepStrictEqual(calls[2][2], { proposal_id: '42' })
  })

  it('adds vote stage and surface when a caller provides them', () => {
    const calls = installGtag()
    trackProposalVote(274, { vote_stage: 'senate', surface: 'projects_list' })
    trackProposalVote('', { vote_stage: 'member', surface: 'modal' })
    assert.deepStrictEqual(calls, [
      [
        'event',
        'proposal_vote',
        { proposal_id: '274', vote_stage: 'senate', surface: 'projects_list' },
      ],
    ])
  })
})

describe('citizen checkout steps', () => {
  afterEach(() => {
    resetAnalyticsState()
    delete (global as { window?: unknown }).window
  })

  it('sends design and terms with the other step names, and keeps every name within 40 characters', () => {
    const calls = installGtag()
    for (const step of CITIZEN_SIGNUP_STEPS) trackCitizenSignupStep(step)
    assert.deepStrictEqual(
      calls.map((call) => call[1]),
      CITIZEN_SIGNUP_STEPS.map((step) => `citizen_signup_${step}`)
    )
    const extras = [
      'citizen_signup_photo_uploaded',
      'citizen_signup_photo_ai_started',
      'citizen_signup_photo_ai_result',
      'citizen_signup_profile_submitted',
      'citizen_signup_profile_error',
      'citizen_signup_onramp_opened',
      'citizen_signup_onramp_returned',
      'citizen_signup_in_app_browser',
      'citizen_signup_in_app_action',
      'citizenship_landing_view',
    ]
    for (const name of [...calls.map((call) => String(call[1])), ...extras]) {
      assert.ok(name.length <= 40, name)
    }
  })

  it('adds mint_type and payment_method on the mint click, the success, and the purchase', () => {
    const calls = installGtag()
    trackCitizenSignupStep('mint_clicked', { mint_type: 'discount', payment_method: 'card' })
    trackCitizenSignupStep('mint_submitted', { mint_type: 'sponsored', payment_method: 'crypto' })
    trackMintSuccess({
      plan: 'citizen',
      receipt: { ...RECEIPT, memberSettlement: 'paid' },
      payment_method: 'card',
      mint_type: 'discount',
    })
    trackMintError({
      plan: 'citizen',
      error_type: 'rejected',
      step: 'mint',
      mint_type: 'paid',
      payment_method: 'crypto',
    })
    includes(calls[0][2], { plan: 'citizen', mint_type: 'discount', payment_method: 'card' })
    includes(calls[1][2], { mint_type: 'sponsored', payment_method: 'crypto' })
    includes(calls[2][2], { mint_type: 'discount', payment_method: 'card' })
    includes(calls[3][2], { mint_type: 'discount', payment_method: 'card' })
    includes(calls[4][2], { mint_type: 'paid', payment_method: 'crypto', error_type: 'rejected' })
  })

  it('records photo, profile, and onramp events, and does not dedupe the onramp return', () => {
    const calls = installGtag()
    trackCitizenPhotoUploaded({ photo_ready: 'crop', had_existing_profile: false })
    trackCitizenProfileSubmitted({ signed_in: true })
    trackCitizenProfileError({ error_type: 'timeout' })
    trackCitizenOnrampOpened({
      onramp_provider: 'moonpay',
      shortfall_eth: 0.02,
      chain: 'arbitrum',
      value_usd: 80,
    })
    for (const step of CITIZEN_SIGNUP_STEPS) trackCitizenSignupStep(step)
    trackCitizenOnrampReturned({ success: true, onramp_provider: 'coinbase' })
    trackCitizenOnrampReturned({ success: false, onramp_provider: 'moonpay' })
    const names = calls.map((call) => call[1])
    assert.deepStrictEqual(names.slice(0, 3), [
      'citizen_signup_photo_uploaded',
      'citizen_signup_profile_submitted',
      'citizen_signup_profile_error',
    ])
    includes(calls[0][2], { photo_ready: 'crop', had_existing_profile: false, plan: 'citizen' })
    includes(calls[1][2], { signed_in: true })
    includes(calls[3][2], { onramp_provider: 'moonpay', shortfall_eth: 0.02, chain: 'arbitrum' })
    const returns = calls.filter((call) => call[1] === 'citizen_signup_onramp_returned')
    assert.strictEqual(returns.length, 2)
    includes(returns[0][2], { success: true, onramp_provider: 'coinbase' })
    includes(returns[1][2], { success: false, onramp_provider: 'moonpay' })
    assert.strictEqual(classifyProfileError(new Error('Could not verify your session')), 'auth')
    assert.strictEqual(classifyProfileError(new Error('Image generation timed out')), 'timeout')
    assert.strictEqual(
      classifyProfileError(new Error('Failed to load Typeform response (last status: 0)')),
      'network'
    )
  })

  it('records the in-app browser notice and ignores unknown values', () => {
    const calls = installGtag()
    trackCitizenInAppBrowser({ app: 'instagram', os: 'ios' })
    trackCitizenInAppAction({ action: 'copy_link', app: 'instagram', os: 'ios' })
    trackCitizenInAppAction({ action: 'copy_link', app: 'instagram', os: 'ios' })
    trackCitizenInAppBrowser({ app: 'someone@example.com', os: 'ios' })
    trackCitizenInAppAction({ action: 'dance', app: 'instagram', os: 'ios' })
    assert.deepStrictEqual(
      calls.map((call) => call[1]),
      [
        'citizen_signup_in_app_browser',
        'citizen_signup_in_app_action',
        'citizen_signup_in_app_action',
      ]
    )
    includes(calls[0][2], { plan: 'citizen', app: 'instagram', os: 'ios' })
    includes(calls[1][2], { action: 'copy_link', app: 'instagram', os: 'ios' })
  })

  it('fires citizenship_landing_view once per angle with the stored entry path', () => {
    const calls = installGtag()
    const win = (global as unknown as { window: Record<string, unknown> }).window
    win.sessionStorage = memoryStorage({ md_entry_path: '/citizenship/decide' })
    win.location = { hostname: 'moondao.com', search: '', pathname: '/citizenship/decide' }
    trackCitizenshipLandingView('decide')
    trackCitizenshipLandingView('decide')
    trackJoinCtaClick({ cta_location: 'paid_landing_hero', plan: 'citizen', angle: 'decide' })
    assert.deepStrictEqual(calls[0][2], { angle: 'decide', entry_path: '/citizenship/decide' })
    assert.strictEqual(calls.filter((call) => call[1] === 'citizenship_landing_view').length, 1)
    includes(calls[1][2], { cta_location: 'paid_landing_hero', angle: 'decide', plan: 'citizen' })
  })

  it('remembers the onramp provider without a wallet or email', () => {
    const store = memoryStorage()
    ;(global as { window?: unknown }).window = { localStorage: store }
    rememberCitizenOnrampProvider('coinbase')
    assert.strictEqual(readCitizenOnrampProvider(), 'coinbase')
    const raw = store.getItem('moondao.citizenOnrampProvider') || ''
    assert.equal(raw.includes('@'), false)
    assert.equal(raw.includes('0x'), false)
  })
})

describe('join CTA hrefs', () => {
  it('treats /join links, including absolute moondao.com urls, as citizen', () => {
    assert.strictEqual(planForJoinHref('/join'), 'citizen')
    assert.strictEqual(planForJoinHref('/join?utm_source=instagram&utm_medium=bio'), 'citizen')
    assert.strictEqual(
      planForJoinHref(
        'https://moondao.com/join?utm_source=instagram&utm_medium=bio&utm_campaign=ig-bio-join'
      ),
      'citizen'
    )
    assert.strictEqual(planForJoinHref('https://www.moondao.com/join/'), 'citizen')
    assert.strictEqual(planForJoinHref('/citizen'), 'citizen')
    assert.strictEqual(planForJoinHref('/team'), 'team')
  })

  it('ignores profiles, other hosts, and unrelated paths', () => {
    assert.strictEqual(planForJoinHref('/citizen/ada'), null)
    assert.strictEqual(planForJoinHref('/join-us'), null)
    assert.strictEqual(planForJoinHref('https://example.com/join'), null)
    assert.strictEqual(planForJoinHref('mailto:hello@moondao.com'), null)
  })

  it('picks cta_location from the marker, then the page, then the landmark', () => {
    assert.deepStrictEqual(
      joinCtaParams('/join', { explicit: 'hero', pathname: '/mission/4', inNav: true }),
      { plan: 'citizen', cta_location: 'hero' }
    )
    assert.strictEqual(ctaLocationFromContext({ pathname: '/linktree', inNav: true }), 'linktree')
    assert.strictEqual(ctaLocationFromContext({ pathname: '/mission/4' }), 'mission4')
    assert.strictEqual(ctaLocationFromContext({ pathname: '/frank' }), 'mission4')
    assert.strictEqual(
      ctaLocationFromContext({ pathname: '/', inFooter: true, inNav: true }),
      'footer'
    )
    assert.strictEqual(ctaLocationFromContext({ pathname: '/', inNav: true }), 'nav')
    assert.strictEqual(ctaLocationFromContext({ pathname: '/', inHero: true }), 'hero')
    assert.strictEqual(ctaLocationFromContext({ pathname: '/network' }), 'page')
    assert.strictEqual(normalizeWalletType('privy'), 'embedded')
    assert.strictEqual(normalizeWalletType('coinbase_wallet'), 'coinbase')
    assert.strictEqual(normalizeWalletType('walletconnect'), 'walletconnect')
    assert.strictEqual(normalizeWalletType('MetaMask'), 'metamask')
  })
})

describe('extend citizenship events', () => {
  beforeEach(() => {
    resetAnalyticsState()
  })

  it('records open, submit, success, and error without a wallet or email', () => {
    const calls = installGtag()
    setAttributionGetter(() => ({ utm_source: 'kit', email: 'person@example.com' }))
    trackExtendCitizenshipOpen({ surface: 'extend_modal' })
    trackExtendCitizenshipSubmit({ years: 1, value_eth: 0.036, value: 80 })
    trackExtendCitizenshipSuccess({
      years: 1,
      receipt: RECEIPT,
      memberWei: BigInt(1),
    })
    trackExtendCitizenshipError({ error_type: 'rejected', step: 'extend' })
    assert.deepStrictEqual(
      calls.map((call) => call[1]),
      [
        'extend_citizenship_open',
        'extend_citizenship_submit',
        'extend_citizenship_success',
        'extend_citizenship_error',
      ]
    )
    includes(calls[0][2], { plan: 'citizen', surface: 'extend_modal', utm_source: 'kit' })
    includes(calls[2][2], {
      transaction_id: TX,
      years: 1,
      membership_action: 'renewal',
      settlement: 'paid',
      value: undefined,
    })
    includes(calls[3][2], { error_type: 'rejected', step: 'extend' })
    const encoded = JSON.stringify(calls)
    assert.equal(encoded.includes('person@example.com'), false)
    assert.equal(encoded.includes(WALLET), false)
  })

  it('drops a success event when years are missing and ignores a non-hash transaction id', () => {
    const calls = installGtag()
    trackExtendCitizenshipSubmit({ years: 0 })
    trackExtendCitizenshipSuccess({ years: 1, receipt: { transactionHash: WALLET } })
    assert.strictEqual(calls.length, 1)
    includes(calls[0][2], { transaction_id: undefined, settlement: 'unknown' })
  })
})

describe('pii query stripping', () => {
  it('removes email, name, and phone params and keeps the campaign', () => {
    assert.strictEqual(isPiiQueryKey('email'), true)
    assert.strictEqual(isPiiQueryKey('E-Mail'), true)
    assert.strictEqual(isPiiQueryKey('phone_number'), true)
    assert.strictEqual(isPiiQueryKey('utm_source'), false)
    assert.strictEqual(isPiiQueryKey('utm_campaign'), false)
    assert.strictEqual(isPiiQueryKey('fbclid'), false)
    assert.strictEqual(
      stripPiiFromUrl('/marketplace/39?email=person@example.com', 'https://moondao.com'),
      '/marketplace/39'
    )
    assert.strictEqual(
      stripPiiFromUrl(
        '/marketplace/39?email=&utm_source=ig&name=Ada&phone=555',
        'https://moondao.com'
      ),
      '/marketplace/39?utm_source=ig'
    )
    assert.strictEqual(stripPiiSearch('?tab=about&e-mail=a@b.com'), '?tab=about')
    assert.strictEqual(
      cleanHistoryTarget('/join?utm_campaign=spring&first_name=Pat', 'https://moondao.com'),
      '/join?utm_campaign=spring'
    )
  })

  it('strips email before the single config call', () => {
    const calls = runInitScript(null)
    assert.strictEqual(calls.filter((call) => call[0] === 'config').length, 1)
    assert.equal(
      calls.some((call) => call[0] === 'event' && call[1] === 'page_view'),
      false
    )

    const script = buildGtagInitScript(GA_MEASUREMENT_ID)
    assert.equal(script.includes('replaceState'), false)
    const seen: string[] = []
    const sandbox: Record<string, any> = {
      URLSearchParams,
      document: { cookie: '' },
      localStorage: { getItem: () => null },
      location: {
        pathname: '/marketplace/39',
        search: '?email=person@example.com&utm_source=ig',
        hash: '',
      },
      history: {
        state: null,
        replaceState(_state: unknown, _title: string, url: string) {
          seen.push(url)
          const parsed = new URL(url, 'https://moondao.com')
          sandbox.location.pathname = parsed.pathname
          sandbox.location.search = parsed.search
          sandbox.location.hash = parsed.hash
        },
      },
    }
    sandbox.window = sandbox
    vm.createContext(sandbox)
    vm.runInContext(buildPiiStripScript(), sandbox)
    vm.runInContext(script, sandbox)
    assert.deepStrictEqual(seen, ['/marketplace/39?utm_source=ig'])
    assert.strictEqual(sandbox.location.search, '?utm_source=ig')
    const queued = Array.from(sandbox.dataLayer as ArrayLike<ArrayLike<unknown>>, (entry) =>
      Array.from(entry, (value) => (typeof value === 'string' ? `${value}` : value))
    )
    assert.strictEqual(queued.filter((call) => call[0] === 'config').length, 1)
    assert.equal(JSON.stringify(queued).includes('person@example.com'), false)
    assert.equal(script.includes('page_path'), false)
    assert.equal(script.includes('send_page_view'), false)
  })
})

describe('citizen referral handoff', () => {
  const previous = (global as { window?: unknown }).window
  const member = `0x${'ef'.repeat(20)}`
  const origin = 'https://moondao.com'
  const host = global as { window?: unknown }

  afterEach(() => {
    if (previous === undefined) delete host.window
    else host.window = previous
  })

  function land(pathname: string, ref: string) {
    const location = { origin, pathname, search: `?utm_source=ig&referredBy=${ref}` }
    host.window = {
      location,
      history: {
        replaceState(_state: unknown, _title: string, url: string) {
          location.search = new URL(url, origin).search
        },
      },
    }
    vm.runInNewContext(buildPiiStripScript(), { window, URLSearchParams })
    assert.strictEqual(location.search, '?utm_source=ig')
    return location
  }

  it('removes the wallet before analytics and keeps it once through the checkout route', () => {
    for (const path of ['/citizenship', '/citizenship/people', '/citizen/']) {
      const location = land(path, WALLET)
      location.pathname = '/citizen'
      updateCitizenReferral('/citizen?utm_source=ig')
      assert.strictEqual(takeCitizenReferral(member), WALLET)
      assert.strictEqual(takeCitizenReferral(member), undefined)
    }
  })

  it('peeks the referrer for the checkout mint without consuming it', () => {
    const location = land('/citizen', WALLET)
    location.pathname = '/citizen'
    updateCitizenReferral('/citizen?utm_source=ig')
    assert.strictEqual(peekCitizenReferral(member), WALLET)
    assert.strictEqual(peekCitizenReferral(member), WALLET)
    // Self-referrals peek as nothing, and the XP record still consumes once.
    assert.strictEqual(peekCitizenReferral(WALLET), undefined)
    assert.strictEqual(takeCitizenReferral(member), WALLET)
    assert.strictEqual(peekCitizenReferral(member), undefined)
  })

  it('handles client navigation and clears the referral outside the funnel', () => {
    const location = land('/join', WALLET)
    assert.strictEqual(window.__mdCitizenReferral, undefined)
    const route = `/citizenship/decide?referredBy=${WALLET}`
    assert.strictEqual(cleanHistoryTarget(route, origin), '/citizenship/decide')
    updateCitizenReferral(route)
    assert.strictEqual(window.__mdCitizenReferral, WALLET)
    for (const other of ['/join', '/team', '/citizen/profile', 'https://example.com/citizen']) {
      updateCitizenReferral(route)
      updateCitizenReferral(other)
      location.pathname = '/citizen'
      assert.strictEqual(takeCitizenReferral(member), undefined)
    }
  })

  it('rejects duplicate, malformed, zero, and self referrals', () => {
    for (const ref of [
      `${WALLET}&referredBy=${WALLET}`,
      `${WALLET}extra`,
      'someone@example.com',
      `0x${'0'.repeat(40)}`,
      member.toUpperCase().replace('0X', '0x'),
    ]) {
      land('/citizen', ref)
      assert.strictEqual(takeCitizenReferral(member), undefined)
      updateCitizenReferral(`/citizen?referredBy=${ref}`)
      assert.strictEqual(takeCitizenReferral(member), undefined)
    }
  })
})

describe('history guards', () => {
  const previous = (global as { window?: unknown }).window

  afterEach(() => {
    if (previous === undefined) delete (global as { window?: unknown }).window
    else (global as { window?: unknown }).window = previous
  })

  it('strips pii, skips shallow updates, and forwards a real navigation', () => {
    const calls: string[] = []
    const nativePush = (_state: unknown, _title: string, url?: string | URL | null) => {
      calls.push(`native:${url}`)
    }
    const wrappedPush = (_state: unknown, _title: string, url?: string | URL | null) => {
      calls.push(`wrapped:${url}`)
    }
    const windowMock = {
      location: { origin: 'https://moondao.com' },
      history: {
        pushState: wrappedPush,
        replaceState: wrappedPush,
      },
      __mdNativeHistory: {
        pushState: nativePush,
        replaceState: nativePush,
      },
    }
    ;(global as { window?: unknown }).window = windowMock
    installGa4HistoryGuards()
    windowMock.history.pushState(
      { options: { shallow: true } },
      '',
      '/network?email=person@example.com&tab=list'
    )
    windowMock.history.pushState({}, '', '/faq?email=person@example.com&utm_source=ig')
    assert.deepStrictEqual(calls, ['native:/network?tab=list', 'wrapped:/faq?utm_source=ig'])
  })
})

function memoryStorage(initial?: Record<string, string>): Storage {
  const data = new Map<string, string>(Object.entries(initial || {}))
  return {
    getItem: (key) => (data.has(key) ? (data.get(key) as string) : null),
    setItem: (key, value) => {
      data.set(key, String(value))
    },
    removeItem: (key) => {
      data.delete(key)
    },
    clear: () => {
      data.clear()
    },
    key: (index) => Array.from(data.keys())[index] ?? null,
    get length() {
      return data.size
    },
  }
}

describe('moonbase and forecast events', () => {
  afterEach(() => {
    resetAnalyticsState()
    delete (global as { window?: unknown }).window
  })

  it('normalizes a pathname and treats only /moonbase as the globe', () => {
    assert.strictEqual(normalizePathname('/moonbase/?race=1'), '/moonbase')
    assert.strictEqual(normalizePathname('https://moondao.com/moonbase/tour#top'), '/moonbase/tour')
    assert.strictEqual(normalizePathname('/moonbase?email=a@b.com'), '/moonbase')
    assert.strictEqual(normalizePathname('mailto:hello@moondao.com'), null)
    assert.strictEqual(isMoonbasePath('/moonbase'), true)
    assert.strictEqual(isMoonbasePath('/moonbase/nasa-artemis-base-camp'), true)
    assert.strictEqual(isMoonbasePath('/moonbases'), false)
    assert.strictEqual(isMoonbasePath('/deprize'), false)
  })

  it('keeps the first pathname of the tab', () => {
    const storage = memoryStorage()
    assert.strictEqual(rememberEntryPath('/moonbase?race=1', storage), '/moonbase')
    assert.strictEqual(rememberEntryPath('/deprize/2', storage), '/moonbase')
  })

  it('fires moonbase_engaged once per tab on a direct /moonbase load', () => {
    const calls = installGtag()
    const storage = memoryStorage()
    const win = (global as unknown as { window: Record<string, unknown> }).window
    win.sessionStorage = storage
    win.localStorage = memoryStorage({ cookie_consent: 'true' })
    win.location = {
      hostname: 'moondao.com',
      href: 'https://moondao.com/moonbase?race=1&email=a@b.com',
      origin: 'https://moondao.com',
      search: '?race=1&email=a@b.com',
      pathname: '/moonbase',
    }
    trackMoonbaseEngaged()
    trackMoonbaseEngaged()
    resetAnalyticsState()
    trackMoonbaseEngaged()
    assert.deepStrictEqual(calls, [
      ['event', 'moonbase_engaged', { page_location: 'https://moondao.com/moonbase' }],
    ])
    assert.strictEqual(storage.getItem('md_moonbase_engaged'), '1')
  })

  it('stamps /moonbase after client navigation, not the page where the hit flushes', () => {
    const calls = installGtag()
    const win = (global as unknown as { window: Record<string, unknown> }).window
    win.sessionStorage = memoryStorage()
    win.location = {
      hostname: 'moondao.com',
      href: 'https://moondao.com/',
      origin: 'https://moondao.com',
      search: '',
      pathname: '/',
    }
    win.location = {
      hostname: 'moondao.com',
      href: 'https://moondao.com/moonbase?year=2030',
      origin: 'https://moondao.com',
      search: '?year=2030',
      pathname: '/moonbase',
    }
    trackMoonbaseEngaged()
    assert.equal(calls.length, 0)
    win.location = {
      hostname: 'moondao.com',
      href: 'https://moondao.com/deprize/2',
      origin: 'https://moondao.com',
      search: '',
      pathname: '/deprize/2',
    }
    reportAnalyticsConsent('granted')
    assert.deepStrictEqual(calls, [
      ['event', 'moonbase_engaged', { page_location: 'https://moondao.com/moonbase' }],
    ])
    reportAnalyticsConsent('granted')
    trackMoonbaseEngaged()
    assert.equal(calls.length, 1)
  })

  it('forwards an explicit denial once and does not upgrade it if consent is granted later', () => {
    const calls = installGtag()
    const stored = memoryStorage()
    const win = (global as unknown as { window: Record<string, unknown> }).window
    win.sessionStorage = memoryStorage()
    win.localStorage = stored
    win.location = {
      hostname: 'moondao.com',
      href: 'https://moondao.com/moonbase',
      origin: 'https://moondao.com',
      search: '',
      pathname: '/moonbase',
    }
    trackMoonbaseEngaged()
    assert.equal(calls.length, 0)
    stored.setItem('cookie_consent', 'false')
    reportAnalyticsConsent('denied')
    assert.equal(calls.length, 1)
    stored.setItem('cookie_consent', 'true')
    reportAnalyticsConsent('granted')
    assert.equal(calls.length, 1)
  })

  it('holds an early interaction until the country is known, then sends once', () => {
    const calls = installGtag()
    let queued: (() => void) | null = null
    const win = (global as unknown as { window: Record<string, unknown> }).window
    win.sessionStorage = memoryStorage()
    win.localStorage = memoryStorage()
    win.setTimeout = (fn: () => void) => {
      queued = fn
      return 1
    }
    win.clearTimeout = () => {
      queued = null
    }
    win.location = {
      hostname: 'moondao.com',
      href: 'https://moondao.com/moonbase',
      origin: 'https://moondao.com',
      search: '',
      pathname: '/moonbase',
    }
    trackMoonbaseEngaged()
    assert.equal(calls.length, 0)
    assert.equal(typeof queued, 'function')
    win.location = {
      hostname: 'moondao.com',
      href: 'https://moondao.com/deprize/2',
      origin: 'https://moondao.com',
      search: '',
      pathname: '/deprize/2',
    }
    reportAnalyticsConsent('granted')
    assert.deepStrictEqual(calls, [
      ['event', 'moonbase_engaged', { page_location: 'https://moondao.com/moonbase' }],
    ])
  })

  it('sends the held event if the country lookup never answers', () => {
    const calls = installGtag()
    let queued: (() => void) | null = null
    const win = (global as unknown as { window: Record<string, unknown> }).window
    win.sessionStorage = memoryStorage()
    win.setTimeout = (fn: () => void, ms: number) => {
      assert.ok(ms >= 1000)
      queued = fn
      return 1
    }
    win.clearTimeout = () => {
      queued = null
    }
    win.location = {
      hostname: 'moondao.com',
      href: 'https://moondao.com/moonbase/tour',
      origin: 'https://moondao.com',
      search: '',
      pathname: '/moonbase/tour',
    }
    trackMoonbaseEngaged()
    assert.equal(calls.length, 0)
    assert.equal(typeof queued, 'function')
    queued!()
    assert.deepStrictEqual(calls, [
      ['event', 'moonbase_engaged', { page_location: 'https://moondao.com/moonbase/tour' }],
    ])
    queued!()
    assert.equal(calls.length, 1)
  })

  it('keeps moonbase_engaged when events queue past the pending cap before gtag exists', () => {
    const storage = memoryStorage()
    ;(global as { window?: unknown }).window = {
      sessionStorage: storage,
      location: {
        hostname: 'moondao.com',
        href: 'https://moondao.com/moonbase',
        origin: 'https://moondao.com',
        search: '',
        pathname: '/moonbase',
      },
    }
    reportAnalyticsConsent('passthrough')
    trackMoonbaseEngaged()
    for (let i = 0; i < 40; i++) trackJoinCtaClick({ cta_location: 'hero', plan: 'citizen' })
    const calls = installGtag()
    flushPendingGa4()
    const engaged = calls.filter((call) => call[1] === 'moonbase_engaged')
    assert.equal(engaged.length, 1)
    assert.deepStrictEqual(engaged[0][2], { page_location: 'https://moondao.com/moonbase' })
    assert.ok(calls.length <= 30)
  })

  it('adds debug_mode on a preview and keeps it off production', () => {
    assert.strictEqual(gaDebugEnabled({ hostname: 'moondao.com', search: '' }), false)
    assert.strictEqual(gaDebugEnabled({ hostname: 'moondao.com', search: '?ga_debug=1' }), true)
    assert.strictEqual(
      gaDebugEnabled({ hostname: 'moon-git-preview.vercel.app', search: '' }),
      true
    )
    const calls = installGtag()
    const win = (global as unknown as { window: Record<string, unknown> }).window
    win.localStorage = memoryStorage({ cookie_consent: 'true' })
    win.location = {
      hostname: 'moon-git-preview.vercel.app',
      href: 'https://moon-git-preview.vercel.app/moonbase',
      origin: 'https://moon-git-preview.vercel.app',
      search: '',
      pathname: '/moonbase',
    }
    trackMoonbaseEngaged()
    assert.deepStrictEqual(calls[0][2], {
      debug_mode: true,
      page_location: 'https://moon-git-preview.vercel.app/moonbase',
    })
  })

  it('sends forecast_submitted with the stored entry path, not the current page', () => {
    const calls = installGtag()
    const storage = memoryStorage({ md_entry_path: '/moonbase' })
    const win = (global as unknown as { window: Record<string, unknown> }).window
    win.sessionStorage = storage
    win.location = { hostname: 'moondao.com', search: '', pathname: '/deprize/2' }
    trackForecastSubmitted()
    trackForecastSubmitted()
    assert.deepStrictEqual(calls, [
      ['event', 'forecast_submitted', { entry_path: '/moonbase' }],
      ['event', 'forecast_submitted', { entry_path: '/moonbase' }],
    ])
  })

  it('uses the current pathname when the tab has no stored entry', () => {
    const calls = installGtag()
    const storage = memoryStorage()
    const win = (global as unknown as { window: Record<string, unknown> }).window
    win.sessionStorage = storage
    win.location = { hostname: 'moondao.com', search: '?utm_source=ig', pathname: '/deprize/2' }
    trackForecastSubmitted()
    assert.deepStrictEqual(calls[0][2], { entry_path: '/deprize/2' })
    assert.strictEqual(storage.getItem('md_entry_path'), '/deprize/2')
  })

  it('records a submission only after the prediction write confirms', () => {
    const src = fs.readFileSync(path.join(__dirname, '../deprize/writeForecastVote.ts'), 'utf8')
    const writeStart = src.indexOf('export async function writeForecastVote')
    const clearStart = src.indexOf('export async function clearForecastVote')
    assert.ok(writeStart >= 0 && clearStart > writeStart)
    const writeBody = src.slice(writeStart, clearStart)
    const confirmAt = writeBody.indexOf('sendAndConfirmTransaction')
    const trackAt = writeBody.indexOf('trackForecastSubmitted(')
    assert.ok(confirmAt >= 0 && trackAt > confirmAt)
    assert.equal(src.slice(clearStart).includes('trackForecastSubmitted'), false)
    assert.strictEqual(src.split('trackForecastSubmitted(').length - 1, 1)
    const app = fs.readFileSync(path.join(__dirname, '../../pages/_app.tsx'), 'utf8')
    assert.equal(app.includes('<MoonbaseEngagement />'), true)
  })

  it('sends forecast_shared with method and the stored entry path', () => {
    const calls = installGtag()
    const storage = memoryStorage({ md_entry_path: '/moonbase' })
    const win = (global as unknown as { window: Record<string, unknown> }).window
    const wallet = `0x${'ab'.repeat(20)}`
    win.sessionStorage = storage
    win.location = {
      hostname: 'moondao.com',
      search: `?address=${wallet}&outcome=2&email=a@b.com`,
      pathname: '/deprize/arb/1',
    }
    trackForecastShared('x')
    trackForecastShared('copy')
    assert.deepStrictEqual(calls, [
      ['event', 'forecast_shared', { method: 'x', entry_path: '/moonbase' }],
      ['event', 'forecast_shared', { method: 'copy', entry_path: '/moonbase' }],
    ])
    const encoded = JSON.stringify(calls)
    assert.equal(encoded.includes(wallet), false)
    assert.equal(encoded.includes('a@b.com'), false)
    assert.equal(encoded.includes('outcome'), false)
  })

  it('uses the current pathname for forecast_shared when the tab has no stored entry', () => {
    const calls = installGtag()
    const win = (global as unknown as { window: Record<string, unknown> }).window
    win.sessionStorage = memoryStorage()
    win.location = { hostname: 'moondao.com', search: '?utm_source=ig', pathname: '/touchdown' }
    trackForecastShared('copy')
    assert.deepStrictEqual(calls[0][2], { method: 'copy', entry_path: '/touchdown' })
  })

  it('sends external_markets_view with per-source counts and the entry path', () => {
    const calls = installGtag()
    const win = (global as unknown as { window: Record<string, unknown> }).window
    win.sessionStorage = memoryStorage({ md_entry_path: '/moonbase' })
    win.location = { hostname: 'moondao.com', search: '', pathname: '/deprize' }
    trackExternalMarketsView({ polymarket: 4, kalshi: 5 })
    assert.deepStrictEqual(calls, [
      [
        'event',
        'external_markets_view',
        { polymarket_count: 4, kalshi_count: 5, manifold_count: 0, entry_path: '/moonbase' },
      ],
    ])
  })

  it('sends external_market_click with market_source (never a bare source param)', () => {
    const calls = installGtag()
    const win = (global as unknown as { window: Record<string, unknown> }).window
    win.sessionStorage = memoryStorage()
    win.location = { hostname: 'moondao.com', search: '', pathname: '/deprize' }
    trackExternalMarketClick({ market_source: 'kalshi', market_id: 'kxmoonman-31', position: 2 })
    trackExternalMarketClick({ market_source: 'polymarket', market_id: '', position: 1 })
    assert.deepStrictEqual(calls, [
      [
        'event',
        'external_market_click',
        { market_source: 'kalshi', market_id: 'kxmoonman-31', position: 2, entry_path: '/deprize' },
      ],
    ])
    const params = calls[0][2] as Record<string, unknown>
    assert.equal(Object.prototype.hasOwnProperty.call(params, 'source'), false)
  })

  it('still hands forecast_shared to gtag when consent is denied or traffic is internal', () => {
    const calls = installGtag()
    const win = (global as unknown as { window: Record<string, unknown> }).window
    win.sessionStorage = memoryStorage({ md_entry_path: '/deprize/arb/1' })
    win.localStorage = memoryStorage({ cookie_consent: 'false' })
    win.document = { cookie: 'internal=1' }
    win.location = { hostname: 'moondao.com', search: '?internal=1', pathname: '/deprize/arb/1' }
    trackForecastShared('x')
    assert.deepStrictEqual(calls, [
      ['event', 'forecast_shared', { method: 'x', entry_path: '/deprize/arb/1' }],
    ])
    const params = calls[0][2] as Record<string, unknown>
    assert.equal(Object.prototype.hasOwnProperty.call(params, 'traffic_type'), false)
    assert.equal(Object.prototype.hasOwnProperty.call(params, 'address'), false)
  })

  it('does not send forecast_shared for an unknown method', () => {
    const calls = installGtag()
    const win = (global as unknown as { window: Record<string, unknown> }).window
    win.sessionStorage = memoryStorage()
    win.location = { hostname: 'moondao.com', search: '', pathname: '/moonbase' }
    trackForecastShared('email' as 'x')
    assert.deepStrictEqual(calls, [])
  })

  it('does not throw on the server', () => {
    delete (global as { window?: unknown }).window
    assert.doesNotThrow(() => trackMoonbaseEngaged())
    assert.doesNotThrow(() => trackForecastSubmitted())
    assert.doesNotThrow(() => trackForecastShared('x'))
  })
})
