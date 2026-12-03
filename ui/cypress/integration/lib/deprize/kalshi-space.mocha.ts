import { mergeExternalEvents } from '@/lib/externalMarkets/space'
import type { ExternalEvent } from '@/lib/externalMarkets/types'
import {
  getKalshiSpaceMarkets,
  isSpaceSeries,
  kalshiYesPrice,
  resetKalshiSpaceCache,
} from '@/lib/kalshi/spaceMarkets'

type Fixture = Record<string, any>

function mkt(label: string, bid: string, ask: string, extra: Fixture = {}): Fixture {
  return {
    status: 'active',
    yes_sub_title: label,
    yes_bid_dollars: bid,
    yes_ask_dollars: ask,
    last_price_dollars: bid,
    volume_fp: '1000.00',
    volume_24h_fp: '10.00',
    notional_value_dollars: '1.0000',
    close_time: '2027-01-01T00:00:00Z',
    ...extra,
  }
}

const SERIES = [
  {
    ticker: 'KXMOONMAN',
    title: 'Manned mission to the Moon',
    category: 'Science and Technology',
    tags: ['Space'],
  },
  {
    ticker: 'KXSPACEXCOUNT',
    title: 'SpaceX launches',
    category: 'Science and Technology',
    tags: ['SpaceX'],
  },
  {
    ticker: 'KXARTEMISII',
    title: 'Artemis II launch date',
    category: 'Science and Technology',
    tags: [],
  },
  { ticker: 'KXALIENS', title: 'Aliens', category: 'Science and Technology', tags: ['Space'] },
  {
    ticker: 'KXMETEOR',
    title: 'Major meteor strike',
    category: 'Science and Technology',
    tags: ['Space'],
  },
  {
    ticker: 'KXGPT5',
    title: 'ChatGPT-5 revealed',
    category: 'Science and Technology',
    tags: ['AI'],
  },
  {
    ticker: 'MOON',
    title: 'NASA lands on the moon',
    category: 'Science and Technology',
    tags: ['Space'],
  },
]

const EVENTS: Record<string, Fixture[]> = {
  KXMOONMAN: [
    {
      event_ticker: 'KXMOONMAN-31',
      series_ticker: 'KXMOONMAN',
      title: 'Which country will be the next to send humans to the Moon?',
      mutually_exclusive: true,
      markets: [
        mkt('Russia', '0.02', '0.03'),
        mkt('United States', '0.55', '0.56'),
        mkt('China', '0.40', '0.42'),
        mkt('India', '0.01', '0.02'),
        mkt('Japan', '0.01', '0.02'),
        mkt('Decided', '0.999', '1.00'),
      ],
    },
  ],
  KXSPACEXCOUNT: [
    {
      event_ticker: 'KXSPACEXCOUNT-26',
      series_ticker: 'KXSPACEXCOUNT',
      title: 'How many launches will SpaceX have in 2026?',
      mutually_exclusive: false,
      markets: [
        mkt('Above 130', '0.97', '0.98', { volume_24h_fp: '500.00' }),
        mkt('Above 135', '0.90', '0.92', { volume_24h_fp: '500.00' }),
        mkt('Above 140', '0.70', '0.72', { volume_24h_fp: '500.00' }),
        mkt('Above 145', '0.45', '0.47', { volume_24h_fp: '500.00' }),
        mkt('Above 150', '0.20', '0.22', { volume_24h_fp: '500.00' }),
        mkt('Above 155', '0.05', '0.06', { volume_24h_fp: '500.00' }),
      ],
    },
  ],
  KXARTEMISII: [
    {
      event_ticker: 'KXARTEMISII-27',
      series_ticker: 'KXARTEMISII',
      title: 'Will Artemis II launch before April?',
      markets: [mkt('Before Apr 2027', '0.30', '0.32', { status: 'active' })],
    },
  ],
}

describe('kalshi space markets', () => {
  const realFetch = global.fetch
  let calls: string[]

  beforeEach(() => {
    resetKalshiSpaceCache()
    calls = []
    global.fetch = (async (url: string) => {
      calls.push(url)
      const u = new URL(url)
      if (u.pathname.endsWith('/series')) {
        return { ok: true, status: 200, json: async () => ({ series: SERIES }) } as any
      }
      const s = u.searchParams.get('series_ticker') ?? ''
      return { ok: true, status: 200, json: async () => ({ events: EVENTS[s] ?? [] }) } as any
    }) as any
  })

  afterEach(() => {
    global.fetch = realFetch
    resetKalshiSpaceCache()
  })

  it('keeps space series by tag or title and skips blocked, excluded and legacy ones', () => {
    const kept = SERIES.filter(isSpaceSeries).map((s) => s.ticker)
    expect(kept).to.deep.equal(['KXMOONMAN', 'KXSPACEXCOUNT', 'KXARTEMISII'])
  })

  it('only requests events for the kept series', async () => {
    await getKalshiSpaceMarkets()
    const requested = calls.map((c) => new URL(c).searchParams.get('series_ticker')).filter(Boolean)
    expect(requested).to.have.members(['KXMOONMAN', 'KXSPACEXCOUNT', 'KXARTEMISII'])
  })

  it('prices Yes at the midpoint of a tight book, else the last trade', () => {
    expect(kalshiYesPrice({ yes_bid_dollars: '0.40', yes_ask_dollars: '0.44' })).to.be.closeTo(
      0.42,
      1e-9
    )
    expect(
      kalshiYesPrice({
        yes_bid_dollars: '0.10',
        yes_ask_dollars: '0.60',
        last_price_dollars: '0.33',
      })
    ).to.be.closeTo(0.33, 1e-9)
    expect(
      kalshiYesPrice({ yes_bid_dollars: '0', yes_ask_dollars: '0.05', last_price_dollars: '0.02' })
    ).to.be.closeTo(0.02, 1e-9)
  })

  it('shows the likeliest outcomes of an either/or event and drops decided ones', async () => {
    const events = await getKalshiSpaceMarkets()
    const moon = events.find((e) => e.id === 'kalshi:KXMOONMAN-31')!
    expect(moon.outcomes.map((o) => o.label)).to.deep.equal([
      'United States',
      'China',
      'Russia',
      'India',
    ])
  })

  it('shows the ladder rows nearest 50%, in ladder order', async () => {
    const events = await getKalshiSpaceMarkets()
    const count = events.find((e) => e.id === 'kalshi:KXSPACEXCOUNT-26')!
    expect(count.outcomes.map((o) => o.label)).to.deep.equal([
      'Above 135',
      'Above 140',
      'Above 145',
      'Above 150',
    ])
  })

  it('labels a single-market event "Yes", builds the event URL and sorts by 24h volume', async () => {
    const events = await getKalshiSpaceMarkets()
    expect(events.map((e) => e.id)).to.deep.equal([
      'kalshi:KXSPACEXCOUNT-26',
      'kalshi:KXMOONMAN-31',
      'kalshi:KXARTEMISII-27',
    ])
    const artemis = events[2]
    expect(artemis.source).to.equal('kalshi')
    expect(artemis.outcomes).to.deep.equal([{ label: 'Yes', yes: 0.31 }])
    expect(artemis.url).to.equal(
      'https://kalshi.com/markets/kxartemisii/artemis-ii-launch-date/kxartemisii-27'
    )
    expect(events[0].volume24hr).to.equal(3000)
  })

  it('throws when the series request fails', async () => {
    global.fetch = (async () => ({ ok: false, status: 500, json: async () => ({}) })) as any
    let threw = false
    try {
      await getKalshiSpaceMarkets()
    } catch {
      threw = true
    }
    expect(threw).to.equal(true)
  })
})

describe('merging external markets', () => {
  const ev = (source: ExternalEvent['source'], n: number, volume24hr: number): ExternalEvent => ({
    id: `${source}:${n}`,
    source,
    title: `${source} ${n}`,
    url: 'https://example.invalid',
    endDate: null,
    volume: 0,
    volume24hr,
    outcomes: [{ label: 'Yes', yes: 0.5 }],
  })

  it('gives each source at least three cards, caps at twelve and sorts by 24h volume', () => {
    const kalshi = Array.from({ length: 12 }, (_, i) => ev('kalshi', i, 1000 - i))
    const poly = Array.from({ length: 12 }, (_, i) => ev('polymarket', i, 10 - i))
    const merged = mergeExternalEvents([poly, kalshi])
    expect(merged).to.have.length(12)
    expect(merged.filter((e) => e.source === 'polymarket')).to.have.length(3)
    const vols = merged.map((e) => e.volume24hr)
    expect(vols).to.deep.equal([...vols].sort((a, b) => b - a))
  })

  it('puts pinned events first', () => {
    const pinned = { ...ev('polymarket', 99, 0), pinned: true }
    const merged = mergeExternalEvents([[pinned], [ev('kalshi', 1, 500)]])
    expect(merged[0].id).to.equal('polymarket:99')
  })

  it('uses every slot for the one source that has events', () => {
    const kalshi = Array.from({ length: 15 }, (_, i) => ev('kalshi', i, 100 - i))
    expect(mergeExternalEvents([[], kalshi])).to.have.length(12)
  })

  it('keeps play-money Manifold cards after real-money ones, in traders order', () => {
    const manifold = [3, 2, 1].map((t, i) => ({ ...ev('manifold', i, 0), traders: t * 100 }))
    const merged = mergeExternalEvents([[ev('polymarket', 1, 5)], [ev('kalshi', 1, 50)], manifold])
    expect(merged.map((e) => e.id)).to.deep.equal([
      'kalshi:1',
      'polymarket:1',
      'manifold:0',
      'manifold:1',
      'manifold:2',
    ])
  })
})
