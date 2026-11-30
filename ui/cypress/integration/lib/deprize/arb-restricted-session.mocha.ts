/**
 * Restricted session on /deprize/arb/[id] for Arbitrum prize 2 (First Tracks):
 * ETH paths (bet, fund) are blocked and the free forecast stays usable.
 */
import fs from 'fs'
import path from 'path'
import { deprizeChainSlugFromPrefix, getDePrizeRaceBinding } from '@/lib/deprize/competitions'
import { DEPRIZE_RESTRICTED_NOTICE } from '@/lib/deprize/constants'
import { getDePrizePageEligibility, resolveDePrizePageProps } from '@/lib/deprize/pageEligibility'
import { rowActions } from '@/lib/forecasts/rowActions'

const UI_ROOT = path.resolve(__dirname, '../../../../')
const ARB_PRIZE_ID = 2
const ARB_URL = `/deprize/arb/${ARB_PRIZE_ID}`
const NOTICE =
  'Not available to U.S. persons or anyone located in the United States or another restricted jurisdiction.'

function readUi(...parts: string[]): string {
  return fs.readFileSync(path.join(UI_ROOT, ...parts), 'utf8')
}

describe('arb prize 2 in a restricted session', () => {
  const prevBypass = process.env.DEPRIZE_ELIGIBILITY_BYPASS
  const prevVercelEnv = process.env.VERCEL_ENV

  beforeEach(() => {
    delete process.env.DEPRIZE_ELIGIBILITY_BYPASS
    delete process.env.VERCEL_ENV
  })

  afterEach(() => {
    if (prevBypass === undefined) delete process.env.DEPRIZE_ELIGIBILITY_BYPASS
    else process.env.DEPRIZE_ELIGIBILITY_BYPASS = prevBypass
    if (prevVercelEnv === undefined) delete process.env.VERCEL_ENV
    else process.env.VERCEL_ENV = prevVercelEnv
  })

  it('uses the exact required notice text', () => {
    expect(DEPRIZE_RESTRICTED_NOTICE).to.equal(NOTICE)
  })

  it('serves /deprize/arb/[id] through the shared page and its SSR gate', () => {
    expect(readUi('pages/deprize/arb/[id].tsx')).to.include("from '../[id]'")
    expect(deprizeChainSlugFromPrefix('arb')).to.equal('arbitrum')
    expect(getDePrizeRaceBinding('arbitrum', ARB_PRIZE_ID)?.sharedGoalId).to.be.a('string')
    const page = readUi('pages/deprize/[id].tsx')
    expect(page).to.include('resolveDePrizePageProps(req, res)')
    expect(page).to.include('<DePrizeRestrictedProvider restricted={restricted}>')
  })

  it('marks a U.S. visitor restricted on the document and the client transition', () => {
    const headers = {
      'x-vercel-ip-country': 'US',
      'x-vercel-ip-country-region': 'MI',
    }
    expect(getDePrizePageEligibility({ headers, url: ARB_URL }).restricted).to.equal(true)
    expect(
      getDePrizePageEligibility({
        headers,
        url: `/_next/data/build/en${ARB_URL}.json?id=2`,
      }).restricted
    ).to.equal(true)
  })

  it('keeps arb restricted on a Vercel preview and when the country header is missing', () => {
    process.env.VERCEL_ENV = 'preview'
    expect(
      getDePrizePageEligibility({ headers: { 'x-vercel-ip-country': 'US' }, url: ARB_URL })
        .restricted
    ).to.equal(true)
    expect(getDePrizePageEligibility({ headers: {}, url: ARB_URL }).restricted).to.equal(true)
  })

  it('does not restrict a visitor from a permitted country', () => {
    expect(
      getDePrizePageEligibility({ headers: { 'x-vercel-ip-country': 'CH' }, url: ARB_URL })
        .restricted
    ).to.equal(false)
  })

  it('hands the verdict to the page as a prop and forbids caching', () => {
    const headers: Record<string, string> = {}
    const { props } = resolveDePrizePageProps(
      { headers: { 'x-vercel-ip-country': 'US' }, url: ARB_URL },
      { setHeader: (name, value) => (headers[name] = value) }
    )
    expect(props.restricted).to.equal(true)
    expect(headers['Cache-Control']).to.equal('private, no-store')
    expect(headers['CDN-Cache-Control']).to.equal('private, no-store')
  })

  it('wires the restricted prop into the ticket, the fund slot and a page notice', () => {
    const page = readUi('pages/deprize/[id].tsx')
    expect(page).to.match(/<TradeTicket[\s\S]*?restricted=\{restricted\}/)
    expect(page).to.match(/<PrizePoolSlot[\s\S]*?restricted=\{restricted\}/)
    expect(page).to.match(/\{restricted && \([\s\S]*?DEPRIZE_RESTRICTED_NOTICE/)
    expect(page).to.include('const bettingAllowed = acceptsBets && !restricted')
  })

  it('hides the ETH amount form and shows the notice in the ticket when restricted', () => {
    const src = readUi('components/deprize/detail/TradeTicket.tsx')
    expect(src).to.include('{bettingAllowed && !restricted && !resolved && (')
    expect(src).to.include('DEPRIZE_RESTRICTED_NOTICE')
    expect(src).to.include('restricted: boolean')
  })

  it('disables Fund the prize and never mounts the contribution window when restricted', () => {
    const slot = readUi('components/deprize/detail/PrizePoolSlot.tsx')
    expect(slot).to.match(/function onFund\(\) \{\s*if \(props\.restricted\) return/)
    expect(slot).to.include('disabled={props.restricted}')
    expect(slot).to.include('{!props.restricted && props.jbProjectId != null')
    expect(slot).to.include('DEPRIZE_RESTRICTED_NOTICE')
    expect(slot).to.include('restricted: boolean')
  })

  it('disables ETH on rows and keeps the free forecast enabled', () => {
    const open = rowActions({
      restricted: true,
      bettingOpen: true,
      locked: false,
      isCitizen: true,
      connected: true,
    })
    expect(open.find((a) => a.kind === 'bet')?.enabled).to.equal(false)
    expect(open.find((a) => a.kind === 'predict')?.enabled).to.equal(true)

    const forecastOnly = rowActions({
      restricted: true,
      bettingOpen: false,
      locked: false,
      isCitizen: true,
      connected: false,
    })
    expect(forecastOnly).to.have.length(1)
    expect(forecastOnly[0]).to.include({ kind: 'predict', enabled: true })
  })

  it('never opens the ETH form for a restricted visitor from the forecast panel', () => {
    const panel = readUi('components/deprize/ForecastPanel.tsx')
    expect(panel).to.include('combineEth={!restricted && showBet}')
    const modal = readUi('components/deprize/PredictModal.tsx')
    expect(modal).to.include('const ethOffered = !!props.bet && !props.regionRestricted')
    const page = readUi('pages/deprize/[id].tsx')
    expect(page).to.include("mode={windowMode === 'bet' && canPlaceBet ? 'bet' : 'predict'}")
  })
})
