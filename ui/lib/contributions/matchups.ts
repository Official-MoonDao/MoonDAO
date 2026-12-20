// Pure helpers for the head-to-head contribution matchups
// (the Evaluate section of `/contributions`). See docs/CONTRIBUTIONS_2.0_SPEC.md, "Version 1: the
// simple system". The pool is the open cycle's contributions from both
// stores (see getContributions.ts).
//
// Everything here is free of I/O so the pairing and scoring rules can be unit
// tested; Redis access lives in `matchupStore.ts`.
import type { ContributionEntry } from './archive'
import { areaLabel } from './onchain'

// A contribution from either store, with its key (`chain:<id>` or
// `archive:<id>`) as the matchup id.
export type IdentifiedContribution = Omit<ContributionEntry, 'id'> & { id: string }

// Contributions with fewer matchups than this go to the Senate instead of
// being paid from matchup results.
export const MIN_MATCHUPS_FOR_PAYOUT = 5
// …and from at least this many different voters, so one person's picks can't
// rank an entry on their own.
export const MIN_VOTERS_FOR_PAYOUT = 3
// One voter judges a given entry at most this many times in a rolling 24
// hours. Least-compared-first deals a brand-new entry into nearly every pair,
// so without this whoever is voting when it lands decides its whole record.
export const MAX_PICKS_PER_ENTRY_PER_DAY = 3
export const ENTRY_CAP_WINDOW_MS = 24 * 60 * 60 * 1000
// Share of ranked contributions (from the bottom) that earn nothing.
export const PAYOUT_CUTOFF_FRACTION = 0.25
// Win rate is raised to this power before normalizing into shares.
export const PAYOUT_EXPONENT = 2
// Raised from 10 while the matchups gather their first rankings. Meant to come
// back down once evaluations are required per submission.
export const MAX_VOTES_PER_DAY = 50
// Matchups draw from contributions submitted in this rolling window, whatever
// quarter they belong to, so there is always something to compare against.
export const MATCHUP_WINDOW_DAYS = 90

// An entry's votes belong to the text voters read. When the author edits it,
// the entry gets a new matchup id (`chain:12@1`, `chain:12@2`, …) and starts
// again with no record; the first version keeps the plain key.
export type Revision = { hash: string; rev: number }

/** FNV-1a over what a voter judges: title, description and links. */
export function contentHash(c: { title: string; description: string; links: string[] }): string {
  const text = JSON.stringify([c.title, c.description, c.links])
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return `${(h >>> 0).toString(16)}-${text.length}`
}

/**
 * Matchup ids for `entries`, given the revisions seen so far. `changed` holds
 * the revisions to save: entries seen for the first time, and edited ones.
 */
export function reviseIds(
  entries: { key: string; title: string; description: string; links: string[] }[],
  stored: Record<string, Revision>
): { ids: Record<string, string>; changed: Record<string, Revision> } {
  const ids: Record<string, string> = {}
  const changed: Record<string, Revision> = {}
  for (const e of entries) {
    const hash = contentHash(e)
    const before = stored[e.key]
    let rev = before?.rev ?? 0
    if (!before) changed[e.key] = { hash, rev }
    else if (before.hash !== hash) changed[e.key] = { hash, rev: ++rev }
    ids[e.key] = rev === 0 ? e.key : `${e.key}@${rev}`
  }
  return { ids, changed }
}

/** Entries submitted in the last `MATCHUP_WINDOW_DAYS`. `nowMs` is a clock in ms. */
export function inMatchupWindow<T extends { createdAt: number }>(entries: T[], nowMs: number): T[] {
  const cutoff = nowMs / 1000 - MATCHUP_WINDOW_DAYS * 24 * 60 * 60
  return entries.filter((e) => e.createdAt >= cutoff)
}
// Skips are capped so a voter can't skip through the pool until a particular
// contribution comes up.
export const MAX_SKIPS_PER_DAY = 10

// Voting is for signed-in Citizens. `reason` tells the page what to show.
export type VoterGate =
  | { ok: true; voter: string }
  | {
      ok: false
      status: 401 | 403 | 503
      reason: 'sign-in' | 'not-citizen' | 'unavailable'
      message: string
    }

/** `wallet` comes from a verified session; `citizen` is the Citizen lookup for it. */
export function voterGate(
  wallet: string | null,
  citizen: 'citizen' | 'none' | 'expired' | 'error'
): VoterGate {
  if (!wallet) {
    return { ok: false, status: 401, reason: 'sign-in', message: 'Sign in to vote.' }
  }
  if (citizen === 'citizen') return { ok: true, voter: wallet.toLowerCase() }
  if (citizen === 'error') {
    return {
      ok: false,
      status: 503,
      reason: 'unavailable',
      message: 'Could not confirm your Citizenship. Try again.',
    }
  }
  return {
    ok: false,
    status: 403,
    reason: 'not-citizen',
    message:
      citizen === 'expired'
        ? 'Your Citizenship has expired. Renew it to vote.'
        : 'Only Citizens can vote on contributions.',
  }
}

// What the gate decided, for the daily visit tally: 'allowed', or why not.
export type GateOutcome = 'allowed' | 'sign-in' | 'not-citizen' | 'unavailable'

export function gateOutcome(gate: VoterGate): GateOutcome {
  return gate.ok ? 'allowed' : gate.reason
}

export const MAX_AREAS_SHOWN = 3

export const FLAG_REASONS = {
  'not-a-contribution': 'Not a real contribution',
  duplicate: 'Duplicate of another entry',
  spam: 'Spam or off-topic',
} as const
export type FlagReason = keyof typeof FLAG_REASONS

// What the matchup screen shows. Author name, email and wallet are left out on
// purpose so votes judge the work, not the person.
export type MatchupCard = {
  id: string
  title: string
  areas: string[]
  description: string
  links: string[]
  submittedAt: string | null
}

export type MatchupStats = {
  wins: Record<string, number>
  matchups: Record<string, number>
  /** Number of distinct voters who flagged each contribution. */
  flags?: Record<string, number>
}

export type StandingsStats = MatchupStats & {
  /** Number of distinct voters who judged each contribution. */
  voters: Record<string, number>
}

export type Standing = {
  card: MatchupCard
  wins: number
  matchups: number
  /** Distinct voters who judged it. */
  voters: number
  winRate: number | null
  flags: number
  /** Projected share of the peer reward pool (0-1); null when not eligible. */
  share: number | null
  status: 'paid' | 'cut' | 'needs-votes'
}

export function toMatchupCard(c: IdentifiedContribution): MatchupCard {
  return {
    id: c.id,
    title: c.title,
    areas: [areaLabel(c.area) || 'Other'],
    description: c.description,
    links: c.links.slice(0, 5),
    submittedAt: c.createdAt > 0 ? new Date(c.createdAt * 1000).toISOString() : null,
  }
}

// Contributions as cards, de-duplicated by id, and never the voter's own.
export function eligibleCards(
  contributions: IdentifiedContribution[],
  options: { excludeWallet?: string } = {}
): MatchupCard[] {
  const exclude = options.excludeWallet?.trim().toLowerCase()
  const byId = new Map<string, MatchupCard>()
  for (const c of contributions) {
    if (exclude && c.wallet === exclude) continue
    if (!byId.has(c.id)) byId.set(c.id, toMatchupCard(c))
  }
  return Array.from(byId.values())
}

// Who submitted an entry, for keeping one person's entries apart: the wallet
// when there is one, else the name on the entry. Null when neither is known.
export function authorKey(c: IdentifiedContribution): string | null {
  if (c.wallet) return c.wallet.toLowerCase()
  const name = c.name?.trim().toLowerCase()
  return name ? `name:${name}` : null
}

export function authorKeys(contributions: IdentifiedContribution[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const c of contributions) {
    const key = authorKey(c)
    if (key) out[c.id] = key
  }
  return out
}

export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

// Least-compared first: the first card is one of the cards with the fewest
// matchups; its opponent is the least-compared card this voter hasn't already
// judged it against. Ties break randomly so the same pair doesn't repeat.
// Two entries by the same person are never paired: comparing someone's work
// against their own says nothing about either.
// `avoidPair` is a pair key that must not be dealt (the one still on screen).
// `repeat` is false while a disjoint alternative might still exist, so an
// already-judged pair is not dealt before that alternative is considered.
export function pickPair(
  cards: MatchupCard[],
  matchupCounts: Record<string, number>,
  judgedPairs: Set<string> = new Set(),
  random: () => number = Math.random,
  authorOf: Record<string, string> = {},
  options: { avoidPair?: string | null; repeat?: boolean } = {}
): [MatchupCard, MatchupCard] | null {
  if (cards.length < 2) return null
  const count = (id: string) => matchupCounts[id] || 0
  const sameAuthor = (a: string, b: string) => !!authorOf[a] && authorOf[a] === authorOf[b]
  const avoid = options.avoidPair || null
  const shuffled = cards
    .map((card) => ({ card, r: random() }))
    .sort((x, y) => count(x.card.id) - count(y.card.id) || x.r - y.r)
    .map((x) => x.card)

  for (const first of shuffled) {
    const opponent = shuffled.find(
      (c) =>
        c.id !== first.id &&
        !sameAuthor(first.id, c.id) &&
        !judgedPairs.has(pairKey(first.id, c.id)) &&
        pairKey(first.id, c.id) !== avoid
    )
    if (opponent) {
      return random() < 0.5 ? [first, opponent] : [opponent, first]
    }
  }
  if (options.repeat === false) return null
  // The voter has judged every pair; let them go again.
  for (const first of shuffled) {
    const opponent = shuffled.find(
      (c) => c.id !== first.id && !sameAuthor(first.id, c.id) && pairKey(first.id, c.id) !== avoid
    )
    if (opponent) return [first, opponent]
  }
  // Every entry is by the same person, or the only pair is the one on screen.
  return null
}

/**
 * How many times a voter judged each entry, from the pair keys of the picks
 * they made in the last `ENTRY_CAP_WINDOW_MS`.
 */
export function picksPerEntry(recentPairKeys: string[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const key of recentPairKeys) {
    for (const id of key.split('|')) if (id) out[id] = (out[id] || 0) + 1
  }
  return out
}

/**
 * The next pair to show. `excludeIds` is the pair on screen (its pick may not
 * be saved yet). Prefer two other cards. When those can't form a pair — a pool
 * of three, or the others are all by one person — reuse one on-screen card
 * against someone else instead of dealing nothing.
 *
 * `recentPicks` counts this voter's picks per entry in the last 24 hours.
 * Entries at `MAX_PICKS_PER_ENTRY_PER_DAY` sit out, so a new entry waits for
 * other voters; the cap is only lifted when it leaves nothing to deal.
 */
export function selectMatchupPair(
  cards: MatchupCard[],
  matchupCounts: Record<string, number>,
  judgedPairs: Set<string> = new Set(),
  excludeIds: string[] = [],
  random: () => number = Math.random,
  authorOf: Record<string, string> = {},
  recentPicks: Record<string, number> = {}
): [MatchupCard, MatchupCard] | null {
  const excluded = excludeIds.filter(Boolean).slice(0, 2)
  // The pair on screen is about to be judged, so count it already.
  const seen = { ...recentPicks }
  for (const id of excluded) seen[id] = (seen[id] || 0) + 1
  const open = cards.filter((c) => (seen[c.id] || 0) < MAX_PICKS_PER_ENTRY_PER_DAY)
  if (open.length < cards.length) {
    const pair = dealPair(open, matchupCounts, judgedPairs, excluded, random, authorOf)
    if (pair) return pair
  }
  return dealPair(cards, matchupCounts, judgedPairs, excluded, random, authorOf)
}

function dealPair(
  cards: MatchupCard[],
  matchupCounts: Record<string, number>,
  judgedPairs: Set<string>,
  excluded: string[],
  random: () => number,
  authorOf: Record<string, string>
): [MatchupCard, MatchupCard] | null {
  const exclude = new Set(excluded)
  const heldBack = exclude.size > 0 ? cards.filter((c) => !exclude.has(c.id)) : cards
  const disjoint = pickPair(heldBack, matchupCounts, judgedPairs, random, authorOf, {
    repeat: excluded.length < 2,
  })
  if (disjoint || excluded.length < 2) return disjoint
  return pickPair(cards, matchupCounts, judgedPairs, random, authorOf, {
    avoidPair: pairKey(excluded[0], excluded[1]),
  })
}

const STATUS_ORDER: Record<Standing['status'], number> = {
  paid: 0,
  cut: 1,
  'needs-votes': 2,
}

/** Whether an entry has enough matchups, from enough voters, to be ranked. */
export function hasEnoughVotes(s: { matchups: number; voters: number }): boolean {
  return s.matchups >= MIN_MATCHUPS_FOR_PAYOUT && s.voters >= MIN_VOTERS_FOR_PAYOUT
}

// Version 1 scoring: win rate, bottom-quarter cutoff (ties at the line are
// paid), squared win rates normalized into shares.
export function computeStandings(cards: MatchupCard[], stats: StandingsStats): Standing[] {
  const rows = cards.map((card) => {
    const wins = stats.wins[card.id] || 0
    const matchups = stats.matchups[card.id] || 0
    return {
      card,
      wins,
      matchups,
      voters: stats.voters[card.id] || 0,
      winRate: matchups > 0 ? wins / matchups : null,
      flags: stats.flags?.[card.id] || 0,
    }
  })

  const ranked = rows
    .filter(hasEnoughVotes)
    .sort((a, b) => (b.winRate as number) - (a.winRate as number))

  const cutCount = Math.floor(ranked.length * PAYOUT_CUTOFF_FRACTION)
  const paidCount = ranked.length - cutCount
  const lineRate = paidCount > 0 ? (ranked[paidCount - 1].winRate as number) : 1
  const paid = new Set(
    ranked.filter((r) => (r.winRate as number) >= lineRate).map((r) => r.card.id)
  )
  const total = ranked
    .filter((r) => paid.has(r.card.id))
    .reduce((sum, r) => sum + Math.pow(r.winRate as number, PAYOUT_EXPONENT), 0)

  return rows
    .map((r): Standing => {
      if (!hasEnoughVotes(r)) {
        return { ...r, share: null, status: 'needs-votes' }
      }
      if (!paid.has(r.card.id)) return { ...r, share: 0, status: 'cut' }
      return {
        ...r,
        share: total > 0 ? Math.pow(r.winRate as number, PAYOUT_EXPONENT) / total : 0,
        status: 'paid',
      }
    })
    .sort(
      (a, b) =>
        STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
        (b.winRate ?? -1) - (a.winRate ?? -1) ||
        b.matchups - a.matchups
    )
}

export type ContributorStanding = {
  /** Author key (see `authorKey`), or `entry:<id>` when the author is unknown. */
  key: string
  /** This person's entries, most valuable first. */
  entries: Standing[]
  /** Best entry in full, the second at 1/2, the third at 1/3, and so on. */
  score: number
  /** Share of all contributors' scores (0-1); null until an entry is ranked. */
  share: number | null
  /** Entries with enough matchups to be ranked. */
  rankedEntries: number
}

// What one entry is worth: its squared win rate when it's above the cutoff,
// nothing when it's cut or doesn't have enough matchups yet.
export function entryValue(s: Standing): number {
  return s.status === 'paid' && s.winRate !== null ? Math.pow(s.winRate, PAYOUT_EXPONENT) : 0
}

// Per-person leaderboard. Entries are still judged one at a time; a person's
// score adds theirs up with shrinking weights (1, 1/2, 1/3, ...) from best to
// worst, so one strong entry outweighs a pile of weak ones and more entries
// help less each time.
export function computeContributorStandings(
  standings: Standing[],
  authorOf: Record<string, string> = {}
): ContributorStanding[] {
  const groups = new Map<string, Standing[]>()
  for (const s of standings) {
    const key = authorOf[s.card.id] || `entry:${s.card.id}`
    const group = groups.get(key)
    if (group) group.push(s)
    else groups.set(key, [s])
  }

  const rows = Array.from(groups, ([key, group]) => {
    const entries = [...group].sort(
      (a, b) =>
        entryValue(b) - entryValue(a) ||
        STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
        (b.winRate ?? -1) - (a.winRate ?? -1) ||
        b.matchups - a.matchups
    )
    const score = entries.reduce((sum, e, i) => sum + entryValue(e) / (i + 1), 0)
    const rankedEntries = entries.filter((e) => e.status !== 'needs-votes').length
    return { key, entries, score, rankedEntries }
  })
  const total = rows.reduce((sum, r) => sum + r.score, 0)

  return rows
    .map(
      (r): ContributorStanding => ({
        ...r,
        share: r.rankedEntries === 0 ? null : total > 0 ? r.score / total : 0,
      })
    )
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.rankedEntries - a.rankedEntries ||
        b.entries.length - a.entries.length
    )
}
