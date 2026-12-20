import {
  type IdentifiedContribution,
  authorKeys,
  computeContributorStandings,
  computeStandings,
  eligibleCards,
  inMatchupWindow,
  MAX_PICKS_PER_ENTRY_PER_DAY,
  type MatchupStats,
  pairKey,
  picksPerEntry,
  pickPair,
  reviseIds,
  selectMatchupPair,
  toMatchupCard,
  gateOutcome,
  voterGate,
} from '@/lib/contributions/matchups'
import { communityRewardPool } from '@/lib/contributions/rewardPool'

function row(overrides: Partial<IdentifiedContribution> = {}): IdentifiedContribution {
  const description = overrides.description || 'Built a thing'
  return {
    id: `chain:${description}`,
    key: `chain:${description}`,
    source: 'onchain',
    cycleId: 20264,
    wallet: '0x1111111111111111111111111111111111111111',
    name: 'Ada',
    title: 'A thing',
    description,
    area: 'technical',
    links: [],
    createdAt: 1793891393,
    ...overrides,
  }
}

// Standings stats where every judged entry has enough distinct voters.
function judgedBy(stats: MatchupStats, voters = 3) {
  return {
    ...stats,
    voters: Object.fromEntries(Object.keys(stats.matchups).map((id) => [id, voters])),
  }
}

describe('contribution matchups', () => {
  it('turns an entry into a card with its title, area label and date', () => {
    const card = toMatchupCard(
      row({ links: ['https://a.org/1', 'https://a.org/2'], area: 'community' })
    )
    expect(card.title).to.equal('A thing')
    expect(card.areas).to.deep.equal(['Community Growth & Engagement'])
    expect(card.links).to.have.length(2)
    expect(card.submittedAt).to.equal('2026-11-05T15:09:53.000Z')
  })

  it('hides author identity on cards', () => {
    const card = toMatchupCard(row()) as Record<string, unknown>
    expect(card).to.not.have.property('name')
    expect(card).to.not.have.property('wallet')
  })

  it('dedupes the pool and drops the voter’s own work', () => {
    const own = row({ description: 'mine' })
    const other = row({
      description: 'theirs',
      wallet: '0x2222222222222222222222222222222222222222',
    })
    const cards = eligibleCards([own, other, other], {
      excludeWallet: '0x1111111111111111111111111111111111111111',
    })
    expect(cards.map((c) => c.description)).to.deep.equal(['theirs'])
  })

  it('pairs least-compared contributions and avoids pairs already judged', () => {
    const cards = ['a', 'b', 'c', 'd'].map((d) => toMatchupCard(row({ description: d })))
    const [a, b, c] = cards
    const counts = { [a.id]: 0, [b.id]: 1, [c.id]: 1 }
    const pair = pickPair(cards.slice(0, 3), counts, new Set(), () => 0.9)!
    expect(pair.map((p) => p.id)).to.include(a.id)

    const judged = new Set([pairKey(a.id, b.id), pairKey(a.id, c.id)])
    const next = pickPair(cards.slice(0, 3), counts, judged, () => 0.9)!
    expect(next.map((p) => p.id).sort()).to.deep.equal([b.id, c.id].sort())

    expect(pickPair(cards.slice(0, 1), {})).to.equal(null)
  })

  it('never pairs two entries by the same person', () => {
    const a1 = row({ description: 'episode 1' })
    const a2 = row({ description: 'episode 2' })
    const a3 = row({ description: 'episode 3' })
    const b = row({
      description: 'other work',
      wallet: '0x2222222222222222222222222222222222222222',
    })
    const pool = [a1, a2, a3, b]
    const cards = eligibleCards(pool)
    const authors = authorKeys(pool)
    for (let i = 0; i < 20; i++) {
      const pair = pickPair(cards, {}, new Set(), Math.random, authors)!
      expect(pair.map((c) => c.id)).to.include(b.id)
    }
    // Even after every cross-author pair is judged, same-author pairs stay out.
    const judged = new Set([a1, a2, a3].map((a) => pairKey(a.id, b.id)))
    const again = pickPair(cards, {}, judged, Math.random, authors)!
    expect(again.map((c) => c.id)).to.include(b.id)
    // One person's entries alone can't be compared.
    expect(pickPair(eligibleCards([a1, a2]), {}, new Set(), Math.random, authorKeys([a1, a2]))).to
      .be.null
  })

  it('keeps the pair on screen out when another pair is free', () => {
    const cards = ['a', 'b', 'c', 'd'].map((d) => toMatchupCard(row({ description: d })))
    const [a, b, c, d] = cards
    const pair = selectMatchupPair(cards, {}, new Set(), [a.id, b.id], () => 0.9)!
    expect(pair.map((p) => p.id).sort()).to.deep.equal([c.id, d.id].sort())
  })

  it('still deals a pair when the cards on screen were the only disjoint ones', () => {
    const cards = ['a', 'b', 'c'].map((d) => toMatchupCard(row({ description: d })))
    const [a, b, c] = cards
    // Dropping both on-screen cards leaves one, which cannot be paired.
    expect(
      pickPair(
        cards.filter((card) => card.id !== a.id && card.id !== b.id),
        {}
      )
    ).to.equal(null)
    const pair = selectMatchupPair(cards, {}, new Set(), [a.id, b.id], () => 0.9)!
    expect(pair.map((p) => p.id)).to.include(c.id)
    expect(pairKey(pair[0].id, pair[1].id)).to.not.equal(pairKey(a.id, b.id))
  })

  it('pairs the other entry by the same person with the one still to be judged', () => {
    const a1 = row({ description: 'episode 1' })
    const a2 = row({ description: 'episode 2' })
    const b = row({
      description: 'other work',
      wallet: '0x2222222222222222222222222222222222222222',
    })
    const pool = [a1, a2, b]
    const pair = selectMatchupPair(
      eligibleCards(pool),
      {},
      new Set(),
      [a1.id, b.id],
      () => 0.9,
      authorKeys(pool)
    )!
    expect(pair.map((p) => p.id).sort()).to.deep.equal([a2.id, b.id].sort())
  })

  it('does not deal the pair still on screen when it is the only one', () => {
    const cards = ['a', 'b'].map((d) => toMatchupCard(row({ description: d })))
    expect(selectMatchupPair(cards, {}, new Set(), [cards[0].id, cards[1].id], () => 0.9)).to.equal(
      null
    )
  })

  it('counts a voter’s recent picks per entry from their pair keys', () => {
    expect(
      picksPerEntry(['chain:1|chain:2', 'chain:1|archive:3', 'chain:1|chain:2'])
    ).to.deep.equal({
      'chain:1': 3,
      'chain:2': 2,
      'archive:3': 1,
    })
  })

  it('stops dealing a new entry to a voter who judged it 3 times in the last day', () => {
    const cards = ['fresh', 'a', 'b', 'c', 'd'].map((d) => toMatchupCard(row({ description: d })))
    const fresh = cards[0]
    const counts = Object.fromEntries(cards.slice(1).map((c) => [c.id, 19]))
    // Least-compared first: with no cap, the new entry is in every pair.
    for (let i = 0; i < 10; i++) {
      const pair = selectMatchupPair(cards, counts, new Set(), [], Math.random)!
      expect(pair.map((p) => p.id)).to.include(fresh.id)
    }
    const capped = { [fresh.id]: MAX_PICKS_PER_ENTRY_PER_DAY }
    for (let i = 0; i < 20; i++) {
      const pair = selectMatchupPair(cards, counts, new Set(), [], Math.random, {}, capped)!
      expect(pair.map((p) => p.id)).to.not.include(fresh.id)
    }
  })

  it('counts the pair on screen toward the cap', () => {
    const cards = ['fresh', 'a', 'b', 'c', 'd'].map((d) => toMatchupCard(row({ description: d })))
    const [fresh, a] = cards
    const counts = Object.fromEntries(cards.slice(1).map((c) => [c.id, 19]))
    const recent = { [fresh.id]: MAX_PICKS_PER_ENTRY_PER_DAY - 1 }
    for (let i = 0; i < 20; i++) {
      const pair = selectMatchupPair(
        cards,
        counts,
        new Set(),
        [fresh.id, a.id],
        Math.random,
        {},
        recent
      )!
      expect(pair.map((p) => p.id)).to.not.include(fresh.id)
    }
  })

  it('lifts the cap rather than deal nothing', () => {
    const cards = ['a', 'b', 'c'].map((d) => toMatchupCard(row({ description: d })))
    const recent = Object.fromEntries(cards.map((c) => [c.id, MAX_PICKS_PER_ENTRY_PER_DAY]))
    expect(selectMatchupPair(cards, {}, new Set(), [], Math.random, {}, recent)).to.not.equal(null)
  })

  it('leaves an entry unranked until enough different people have judged it', () => {
    const cards = ['solo', 'a', 'b', 'c'].map((d) => toMatchupCard(row({ description: d })))
    const [solo] = cards
    const stats: MatchupStats = { wins: { [solo.id]: 19 }, matchups: {} }
    for (const c of cards) stats.matchups[c.id] = 19
    const oneJudge = computeStandings(cards, {
      ...judgedBy(stats),
      voters: { ...judgedBy(stats).voters, [solo.id]: 1 },
    })
    const soloRow = oneJudge.find((s) => s.card.id === solo.id)!
    expect(soloRow.status).to.equal('needs-votes')
    expect(soloRow.share).to.equal(null)
    expect(soloRow.voters).to.equal(1)
    const three = computeStandings(cards, judgedBy(stats))
    expect(three.find((s) => s.card.id === solo.id)!.status).to.equal('paid')
  })

  it('keys authors by wallet, or by name when there is no wallet', () => {
    const keys = authorKeys([
      row({ description: 'x', wallet: '0xABCDEF0000000000000000000000000000000001' }),
      row({ description: 'y', wallet: '', name: ' Ada ' }),
      row({ description: 'z', wallet: '', name: '' }),
    ])
    expect(keys).to.deep.equal({
      'chain:x': '0xabcdef0000000000000000000000000000000001',
      'chain:y': 'name:ada',
    })
  })

  it('matches the spec example: squared win rates with the bottom quarter cut', () => {
    const cards = ['w90', 'w60', 'w45', 'w30', 'new'].map((d) =>
      toMatchupCard(row({ description: d }))
    )
    const [c90, c60, c45, c30, fresh] = cards
    const standings = computeStandings(
      cards,
      judgedBy({
        wins: { [c90.id]: 18, [c60.id]: 12, [c45.id]: 9, [c30.id]: 6, [fresh.id]: 2 },
        matchups: { [c90.id]: 20, [c60.id]: 20, [c45.id]: 20, [c30.id]: 20, [fresh.id]: 2 },
      })
    )
    const byDesc = Object.fromEntries(standings.map((s) => [s.card.description, s]))
    expect(Math.round(byDesc.w90.share! * 100)).to.equal(59)
    expect(Math.round(byDesc.w60.share! * 100)).to.equal(26)
    expect(Math.round(byDesc.w45.share! * 100)).to.equal(15)
    expect(byDesc.w30.status).to.equal('cut')
    expect(byDesc.new.status).to.equal('needs-votes')
    expect(byDesc.w90.flags).to.equal(0)
    expect(standings.map((s) => s.card.description)).to.deep.equal([
      'w90',
      'w60',
      'w45',
      'w30',
      'new',
    ])
  })

  it('pays everyone tied at the cutoff line', () => {
    const cards = ['a', 'b', 'c', 'd'].map((d) => toMatchupCard(row({ description: d })))
    const wins: Record<string, number> = {}
    const matchups: Record<string, number> = {}
    cards.forEach((c, i) => {
      wins[c.id] = i === 0 ? 8 : 5
      matchups[c.id] = 10
    })
    const standings = computeStandings(
      cards,
      judgedBy({
        wins,
        matchups,
        flags: { [cards[1].id]: 2 },
      })
    )
    expect(standings.every((s) => s.status === 'paid')).to.equal(true)
    // Flags are reported but don't change scores.
    const flaggedRow = standings.find((s) => s.card.id === cards[1].id)!
    expect(flaggedRow.flags).to.equal(2)
    expect(flaggedRow.share).to.equal(standings.find((s) => s.card.id === cards[2].id)!.share)
  })

  it('ranks people so one strong entry beats many weak ones', () => {
    const A = '0x1111111111111111111111111111111111111111'
    const B = '0x2222222222222222222222222222222222222222'
    // Ada: ten weak entries (20% win rate). Bo: one strong entry (90%).
    const weak = Array.from({ length: 10 }, (_, i) => row({ description: `town hall ${i}` }))
    const strong = row({ description: 'shipped the thing', wallet: B, name: 'Bo' })
    // Filler from other people that never wins, so it takes the bottom-quarter cut.
    const filler = Array.from({ length: 4 }, (_, i) =>
      row({ description: `filler ${i}`, wallet: `0x${String(i + 3).repeat(40)}` })
    )
    const pool = [...weak, strong, ...filler]
    const stats = { wins: {} as Record<string, number>, matchups: {} as Record<string, number> }
    for (const c of pool) stats.matchups[c.id] = 10
    for (const c of weak) stats.wins[c.id] = 2
    stats.wins[strong.id] = 9

    const people = computeContributorStandings(
      computeStandings(eligibleCards(pool), judgedBy(stats)),
      authorKeys(pool)
    )
    expect(people[0].key).to.equal(B)
    expect(people[0].score).to.be.closeTo(0.81, 1e-9)
    const ada = people.find((p) => p.key === A)!
    expect(ada.entries).to.have.length(10)
    // 0.04 * (1 + 1/2 + ... + 1/10): far less than ten times one entry.
    expect(ada.score).to.be.closeTo(0.04 * 2.928968, 1e-6)
    expect(people[0].share! + ada.share!).to.be.closeTo(1, 1e-9)
  })

  it('orders a person’s entries best first and leaves unranked people without a share', () => {
    const a1 = row({ description: 'good' })
    const a2 = row({ description: 'great' })
    const a3 = row({ description: 'new' })
    const b = row({
      description: 'unseen',
      wallet: '0x2222222222222222222222222222222222222222',
    })
    const pool = [a1, a2, a3, b]
    const people = computeContributorStandings(
      computeStandings(
        eligibleCards(pool),
        judgedBy({
          wins: { [a1.id]: 3, [a2.id]: 6 },
          matchups: { [a1.id]: 6, [a2.id]: 6, [a3.id]: 1 },
        })
      ),
      authorKeys(pool)
    )
    expect(people[0].entries.map((e) => e.card.description)).to.deep.equal(['great', 'good', 'new'])
    expect(people[0].score).to.be.closeTo(1 + 0.25 / 2, 1e-9)
    expect(people[0].rankedEntries).to.equal(2)
    expect(people[1].share).to.be.null
  })

  it('sizes the Community Circle pool at 10% of the quarter’s USDC pot and MOONEY budget', () => {
    const live = { quarter: 4, year: 2026, budgetUSD: 8500 }
    const q4 = communityRewardPool(20264, live)!
    expect(q4.usd).to.equal(850)
    expect(q4.mooney).to.be.closeTo(1_500_000 * 0.95 ** 16, 1e-6)
    // Closed quarters keep their own pot; unknown quarters have no USDC figure.
    expect(communityRewardPool(20263, live)!.usd).to.equal(2431)
    expect(communityRewardPool(20271, live)!.usd).to.be.null
    expect(communityRewardPool(123, live)).to.be.null
  })

  it('lets only a signed-in Citizen vote', () => {
    const wallet = '0xAbC1111111111111111111111111111111111111'
    expect(voterGate(wallet, 'citizen')).to.deep.equal({ ok: true, voter: wallet.toLowerCase() })
    expect(voterGate(null, 'citizen')).to.include({ ok: false, status: 401, reason: 'sign-in' })
    expect(voterGate(wallet, 'none')).to.include({ ok: false, status: 403, reason: 'not-citizen' })
    expect(voterGate(wallet, 'expired')).to.include({ ok: false, status: 403 })
    // A failed lookup is not "you are not a Citizen".
    expect(voterGate(wallet, 'error')).to.include({ ok: false, status: 503, reason: 'unavailable' })
  })

  it('names the gate outcome for the daily visit tally', () => {
    const wallet = '0xAbCdEf0000000000000000000000000000000001'
    expect(gateOutcome(voterGate(wallet, 'citizen'))).to.equal('allowed')
    expect(gateOutcome(voterGate(null, 'none'))).to.equal('sign-in')
    expect(gateOutcome(voterGate(wallet, 'none'))).to.equal('not-citizen')
    expect(gateOutcome(voterGate(wallet, 'expired'))).to.equal('not-citizen')
    expect(gateOutcome(voterGate(wallet, 'error'))).to.equal('unavailable')
  })

  it('draws matchups from the last 90 days, whatever the quarter', () => {
    const now = Date.UTC(2027, 0, 5)
    const daysAgo = (d: number) => now / 1000 - d * 86400
    const pool = [
      row({ description: 'this quarter', cycleId: 20271, createdAt: daysAgo(2) }),
      row({ description: 'last quarter', cycleId: 20264, createdAt: daysAgo(60) }),
      row({ description: 'too old', cycleId: 20264, createdAt: daysAgo(91) }),
    ]
    expect(inMatchupWindow(pool, now).map((c) => c.description)).to.deep.equal([
      'this quarter',
      'last quarter',
    ])
  })

  it('gives an edited entry a fresh id and leaves untouched ones alone', () => {
    const a = row({ description: 'first draft' })
    const b = row({ description: 'stable' })
    const first = reviseIds([a, b], {})
    expect(first.ids).to.deep.equal({ [a.key]: a.key, [b.key]: b.key })
    expect(Object.keys(first.changed)).to.have.length(2)

    // Same text again: nothing to save, same ids.
    const again = reviseIds([a, b], first.changed)
    expect(again.changed).to.deep.equal({})

    const edited = { ...a, description: 'second draft' }
    const second = reviseIds([edited, b], first.changed)
    expect(second.ids[a.key]).to.equal(`${a.key}@1`)
    expect(second.ids[b.key]).to.equal(b.key)
    expect(Object.keys(second.changed)).to.deep.equal([a.key])

    // A change to the area alone is not a new text.
    const recategorized = { ...edited, area: 'community' }
    const stored = { ...first.changed, ...second.changed }
    expect(reviseIds([recategorized, b], stored).changed).to.deep.equal({})
  })
})
