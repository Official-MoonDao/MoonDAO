/// <reference types="node" />
import { deprizeCountryFromHeaders, deprizeRegionFromHeaders } from '@/lib/deprize/edgeGeo'
import { permitTtlSeconds } from '@/lib/deprize/compliancePermit'
import {
  bypassAllowsChain,
  evaluateEligibility,
  SEPOLIA_CHAIN_ID,
} from '@/lib/deprize/eligibility'
import { isInsiderWallet } from '@/lib/deprize/insiderWallets'
import { getDePrizePageEligibility } from '@/lib/deprize/pageEligibility'
import {
  isRegionMissing,
  isRestrictedJurisdiction,
  normalizeCountry,
} from '@/lib/deprize/restrictedJurisdictions'
import { fetchOfacEvmSet, OFAC_MIN_ETH_ADDRESSES } from '@/lib/deprize/sanctions'
import { hasPrivacyFlags, vpnResultFromIpapiBody } from '@/lib/deprize/vpnCheck'
import { shouldCreatePermanentDenial } from '@/lib/deprize/walletObservations'

const ENV_KEYS = ['NEXT_PUBLIC_ENV', 'VERCEL_ENV', 'DEPRIZE_ELIGIBILITY_BYPASS', 'DEPRIZE_PERMIT_TTL_SECONDS']
const env = process.env as Record<string, string | undefined>

describe('deprize screening inputs', () => {
  const saved: Record<string, string | undefined> = {}
  const realFetch = globalThis.fetch
  beforeEach(() => ENV_KEYS.forEach((key) => (saved[key] = env[key])))
  afterEach(() => {
    globalThis.fetch = realFetch
    ENV_KEYS.forEach((key) => {
      if (saved[key] === undefined) delete env[key]
      else env[key] = saved[key]
    })
  })

  const base = {
    wallet: '0x1234567890123456789012345678901234567890',
    isVpnOrProxy: false,
    isSanctioned: false,
    screeningFailed: false,
  }

  it('reads only a single two-letter country', () => {
    expect(normalizeCountry(' ch ')).to.equal('CH')
    expect(normalizeCountry('CH, CH')).to.equal('CH')
    for (const value of ['CH, US', 'US, CH', 'USA', 'CH;', 'C1', ',', '', null]) {
      expect(normalizeCountry(value), String(value)).to.equal(null)
      expect(evaluateEligibility({ ...base, country: value }).reason).to.equal('country-unknown')
    }
  })

  it('uses only the Vercel headers in production', () => {
    const headers = { 'cf-ipcountry': 'CH', 'cf-region-code': '30' }
    env.NEXT_PUBLIC_ENV = 'prod'
    expect(deprizeCountryFromHeaders({ headers })).to.equal(null)
    expect(deprizeRegionFromHeaders({ headers })).to.equal(null)
    expect(getDePrizePageEligibility({ headers }).restricted).to.equal(true)
    const vercel = { ...headers, 'x-vercel-ip-country': 'AR', 'x-vercel-ip-country-region': 'b' }
    expect(deprizeCountryFromHeaders({ headers: vercel })).to.equal('AR')
    expect(deprizeRegionFromHeaders({ headers: vercel })).to.equal('B')
    expect(getDePrizePageEligibility({ headers: vercel }).restricted).to.equal(false)
  })

  it('restricts Sevastopol', () => {
    expect(isRestrictedJurisdiction('UA', '40')).to.equal(true)
    expect(isRestrictedJurisdiction('UA', 'UA-40')).to.equal(true)
  })

  it('refuses Ukraine without a region as unknown, which never denies the wallet for good', () => {
    expect(isRegionMissing('UA', null)).to.equal(true)
    expect(isRegionMissing('UA', '30')).to.equal(false)
    expect(isRegionMissing('CH', null)).to.equal(false)
    const decision = evaluateEligibility({ ...base, country: 'UA', region: null })
    expect(decision).to.include({ allowed: false, reason: 'country-unknown' })
    expect(shouldCreatePermanentDenial(decision.reason)).to.equal(false)
    expect(evaluateEligibility({ ...base, country: 'UA', region: '30' }).allowed).to.equal(true)
  })

  it('lists the owner of the DePrize contracts as an insider', () => {
    expect(isInsiderWallet('0xdFc31084ad3887076913e5d0759a27C65A3C5291')).to.equal(true)
  })

  it('needs privacy flags before calling a connection clear', () => {
    expect(hasPrivacyFlags({})).to.equal(false)
    expect(hasPrivacyFlags({ ip: '203.0.113.1', bogon: true } as any)).to.equal(false)
    expect(hasPrivacyFlags({ vpn: false })).to.equal(true)
    expect(vpnResultFromIpapiBody({ security: {} }).failed).to.equal(true)
  })

  it('uses the default permit lifetime when the setting is not a whole number', () => {
    env.DEPRIZE_PERMIT_TTL_SECONDS = '90.5'
    expect(permitTtlSeconds()).to.equal(120)
    env.DEPRIZE_PERMIT_TTL_SECONDS = '90'
    expect(permitTtlSeconds()).to.equal(90)
  })

  it('limits a server that skips the checks to Sepolia', () => {
    env.NEXT_PUBLIC_ENV = 'dev'
    delete env.VERCEL_ENV
    env.DEPRIZE_ELIGIBILITY_BYPASS = '1'
    expect(bypassAllowsChain(SEPOLIA_CHAIN_ID)).to.equal(true)
    expect(bypassAllowsChain(42161)).to.equal(false)
    env.NEXT_PUBLIC_ENV = 'prod'
    expect(bypassAllowsChain(42161)).to.equal(true)
  })

  const address = (n: number) => `0x${n.toString(16).padStart(40, '0')}`
  function serveLists(lists: Record<string, string | number>) {
    globalThis.fetch = (async (url: string) => {
      const ticker = /addresses_([A-Z]+)\.txt$/.exec(String(url))![1]
      const body = lists[ticker] ?? 404
      return typeof body === 'number'
        ? new Response('', { status: body })
        : new Response(body, { status: 200 })
    }) as typeof fetch
  }
  const ethList = Array.from({ length: OFAC_MIN_ETH_ADDRESSES }, (_, i) => address(i + 1)).join('\n')

  it('combines the sanctions lists of every EVM asset', async () => {
    serveLists({ ETH: ethList, USDT: `${address(9001)}\nTnotAnEvmAddress` })
    const set = await fetchOfacEvmSet()
    expect(set.has(address(1))).to.equal(true)
    expect(set.has(address(9001))).to.equal(true)
    expect(set.size).to.equal(OFAC_MIN_ETH_ADDRESSES + 1)
  })

  it('fails when the main list is missing or too short, or another list errors', async () => {
    const failures = [{}, { ETH: address(1) }, { ETH: ethList, USDC: 500 }]
    for (const lists of failures) {
      serveLists(lists as Record<string, string | number>)
      let failed = false
      await fetchOfacEvmSet().catch(() => (failed = true))
      expect(failed).to.equal(true)
    }
  })
})
