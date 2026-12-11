import { marketIdFromUrl } from '@/lib/externalMarkets/types'
import {
  getManifoldSpaceMarkets,
  isCandidate,
  MIN_TRADERS,
  resetManifoldSpaceCache,
} from '@/lib/manifold/spaceMarkets'

type Fixture = Record<string, any>
const NOW = Date.now()

function mkt(id: string, question: string, opts: Fixture = {}): Fixture {
  return {
    id,
    question,
    url: `https://manifold.markets/someone/${id}-slug`,
    outcomeType: 'BINARY',
    probability: 0.4,
    closeTime: NOW + 365 * 24 * 3600 * 1000,
    isResolved: false,
    uniqueBettorCount: 100,
    lastBetTime: NOW - 24 * 3600 * 1000,
    token: 'MANA',
    ...opts,
  }
}

const SPACE = [
  mkt('moon28', 'Will a human land on the moon by 2028?', { uniqueBettorCount: 309 }),
  mkt('few', 'Will Starship refuel in orbit this year?', { uniqueBettorCount: MIN_TRADERS - 1 }),
  mkt('closed', 'Will Artemis III fly in 2026?', { closeTime: NOW - 1000 }),
  mkt('resolved', 'Did Starship reach orbit?', { isResolved: true }),
  mkt('stale', 'Will a lunar base exist by 2040?', { lastBetTime: NOW - 400 * 24 * 3600 * 1000 }),
  mkt('aliens', 'NASA confirms aliens before 2027?', { uniqueBettorCount: 500 }),
  mkt('share', 'Musk gifts a SpaceX share to every child?', { uniqueBettorCount: 500 }),
  mkt('numbered', 'Which of these four events will happen first? #1', { uniqueBettorCount: 500 }),
  mkt('decided', 'Will humans land on Mars by 2027?', { probability: 0.001 }),
  mkt('cash', 'Real-money moon question?', { token: 'CASH', uniqueBettorCount: 999 }),
  mkt('next', 'Who lands on the Moon next?', {
    outcomeType: 'MULTIPLE_CHOICE',
    uniqueBettorCount: 206,
  }),
]
const MARS = [
  mkt('moon28', 'Will a human land on the moon by 2028?', { uniqueBettorCount: 309 }),
  mkt('mars30', 'Will Starship reach Mars by 2030?', { uniqueBettorCount: 279, probability: 0.17 }),
]
const DETAILS: Record<string, Fixture> = {
  next: {
    ...mkt('next', 'Who lands on the Moon next?', { outcomeType: 'MULTIPLE_CHOICE' }),
    answers: [
      { text: 'China', probability: 0.44 },
      { text: 'US ', probability: 0.51 },
      { text: 'India', probability: 0.004 },
      { text: 'Japan', probability: 0.02, resolution: 'NO' },
    ],
  },
}

describe('manifold space markets', () => {
  const realFetch = global.fetch
  let calls: string[]

  beforeEach(() => {
    resetManifoldSpaceCache()
    calls = []
    global.fetch = (async (url: string) => {
      calls.push(url)
      const u = new URL(url)
      if (u.pathname.includes('/market/')) {
        const id = decodeURIComponent(u.pathname.split('/').pop() ?? '')
        return { ok: true, status: 200, json: async () => DETAILS[id] } as any
      }
      const topic = u.searchParams.get('topicSlug')
      const body = topic === 'space' ? SPACE : topic === 'mars' ? MARS : []
      return { ok: true, status: 200, json: async () => body } as any
    }) as any
  })

  afterEach(() => {
    global.fetch = realFetch
    resetManifoldSpaceCache()
  })

  it('searches the space topics, not keywords', async () => {
    await getManifoldSpaceMarkets()
    const topics = calls.map((c) => new URL(c).searchParams.get('topicSlug')).filter(Boolean)
    expect(topics).to.have.members(['space', 'spacex', 'nasa', 'moon', 'mars', 'space-exploration'])
    expect(calls.some((c) => new URL(c).searchParams.has('term'))).to.equal(false)
  })

  it('drops thin, closed, resolved, stale, off-topic and non-mana questions', async () => {
    const ids = (await getManifoldSpaceMarkets()).map((e) => e.id)
    for (const bad of [
      'few',
      'closed',
      'resolved',
      'stale',
      'aliens',
      'share',
      'numbered',
      'decided',
      'cash',
    ]) {
      expect(ids).to.not.include(`manifold:${bad}`)
    }
  })

  it('dedupes across topics and ranks by traders', async () => {
    const ids = (await getManifoldSpaceMarkets()).map((e) => e.id)
    expect(ids).to.deep.equal(['manifold:moon28', 'manifold:mars30', 'manifold:next'])
  })

  it('reads multiple-choice answers from the market detail, likeliest first', async () => {
    const events = await getManifoldSpaceMarkets()
    const next = events.find((e) => e.id === 'manifold:next')!
    expect(next.outcomes.map((o) => o.label)).to.deep.equal(['US', 'China'])
    expect(calls.filter((c) => c.includes('/market/'))).to.have.length(1)
  })

  it('marks play-money cards with traders and zero USD volume', async () => {
    const [moon] = await getManifoldSpaceMarkets()
    expect(moon.source).to.equal('manifold')
    expect(moon.traders).to.equal(309)
    expect(moon.volume24hr).to.equal(0)
    expect(moon.outcomes).to.deep.equal([{ label: 'Yes', yes: 0.4 }])
  })

  it('treats a candidate with no trader count as thin', () => {
    expect(
      isCandidate({ id: 'x', question: 'Moon?', url: '', outcomeType: 'BINARY' } as any)
    ).to.equal(false)
  })
})

describe('external market click ids', () => {
  it('uses the public slug or ticker at the end of the card URL', () => {
    expect(marketIdFromUrl('https://polymarket.com/event/spacex-starship-flight-test-16')).to.equal(
      'spacex-starship-flight-test-16'
    )
    expect(
      marketIdFromUrl(
        'https://kalshi.com/markets/kxmoonman/manned-mission-to-the-moon/kxmoonman-31'
      )
    ).to.equal('kxmoonman-31')
    expect(
      marketIdFromUrl('https://manifold.markets/Bayesian/who-lands-the-next-person-on-the-mo')
    ).to.equal('who-lands-the-next-person-on-the-mo')
    expect(marketIdFromUrl('not a url')).to.equal('')
  })
})
