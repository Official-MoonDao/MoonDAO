import type { ContributionEntry } from '@/lib/contributions/archive'
import { reviewRowToArchive, walletMatchedByName } from '@/lib/contributions/archiveSeed'
import { rowToEntry } from '@/lib/contributions/entries'
import {
  HISTORY_MAX_PAGE_SIZE,
  HISTORY_PAGE_SIZE,
  entryStats,
  formatEntryDate,
  groupByQuarter,
  isLongDescription,
  isPastCycle,
  isWalletAddress,
  paginateEntries,
  parsePageParams,
  payoutParts,
  quarterCodeAt,
  sharedPayout,
  toHistoryEntry,
} from '@/lib/contributions/history'

const WALLET = '0x' + 'ab'.repeat(20)

function entry(over: Partial<ContributionEntry> = {}): ContributionEntry {
  return {
    key: 'archive:20253-a',
    source: 'archive',
    cycleId: 20253,
    wallet: WALLET,
    name: 'ada#1234',
    title: 'Ran the onboarding call',
    description: 'Hosted the call.',
    area: 'community',
    links: [],
    createdAt: 1758000000,
    ...over,
  }
}

const at = (iso: string) => Math.floor(new Date(iso).getTime() / 1000)

describe('contributions history', () => {
  it('accepts only a full wallet address', () => {
    expect(isWalletAddress(WALLET)).to.equal(true)
    expect(isWalletAddress(WALLET.toUpperCase().replace('0X', '0x'))).to.equal(true)
    // An empty wallet would match every row, including archive rows with none.
    expect(isWalletAddress('')).to.equal(false)
    expect(isWalletAddress(undefined)).to.equal(false)
    expect(isWalletAddress('ada#1234')).to.equal(false)
    expect(isWalletAddress(WALLET.slice(0, 20))).to.equal(false)
    expect(isWalletAddress([WALLET])).to.equal(false)
  })

  it('clamps page params', () => {
    expect(parsePageParams({})).to.deep.equal({ offset: 0, limit: HISTORY_PAGE_SIZE })
    expect(parsePageParams({ offset: '40', limit: '10' })).to.deep.equal({ offset: 40, limit: 10 })
    expect(parsePageParams({ offset: '-5', limit: '100000' })).to.deep.equal({
      offset: 0,
      limit: HISTORY_MAX_PAGE_SIZE,
    })
    expect(parsePageParams({ offset: 'x', limit: '0' })).to.deep.equal({
      offset: 0,
      limit: HISTORY_PAGE_SIZE,
    })
    expect(parsePageParams({ offset: ['20', '99'], limit: ['5'] })).to.deep.equal({
      offset: 20,
      limit: 5,
    })
  })

  it('pages a list and leaves the wallet and given name out', () => {
    const all = [1, 2, 3, 4, 5].map((n) => entry({ key: `archive:${n}` }))
    const first = paginateEntries(all, 0, 2)
    expect(first.entries.map((e) => e.key)).to.deep.equal(['archive:1', 'archive:2'])
    expect(first.total).to.equal(5)
    expect(first.nextOffset).to.equal(2)
    expect(first.entries[0]).to.not.have.property('wallet')
    expect(first.entries[0]).to.not.have.property('name')

    const last = paginateEntries(all, 4, 2)
    expect(last.entries.map((e) => e.key)).to.deep.equal(['archive:5'])
    expect(last.nextOffset).to.equal(null)

    expect(paginateEntries(all, 10, 2)).to.deep.equal({ entries: [], total: 5, nextOffset: null })
    expect(paginateEntries([], 0, 20)).to.deep.equal({ entries: [], total: 0, nextOffset: null })
  })

  it('groups by quarter, newest quarter first, keeping entry order', () => {
    const groups = groupByQuarter(
      [
        entry({ key: 'a', cycleId: 20264 }),
        entry({ key: 'b', cycleId: 20253 }),
        entry({ key: 'c', cycleId: 20264 }),
        entry({ key: 'd', cycleId: 20214 }),
      ].map(toHistoryEntry)
    )
    expect(groups.map((g) => g.label)).to.deep.equal(['Q4 2026', 'Q3 2025', 'Q4 2021'])
    expect(groups[0].entries.map((e) => e.key)).to.deep.equal(['a', 'c'])
    expect(groupByQuarter([])).to.deep.equal([])
  })

  it('knows which cycles are over', () => {
    expect(quarterCodeAt(at('2026-12-05T00:00:00Z'))).to.equal(20264)
    expect(quarterCodeAt(at('2026-01-01T00:00:00Z'))).to.equal(20261)
    const now = at('2026-12-05T00:00:00Z')
    expect(isPastCycle(20263, now)).to.equal(true)
    expect(isPastCycle(20264, now)).to.equal(false)
    expect(isPastCycle(20271, now)).to.equal(false)
  })

  it('formats dates in UTC', () => {
    expect(formatEntryDate(at('2023-03-31T12:00:00Z'))).to.equal('Mar 31, 2023')
    expect(formatEntryDate(at('2026-01-01T00:30:00Z'))).to.equal('Jan 1, 2026')
    expect(formatEntryDate(0)).to.equal('')
  })

  it('formats what a result paid', () => {
    expect(
      payoutParts({
        sharePct: 8.128931,
        reward: { reward_mooney: 56496.06918, reward_usd: 190.2169811 },
      })
    ).to.deep.equal(['8.13% of the pool', '$190.22', '56,496 MOONEY'])
    expect(
      payoutParts({ sharePct: 9.24, reward: { reward_eth: 0.225864, reward_vmooney: 112888.83 } })
    ).to.deep.equal(['9.24% of the pool', '0.2259 ETH', '112,889 vMOONEY'])
    expect(payoutParts({ reward: { reward_usdc: 50 } })).to.deep.equal(['50 USDC'])
    expect(payoutParts({ sharePct: 0, reward: { reward_usd: 0 } })).to.deep.equal([])
    expect(payoutParts(undefined)).to.deep.equal([])
  })

  it('shows a per-person payout once per quarter, not on every row', () => {
    const result = { sharePct: 5, reward: { reward_usd: 100 } }
    const same = [entry({ key: 'a', result }), entry({ key: 'b', result })].map(toHistoryEntry)
    expect(sharedPayout(same)).to.deep.equal(['5% of the pool', '$100.00'])

    // One row carrying the person's result among rows without still counts once.
    const partial = [entry({ key: 'a', result }), entry({ key: 'b' })].map(toHistoryEntry)
    expect(sharedPayout(partial)).to.deep.equal(['5% of the pool', '$100.00'])

    // Results recorded per entry differ, so they stay on the rows.
    const perEntry = [
      entry({ key: 'a', result }),
      entry({ key: 'b', result: { sharePct: 2 } }),
    ].map(toHistoryEntry)
    expect(sharedPayout(perEntry)).to.equal(null)
    expect(entryStats(perEntry[1], { showPayout: true })).to.deep.equal([
      { label: 'Paid', value: '2% of the pool' },
    ])
    expect(entryStats(perEntry[1], { showPayout: false })).to.deep.equal([])

    expect(sharedPayout([entry()].map(toHistoryEntry))).to.equal(null)
  })

  it('collapses long descriptions only', () => {
    expect(isLongDescription('Hosted the call.')).to.equal(false)
    expect(isLongDescription('x'.repeat(281))).to.equal(true)
    expect(isLongDescription('a\nb\nc\nd\ne')).to.equal(true)
    expect(isLongDescription('a\nb\nc\nd')).to.equal(false)
  })

  it('reads recorded onchain results into the shared shape', () => {
    const row = {
      id: 3,
      cycleId: 20264,
      author: '0xCD' + 'cd'.repeat(19),
      title: 'Shipped it',
      description: 'Did it.',
      area: 'technical',
      links: '',
      metadata: '',
      origin: 0,
      hidden: 0,
      createdAt: 1795000000,
      updatedAt: 1795000000,
      shareBps: 0,
      reward: '',
    }
    expect(rowToEntry(row)).to.not.have.property('result')
    expect(rowToEntry({ ...row, shareBps: 350, reward: '{"reward_usd": 190.2}' }).result).to.deep.equal(
      { sharePct: 3.5, reward: { reward_usd: 190.2 } }
    )
    expect(rowToEntry({ ...row, shareBps: 125, reward: 'not json' }).result).to.deep.equal({
      sharePct: 1.25,
    })
  })
})

describe('archive seed: wallets matched by name', () => {
  const row = {
    review: '',
    cycleId: '20224',
    citizen_id: '7',
    citizen_name: 'Ada Lovelace',
    author: WALLET,
    author_name_as_given: 'ada#1234',
    match: 'matched citizen by discord "ada"',
    createdAt: '1670000000',
    description_verbatim: 'Wrote the onboarding docs.',
    source: 'Q4 2022',
    source_ref: 'row 3',
  }

  it('recognizes a wallet that was only matched by name', () => {
    expect(walletMatchedByName('matched citizen by discord "ada"')).to.equal(true)
    expect(
      walletMatchedByName('matched citizen by name "Ada"; submitted wallet 0x1 differs from citizen owner')
    ).to.equal(true)
    expect(walletMatchedByName('wallet from results sheets by name "ada#1234"')).to.equal(true)
    expect(walletMatchedByName('wallet as given = citizen owner')).to.equal(false)
    expect(walletMatchedByName('wallet as given')).to.equal(false)
    expect(walletMatchedByName('citizen profile link in Discord post')).to.equal(false)
    expect(walletMatchedByName('unresolved')).to.equal(false)
    expect(walletMatchedByName('')).to.equal(false)
  })

  it('keeps a name-matched row out of any profile until the match is confirmed', () => {
    const unconfirmed = reviewRowToArchive(row)!
    expect(unconfirmed.wallet).to.equal('')
    expect(unconfirmed.citizen_id).to.equal('')
    expect(unconfirmed.display_name).to.equal('ada#1234')

    const confirmed = reviewRowToArchive({ ...row, review: 'confirm' })!
    expect(confirmed.wallet).to.equal(WALLET)
    expect(confirmed.citizen_id).to.equal('7')
    expect(confirmed.display_name).to.equal('Ada Lovelace')
    // Confirming later must not change the row's ID.
    expect(confirmed.archive_id).to.equal(unconfirmed.archive_id)

    const given = reviewRowToArchive({ ...row, match: 'wallet as given = citizen owner' })!
    expect(given.wallet).to.equal(WALLET)
  })
})
