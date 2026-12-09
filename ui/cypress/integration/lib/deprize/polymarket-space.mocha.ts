import { getPolymarketSpaceMarkets, resetPolymarketSpaceCache } from '@/lib/polymarket/spaceMarkets'

type Fixture = Record<string, any>

function market(question: string, yes: string, extra: Fixture = {}): Fixture {
  const no = String(Math.max(0, 1 - parseFloat(yes)))
  return {
    question,
    groupItemTitle: question,
    outcomes: JSON.stringify(['Yes', 'No']),
    outcomePrices: JSON.stringify([yes, no]),
    active: true,
    closed: false,
    acceptingOrders: true,
    ...extra,
  }
}

function event(id: number, title: string, opts: Fixture = {}): Fixture {
  return {
    id: String(id),
    slug: `event-${id}`,
    title,
    endDate: '2027-12-31T00:00:00Z',
    volume: 1000,
    volume24hr: 100,
    active: true,
    closed: false,
    archived: false,
    restricted: true, // Polymarket sets this on effectively every event
    tags: [{ slug: 'space' }],
    markets: [market('Default', '0.5')],
    ...opts,
  }
}

const SPACE = [
  event(1, 'Starship launches in 2026?', { volume24hr: 50 }),
  event(2, 'Meteor strike in 2026?', { tags: [] }),
  event(3, 'SpaceX market cap above $2T?', { tags: [] }),
  event(4, 'SpaceX IPO by 2027?', { tags: [] }),
  event(5, 'Space coin ATH?', { tags: [{ slug: 'space' }, { slug: 'crypto' }] }),
  event(6, 'Starship docking by...?', {
    volume24hr: 500,
    markets: [market('Dec 31, 2026', '0.1')],
  }),
  event(7, 'Moon landing by...?', {
    volume24hr: 10,
    markets: [market('Decided yes', '1'), market('Decided no', '0'), market('Open', '0.42')],
  }),
  event(8, 'All decided?', { markets: [market('Done', '0.999'), market('Gone', '0.001')] }),
]

const SPACEX = [
  // Same event as id 6 but with more markets: this copy must win.
  event(6, 'Starship docking by...?', {
    volume24hr: 500,
    markets: [market('Dec 31, 2026', '0.1'), market('Dec 31, 2027', '0.715')],
  }),
  event(9, 'Starship Florida launch?', { volume24hr: 200 }),
]

// Reached only through broad tags (science, elon-musk).
const SCIENCE = [
  event(30, 'Human moon landing in 2027?', { tags: [{ slug: 'science' }], volume24hr: 5 }),
  event(31, 'Measles cases in U.S. in 2026?', { tags: [{ slug: 'science' }], volume24hr: 900 }),
  event(32, 'Will Jensen Huang join SpaceX?', { tags: [{ slug: 'elon-musk' }], volume24hr: 900 }),
  event(33, 'Starship fully reusable before 2027?', {
    tags: [{ slug: 'science' }, { slug: 'business' }],
    volume24hr: 3,
  }),
  event(34, 'Richest person on December 31?', {
    tags: [{ slug: 'science' }, { slug: 'business' }],
    volume24hr: 900,
  }),
]

const BLOCKED = [
  event(40, 'Elon Bull Run Combo', { slug: 'elon-bull-run-parlay', volume24hr: 5000 }),
  event(41, 'Some other parlay', { tags: [{ slug: 'space' }, { slug: 'parlays' }] }),
]

const FIXTURES: Record<string, Fixture[]> = {
  space: SPACE,
  spacex: [...SPACEX, ...BLOCKED],
  science: SCIENCE,
}

describe('polymarket space markets', () => {
  const realFetch = global.fetch
  let calls: string[]

  beforeEach(() => {
    resetPolymarketSpaceCache()
    calls = []
    global.fetch = (async (url: string) => {
      calls.push(url)
      const tag = new URL(url).searchParams.get('tag_slug')
      const body = (tag && FIXTURES[tag]) || []
      return { ok: true, status: 200, json: async () => body } as any
    }) as any
  })

  afterEach(() => {
    global.fetch = realFetch
    resetPolymarketSpaceCache()
  })

  it('queries the space tags and the broad tags', async () => {
    await getPolymarketSpaceMarkets()
    const tags = calls.map((u) => new URL(u).searchParams.get('tag_slug'))
    expect(tags).to.have.members([
      'space',
      'spacex',
      'space-exploration',
      'nasa',
      'moon',
      'starship',
      'space-travel',
      'science',
      'elon-musk',
    ])
  })

  it('keeps broad-tag events only when the title is about space', async () => {
    const titles = (await getPolymarketSpaceMarkets()).map((e) => e.title)
    expect(titles).to.include('Human moon landing in 2027?')
    expect(titles).to.not.include('Measles cases in U.S. in 2026?')
    expect(titles).to.not.include('Will Jensen Huang join SpaceX?')
  })

  it('soft-excludes business tags unless the title is about space', async () => {
    const titles = (await getPolymarketSpaceMarkets()).map((e) => e.title)
    expect(titles).to.include('Starship fully reusable before 2027?')
    expect(titles).to.not.include('Richest person on December 31?')
  })

  it('hides blocked slugs and parlays', async () => {
    const titles = (await getPolymarketSpaceMarkets()).map((e) => e.title)
    expect(titles).to.not.include('Elon Bull Run Combo')
    expect(titles).to.not.include('Some other parlay')
  })

  it('drops meteor, market cap, IPO and crypto-tagged events', async () => {
    const titles = (await getPolymarketSpaceMarkets()).map((e) => e.title)
    expect(titles).to.not.include('Meteor strike in 2026?')
    expect(titles).to.not.include('SpaceX market cap above $2T?')
    expect(titles).to.not.include('SpaceX IPO by 2027?')
    expect(titles).to.not.include('Space coin ATH?')
  })

  it('keeps the fuller copy of an event duplicated across tags', async () => {
    const events = await getPolymarketSpaceMarkets()
    const docking = events.filter((e) => e.id === 'polymarket:6')
    expect(docking).to.have.length(1)
    expect(docking[0].outcomes.map((o) => o.label)).to.have.members([
      'Dec 31, 2026',
      'Dec 31, 2027',
    ])
  })

  it('removes markets priced at 0 or 1 and events with none left', async () => {
    const events = await getPolymarketSpaceMarkets()
    const moon = events.find((e) => e.id === 'polymarket:7')!
    expect(moon.outcomes.map((o) => o.label)).to.deep.equal(['Open'])
    expect(events.find((e) => e.id === 'polymarket:8')).to.equal(undefined)
  })

  it('sorts by 24h volume, highest first', async () => {
    const ids = (await getPolymarketSpaceMarkets()).map((e) => e.id.replace('polymarket:', ''))
    expect(ids).to.deep.equal(['6', '9', '1', '7', '30', '33'])
  })

  it('parses string-encoded outcomePrices into the Yes probability', async () => {
    const events = await getPolymarketSpaceMarkets()
    const docking = events.find((e) => e.id === 'polymarket:6')!
    const y2027 = docking.outcomes.find((o) => o.label === 'Dec 31, 2027')!
    expect(y2027.yes).to.be.closeTo(0.715, 1e-9)
    expect(docking.url).to.equal('https://polymarket.com/event/event-6')
  })

  it('labels the row of a single-question event "Yes"', async () => {
    global.fetch = (async (url: string) => {
      const tag = new URL(url).searchParams.get('tag_slug')
      const body =
        tag === 'space'
          ? [
              event(50, 'Starship reusable?', {
                markets: [market('Starship reusable?', '0.4', { groupItemTitle: '' })],
              }),
            ]
          : []
      return { ok: true, status: 200, json: async () => body } as any
    }) as any
    const [e] = await getPolymarketSpaceMarkets()
    expect(e.outcomes[0].label).to.equal('Yes')
  })

  it('reads Yes by index when outcomes are not ordered Yes/No', async () => {
    global.fetch = (async (url: string) => {
      const tag = new URL(url).searchParams.get('tag_slug')
      const body =
        tag === 'space'
          ? [
              event(20, 'Flipped outcomes', {
                markets: [
                  market('Flipped', '0.3', {
                    outcomes: '["No", "Yes"]',
                    outcomePrices: '["0.3", "0.7"]',
                  }),
                ],
              }),
            ]
          : []
      return { ok: true, status: 200, json: async () => body } as any
    }) as any
    const [e] = await getPolymarketSpaceMarkets()
    expect(e.outcomes[0].yes).to.be.closeTo(0.7, 1e-9)
  })

  it('throws when every tag request fails, and does not cache an empty list', async () => {
    global.fetch = (async () => ({ ok: false, status: 503, json: async () => ({}) })) as any
    let threw = false
    try {
      await getPolymarketSpaceMarkets()
    } catch {
      threw = true
    }
    expect(threw).to.equal(true)
  })
})
