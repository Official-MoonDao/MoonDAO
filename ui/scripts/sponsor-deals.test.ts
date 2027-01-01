import { expect } from 'chai'
import {
  ATTRIBUTION_STORAGE_KEY,
  applyConsentToAttribution,
  resetAttributionForTests,
} from '../lib/analytics/attribution'
import { isUntrackedAddress, isUntrackedPath } from '../lib/layout/fullscreenPaths'
import { setOnrampReturn } from '../lib/onramp/onrampReturn'
import {
  countPitchView,
  deleteDeal,
  importDeals,
  listDeals,
  loadPitchPage,
  readPitch,
  readPitchPage,
  saveDeal,
  setPitchLive,
  type DealRedis,
} from '../lib/sponsors/dealStore'
import {
  DEAL_LIMITS,
  dealsDue,
  parseDeal,
  parseProspects,
  pitchPath,
  soldOutNote,
  soldOutPackages,
  sponsorEmailDraft,
  stageSummary,
  type Deal,
  type DealInput,
} from '../lib/sponsors/deals'

const INPUT: DealInput = {
  company: 'Acme Drills',
  website: 'https://acme.test/',
  prize: 'water-ice',
  packageId: 'partner',
  stage: 'prospect',
  pitch: 'You drill in hard ground.',
  notes: 'SECRET notes',
  contact: 'SECRET contact',
  nextStep: 'SECRET step',
  nextStepDate: '',
}

function fakeRedis(): DealRedis {
  const data = new Map<string, Map<string, any>>()
  const hash = (key: string) => data.get(key) ?? data.set(key, new Map()).get(key)!
  const copy = (value: any) => (value === undefined ? null : JSON.parse(JSON.stringify(value)))
  return {
    hgetall: async (key) => copy(Object.fromEntries(hash(key))),
    hget: async (key, field) => copy(hash(key).get(field)),
    hset: async (key, values) => {
      Object.entries(values).forEach(([field, value]) => hash(key).set(field, copy(value)))
    },
    hdel: async (key, ...fields) => fields.forEach((field) => hash(key).delete(field)),
    hincrby: async (key, field, by) => {
      hash(key).set(field, (hash(key).get(field) ?? 0) + by)
      return hash(key).get(field)
    },
    // Does what SWAP_DEAL_SCRIPT does.
    eval: async (_script, [key], [id, version, next]) => {
      const current = hash(key).get(id)
      if (!current || current.updatedAt !== Number(version)) return 0
      if (next) hash(key).set(id, JSON.parse(next))
      else hash(key).delete(id)
      return 1
    },
  }
}

const rejects = async (work: Promise<unknown>, message: RegExp) => {
  const error = await work.then(
    () => null,
    (reason: Error) => reason
  )
  expect(error?.message ?? 'no error').to.match(message)
}

describe('sponsor deals', () => {
  it('accepts a good deal and drops fields it does not know', () => {
    const result = parseDeal({ ...INPUT, website: 'acme.test', pitchToken: 'x', id: 'y' })
    expect(result).to.deep.equal({ deal: INPUT })
  })

  it('rejects bad input with a reason', () => {
    const bad: [object, RegExp][] = [
      [{ company: '  ' }, /company name/],
      [{ website: 'javascript:alert(1)' }, /website/],
      [{ prize: 'mars' }, /prize/],
      [{ packageId: 'gold' }, /sponsorship/],
      [{ stage: 'maybe' }, /stage/],
      [{ nextStepDate: '2027-02-30' }, /date/],
      [{ pitch: 'x'.repeat(1201) }, /1200/],
      [{ notes: 5 }, /notes/],
    ]
    for (const [change, message] of bad) {
      const result = parseDeal({ ...INPUT, ...change })
      expect('error' in result ? result.error : 'accepted').to.match(message)
    }
    expect(parseDeal(null)).to.have.property('error')
  })

  it('keeps research out of the pitch when importing', () => {
    const { deals, errors } = parseProspects([
      {
        name: 'Acme Drills',
        url: 'https://acme.test',
        prize: 'Water Ice',
        package: 'Prize partner $25k',
        whyNow: 'New moon unit',
        conflict: 'Supplies a competitor',
        evidence: ['https://a.test'],
      },
      { name: 'ACME  drills', prize: 'Water Ice', package: 'Title $75k' },
      { name: 'No Prize Inc', package: 'Supporter $10k' },
    ])
    expect(deals).to.have.length(1)
    expect(deals[0]).to.include({ prize: 'water-ice', packageId: 'partner', pitch: '' })
    expect(deals[0].notes).to.contain('Check first: Supplies a competitor')
    expect(errors).to.have.length(2)
    expect(parseProspects({}).errors).to.have.length(1)
  })

  it('says when imported notes were cut, and never cuts through an emoji', () => {
    const row = (whyNow: string) => ({
      name: 'Acme Drills',
      prize: 'Water Ice',
      package: 'partner',
      whyNow,
    })
    const prefix = 'Why now: '.length
    const long = parseProspects([row('x'.repeat(DEAL_LIMITS.notes))])
    expect(long.deals[0].notes).to.have.length(DEAL_LIMITS.notes)
    expect(long.errors).to.deep.equal(['Acme Drills: notes were cut to 6,000 characters.'])

    // The emoji's two halves sit on either side of the limit.
    const split = parseProspects([row(`${'x'.repeat(DEAL_LIMITS.notes - prefix - 1)}😀 more`)])
    expect(split.deals[0].notes).to.have.length(DEAL_LIMITS.notes - 1)
    expect(split.deals[0].notes.endsWith('x')).to.equal(true)
    expect(split.errors).to.have.length(1)

    expect(parseProspects([row('Short')]).errors).to.deep.equal([])
  })

  it('adds up stages and finds what is due', () => {
    const deals = [
      { ...INPUT, stage: 'won' as const, packageId: 'title' as const, nextStepDate: '2026-01-01' },
      { ...INPUT, nextStepDate: '2026-12-28' },
      { ...INPUT, nextStepDate: '2026-12-29' },
      INPUT,
    ]
    expect(stageSummary(deals).find((item) => item.stage === 'won')).to.deep.include({
      count: 1,
      usd: 75_000,
    })
    expect(dealsDue(deals, '2026-12-28')).to.have.length(1)
  })

  it('warns when the one title spot on a prize is gone', () => {
    const deal = (id: string, change: Partial<Deal>): Deal => ({
      ...INPUT,
      id,
      createdAt: 1,
      updatedAt: 1,
      packageId: 'title',
      ...change,
    })
    const open = deal('a', {})
    expect(soldOutNote(open, [open, deal('b', { stage: 'won' })])).to.contain('no title sponsor')
    expect(soldOutNote(open, [open, deal('b', { stage: 'won', prize: 'touchdown' })])).to.equal(
      null
    )
  })

  it('warns when a deal is signed beyond the spots, and lists what is sold out', () => {
    const deal = (id: string, change: Partial<Deal>): Deal => ({
      ...INPUT,
      id,
      createdAt: 1,
      updatedAt: 1,
      stage: 'won',
      ...change,
    })
    const title = [deal('a', { packageId: 'title' }), deal('b', { packageId: 'title' })]
    expect(soldOutNote(title[0], title)).to.contain('goes over the limit')
    expect(soldOutNote(title[0], [title[0]])).to.equal(null)
    expect(soldOutNote({ ...title[1], stage: 'lost' }, title)).to.equal(null)

    const partners = ['c', 'd', 'e', 'f'].map((id) => deal(id, {}))
    expect(soldOutPackages('water-ice', partners.slice(1))).to.deep.equal([])
    expect(soldOutPackages('water-ice', [...title, ...partners])).to.deep.equal([
      'title',
      'partner',
    ])
    expect(soldOutPackages('touchdown', [...title, ...partners])).to.deep.equal([])
    // Supporter has no limit.
    const supporters = ['g', 'h', 'i', 'j', 'k'].map((id) => deal(id, { packageId: 'supporter' }))
    expect(soldOutPackages('water-ice', supporters)).to.deep.equal([])
  })

  it('drafts an email without private notes', () => {
    const draft = sponsorEmailDraft(INPUT, 'https://m.test/p')
    expect(draft).to.contain('$25,000')
    expect(draft).to.contain('https://m.test/p')
    expect(draft).not.to.contain('SECRET')
    expect(draft).to.contain('MoonDAO runs Water Ice')
    expect(draft).not.to.contain('in preparation')
  })

  it('says in the email when the prize has not opened', () => {
    const draft = sponsorEmailDraft({ ...INPUT, prize: 'night-shift' }, null)
    expect(draft).to.contain('MoonDAO is preparing Night Shift')
    expect(draft).not.to.contain('MoonDAO runs')
    expect(draft).to.contain('This prize is in preparation. Its rules may change until it opens.')
  })
})

describe('sponsor deal storage', () => {
  it('shows a pitch page only while it is on, and only the public parts', async () => {
    const redis = fakeRedis()
    const deal = await saveDeal(redis, INPUT)
    const { pitchToken } = await setPitchLive(redis, deal.id, true)
    const pitch = await readPitch(redis, pitchToken)
    expect(pitch).to.deep.equal({
      company: 'Acme Drills',
      prize: 'water-ice',
      packageId: 'partner',
      pitch: 'You drill in hard ground.',
    })
    expect(JSON.stringify(pitch)).not.to.contain('SECRET')

    expect(await countPitchView(redis, pitchToken)).to.equal(true)
    expect((await listDeals(redis))[0].views).to.equal(1)

    await setPitchLive(redis, deal.id, false)
    expect(await readPitch(redis, pitchToken)).to.equal(null)
    expect(await countPitchView(redis, pitchToken)).to.equal(false)
    const again = await setPitchLive(redis, deal.id, true)
    expect(again.pitchToken).not.to.equal(pitchToken)
  })

  it('never leaves a live page without a pitch', async () => {
    const redis = fakeRedis()
    const empty = await saveDeal(redis, { ...INPUT, pitch: '' })
    await rejects(setPitchLive(redis, empty.id, true), /Write the pitch/)

    const deal = await saveDeal(redis, INPUT)
    const live = await setPitchLive(redis, deal.id, true)
    await rejects(
      saveDeal(redis, { ...INPUT, pitch: '' }, { id: live.id, seenUpdatedAt: live.updatedAt }),
      /Turn off the pitch page/
    )
  })

  it('refuses to overwrite someone else’s change', async () => {
    const redis = fakeRedis()
    const deal = await saveDeal(redis, INPUT)
    const seen = { id: deal.id, seenUpdatedAt: deal.updatedAt }
    await saveDeal(redis, { ...INPUT, stage: 'contacted' }, seen)
    await rejects(saveDeal(redis, { ...INPUT, stage: 'lost' }, seen), /Someone else/)
    expect((await listDeals(redis))[0].stage).to.equal('contacted')
  })

  it('lets only one of two saves at the same moment through', async () => {
    const redis = fakeRedis()
    const deal = await saveDeal(redis, INPUT)
    const seen = { id: deal.id, seenUpdatedAt: deal.updatedAt }
    const results = await Promise.allSettled([
      saveDeal(redis, { ...INPUT, stage: 'contacted' }, seen),
      saveDeal(redis, { ...INPUT, stage: 'call' }, seen),
    ])
    expect(results.map((result) => result.status).sort()).to.deep.equal(['fulfilled', 'rejected'])
  })

  it('does not bring a deleted deal back or revive a link that was turned off', async () => {
    const redis = fakeRedis()
    const deal = await saveDeal(redis, INPUT)
    const live = await setPitchLive(redis, deal.id, true)
    const seen = { id: live.id, seenUpdatedAt: live.updatedAt }
    await Promise.allSettled([saveDeal(redis, INPUT, seen), setPitchLive(redis, live.id, false)])
    const [now] = await listDeals(redis)
    expect(Boolean(now.pitchToken)).to.equal(Boolean(await readPitch(redis, live.pitchToken)))

    const version = { id: now.id, seenUpdatedAt: now.updatedAt }
    const [removed, saved] = await Promise.allSettled([
      deleteDeal(redis, now.id, now.updatedAt),
      saveDeal(redis, INPUT, version),
    ])
    expect(removed.status).not.to.equal(saved.status)
    expect(await listDeals(redis)).to.have.length(removed.status === 'fulfilled' ? 0 : 1)
  })

  it('keeps the link when a live deal is edited, and removes it on delete', async () => {
    const redis = fakeRedis()
    const deal = await saveDeal(redis, INPUT)
    const live = await setPitchLive(redis, deal.id, true)
    const edited = await saveDeal(
      redis,
      { ...INPUT, pitch: 'Updated.' },
      { id: live.id, seenUpdatedAt: live.updatedAt }
    )
    expect((await readPitch(redis, live.pitchToken))?.pitch).to.equal('Updated.')
    await deleteDeal(redis, live.id, edited.updatedAt)
    expect(await readPitch(redis, live.pitchToken)).to.equal(null)
    expect(await listDeals(redis)).to.have.length(0)
  })

  it('refuses to delete or publish a version the operator has not seen', async () => {
    const redis = fakeRedis()
    const seen = await saveDeal(redis, INPUT)
    const theirs = await saveDeal(
      redis,
      { ...INPUT, notes: 'Signed today' },
      { id: seen.id, seenUpdatedAt: seen.updatedAt }
    )
    await rejects(deleteDeal(redis, seen.id, seen.updatedAt), /Someone else changed/)
    await rejects(setPitchLive(redis, seen.id, true, seen.updatedAt), /Someone else changed/)
    expect(await listDeals(redis)).to.have.length(1)
    expect((await listDeals(redis))[0]).to.include({ notes: 'Signed today' })
    expect((await listDeals(redis))[0].pitchToken).to.equal(undefined)

    const live = await setPitchLive(redis, seen.id, true, theirs.updatedAt)
    // Turning a page off works from an old screen too.
    await setPitchLive(redis, seen.id, false, seen.updatedAt)
    expect(await readPitch(redis, live.pitchToken)).to.equal(null)
    await deleteDeal(redis, seen.id, (await listDeals(redis))[0].updatedAt)
    expect(await listDeals(redis)).to.have.length(0)
  })

  it('tells a pitch page which levels are taken, and nothing else about other deals', async () => {
    const redis = fakeRedis()
    const deal = await saveDeal(redis, { ...INPUT, packageId: 'title' })
    const { pitchToken } = await setPitchLive(redis, deal.id, true)
    await saveDeal(redis, { ...INPUT, company: 'Open Co', packageId: 'title' })
    await saveDeal(redis, {
      ...INPUT,
      company: 'Elsewhere',
      packageId: 'title',
      prize: 'touchdown',
    })
    expect((await readPitchPage(redis, pitchToken))?.taken).to.deep.equal([])

    await saveDeal(redis, { ...INPUT, company: 'Rival Rigs', packageId: 'title', stage: 'won' })
    const page = await readPitchPage(redis, pitchToken)
    expect(page).to.deep.equal({
      pitch: {
        company: 'Acme Drills',
        prize: 'water-ice',
        packageId: 'title',
        pitch: 'You drill in hard ground.',
      },
      taken: ['title'],
    })
    expect(JSON.stringify(page)).not.to.match(/SECRET|Rival|Open Co|Elsewhere/)
    expect(await readPitchPage(redis, 'a'.repeat(32))).to.equal(null)
  })

  it('does not count a company’s own signed deal against its page', async () => {
    const redis = fakeRedis()
    const deal = await saveDeal(redis, { ...INPUT, packageId: 'title', stage: 'won' })
    const { pitchToken } = await setPitchLive(redis, deal.id, true)
    expect((await readPitchPage(redis, pitchToken))?.taken).to.deep.equal([])
  })

  it('reports a storage failure without logging the link', async () => {
    const token = 'k'.repeat(32)
    const redis = fakeRedis()
    redis.hget = async (_key, field) => {
      throw new Error(`command was: ["hget", "tokens", "${field}"]`)
    }
    const logged: unknown[][] = []
    const error = console.error
    console.error = (...args: unknown[]) => logged.push(args)
    try {
      expect(await loadPitchPage(token, redis)).to.deep.equal({ page: null, failed: true })
    } finally {
      console.error = error
    }
    expect(logged).to.deep.equal([['[partnerships/for] storage request failed:', 'Error']])

    expect(await loadPitchPage(token, fakeRedis())).to.deep.equal({ page: null, failed: false })
    expect(await loadPitchPage(token, null)).to.deep.equal({ page: null, failed: false })
  })

  it('leaves companies already in the pipeline alone on import', async () => {
    const redis = fakeRedis()
    await saveDeal(redis, { ...INPUT, stage: 'call' })
    const result = await importDeals(redis, [
      { ...INPUT, company: 'ACME drills' },
      { ...INPUT, company: 'New Co' },
    ])
    expect(result).to.deep.equal({ added: 1, skipped: 1 })
    expect((await listDeals(redis)).map((deal) => deal.stage)).to.deep.equal(['call', 'prospect'])
  })

  it('turns away anything that is not a link we made', async () => {
    const redis = fakeRedis()
    for (const bad of ['', 'x', '../deals', 'a'.repeat(33), undefined, ['a'.repeat(32)]]) {
      expect(await readPitch(redis, bad)).to.equal(null)
    }
  })
})

describe('pitch page address', () => {
  const TOKEN = 'T'.repeat(32)
  const scope = globalThis as { window?: unknown; document?: unknown }
  const before = { window: scope.window, document: scope.document }

  afterEach(() => {
    resetAttributionForTests()
    scope.window = before.window
    scope.document = before.document
  })

  // Enough of a browser for attribution and the onramp breadcrumb, with analytics allowed.
  function browserAt(pathname: string, search = '') {
    const stored = new Map<string, string>([['cookie_consent', 'true']])
    const cookies: string[] = []
    const document = {
      referrer: '',
      get cookie() {
        return ''
      },
      set cookie(value: string) {
        cookies.push(value)
      },
    }
    scope.document = document
    scope.window = {
      document,
      location: { pathname, search, origin: 'https://moondao.com', protocol: 'https:' },
      localStorage: {
        getItem: (key: string) => stored.get(key) ?? null,
        setItem: (key: string, value: string) => void stored.set(key, value),
        removeItem: (key: string) => void stored.delete(key),
      },
    }
    return { stored, cookies }
  }

  it('is untracked by its route and by what is in the address bar', () => {
    const address = pitchPath(TOKEN)
    expect(isUntrackedPath('/partnerships/for/[token]', address)).to.equal(true)
    // A storage error and a mangled link render other routes at the same address.
    expect(isUntrackedPath('/_error', `${address}?utm_source=mail`)).to.equal(true)
    expect(isUntrackedPath('/404', `${address}.`)).to.equal(true)
    expect(isUntrackedAddress(`/en${address}`)).to.equal(true)
    expect(isUntrackedAddress(address.replace('/partnerships', '/Partnerships'))).to.equal(true)

    expect(isUntrackedPath('/404', '/404')).to.equal(false)
    expect(isUntrackedPath('/partnerships/[prize]', '/partnerships/touchdown')).to.equal(false)
    expect(isUntrackedPath('/', `/?next=${address}`)).to.equal(false)
    expect(isUntrackedPath('/partnerships')).to.equal(false)
  })

  it('is not saved for analytics when the link carries a campaign tag', () => {
    const tracked = browserAt('/partnerships/touchdown', '?fbclid=abc&utm_source=mail')
    applyConsentToAttribution(true)
    expect(tracked.stored.get(ATTRIBUTION_STORAGE_KEY)).to.contain('/partnerships/touchdown')
    expect(tracked.cookies).to.have.length(1)

    resetAttributionForTests()
    const pitch = browserAt(pitchPath(TOKEN), '?fbclid=abc&utm_source=mail')
    applyConsentToAttribution(true)
    expect([...pitch.stored.keys()]).to.deep.equal(['cookie_consent'])
    expect(pitch.cookies).to.deep.equal([])
  })

  it('is not saved as the place to return to after a card payment', () => {
    const tracked = browserAt('/join')
    setOnrampReturn()
    expect(tracked.stored.get('moondao.onrampReturn')).to.contain('/join')

    const pitch = browserAt(pitchPath(TOKEN))
    setOnrampReturn()
    expect(JSON.stringify([...pitch.stored])).not.to.contain(TOKEN)
  })
})
