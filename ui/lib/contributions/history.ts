// Pure helpers for the contributions history on a Citizen profile: one
// person's entries from both stores, paged by the API and grouped by quarter
// in the browser. Safe to import on the client.
import type { ContributionEntry } from './archive'
import { cycleLabel } from './onchain'

/**
 * An entry as the profile receives it. The wallet and the name the person gave
 * are left out: the profile already knows whose page it is, and an archived
 * display name is not something to publish again.
 *
 * A per-contribution evaluation score, when there is one, belongs here as an
 * optional field and in `entryStats` below; the row renders whatever stats it
 * is given.
 */
export type HistoryEntry = Omit<ContributionEntry, 'wallet' | 'name'>

export type HistoryPage = {
  entries: HistoryEntry[]
  total: number
  /** Offset of the next page, or null on the last one. */
  nextOffset: number | null
}

export const HISTORY_PAGE_SIZE = 20
export const HISTORY_MAX_PAGE_SIZE = 50

/**
 * A full 20-byte address. Anything else must be rejected before it reaches
 * `getContributions`, where an empty wallet means "everyone" and would match
 * the archive rows that have no wallet.
 */
export function isWalletAddress(value: unknown): value is string {
  return typeof value === 'string' && /^0x[0-9a-fA-F]{40}$/.test(value)
}

function firstParam(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : value
}

/** Offset and limit from query params, clamped to sane values. */
export function parsePageParams(query: { offset?: unknown; limit?: unknown }): {
  offset: number
  limit: number
} {
  const offset = Number(firstParam(query.offset))
  const limit = Number(firstParam(query.limit))
  return {
    offset: Number.isInteger(offset) && offset > 0 ? offset : 0,
    limit:
      Number.isInteger(limit) && limit > 0
        ? Math.min(limit, HISTORY_MAX_PAGE_SIZE)
        : HISTORY_PAGE_SIZE,
  }
}

export function toHistoryEntry(entry: ContributionEntry): HistoryEntry {
  const { wallet: _wallet, name: _name, ...rest } = entry
  return rest
}

/** One page of an already-sorted list. */
export function paginateEntries(
  entries: ContributionEntry[],
  offset: number,
  limit: number
): HistoryPage {
  const page = entries.slice(offset, offset + limit)
  const end = offset + page.length
  return {
    entries: page.map(toHistoryEntry),
    total: entries.length,
    nextOffset: end < entries.length ? end : null,
  }
}

export type QuarterGroup = { cycleId: number; label: string; entries: HistoryEntry[] }

/** Newest quarter first; entries keep their order within a quarter. */
export function groupByQuarter(entries: HistoryEntry[]): QuarterGroup[] {
  const groups = new Map<number, HistoryEntry[]>()
  for (const entry of entries) {
    const list = groups.get(entry.cycleId)
    if (list) list.push(entry)
    else groups.set(entry.cycleId, [entry])
  }
  return [...groups.entries()]
    .sort(([a], [b]) => b - a)
    .map(([cycleId, list]) => ({ cycleId, label: cycleLabel(cycleId), entries: list }))
}

/** The quarter code (year then quarter, as in cycle IDs) at a time in seconds, UTC. */
export function quarterCodeAt(seconds: number): number {
  const date = new Date(seconds * 1000)
  return date.getUTCFullYear() * 10 + Math.floor(date.getUTCMonth() / 3) + 1
}

/** True once a cycle's quarter is over, which is when payouts are final. */
export function isPastCycle(cycleId: number, nowSeconds: number): boolean {
  return cycleId < quarterCodeAt(nowSeconds)
}

/** "Sep 30, 2026", in UTC so the server and every browser agree. */
export function formatEntryDate(createdAt: number): string {
  if (!Number.isFinite(createdAt) || createdAt <= 0) return ''
  return new Date(createdAt * 1000).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

function formatNumber(value: number, maxDigits: number): string {
  return value.toLocaleString('en-US', { maximumFractionDigits: maxDigits })
}

// Reward keys as the payout sheets recorded them, in display order.
const REWARD_FORMATS: [key: string, format: (n: number) => string][] = [
  [
    'reward_usd',
    (n) =>
      `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
  ],
  ['reward_eth', (n) => `${formatNumber(n, 4)} ETH`],
  ['reward_mooney', (n) => `${formatNumber(n, 0)} MOONEY`],
  ['reward_vmooney', (n) => `${formatNumber(n, 0)} vMOONEY`],
]

/** "8.13% of the pool", "$190.22", "56,496 MOONEY": what a result paid, in parts. */
export function payoutParts(result: ContributionEntry['result']): string[] {
  if (!result) return []
  const parts: string[] = []
  if (result.sharePct != null && Number.isFinite(result.sharePct) && result.sharePct > 0)
    parts.push(`${formatNumber(result.sharePct, 2)}% of the pool`)
  const reward = result.reward ?? {}
  for (const [key, format] of REWARD_FORMATS) {
    const amount = Number(reward[key])
    if (Number.isFinite(amount) && amount > 0) parts.push(format(amount))
  }
  // Anything recorded under a key this list doesn't know still shows.
  for (const [key, value] of Object.entries(reward)) {
    if (REWARD_FORMATS.some(([known]) => known === key)) continue
    const amount = Number(value)
    if (Number.isFinite(amount) && amount > 0)
      parts.push(`${formatNumber(amount, 4)} ${key.replace(/^reward_/, '').toUpperCase()}`)
  }
  return parts
}

/**
 * The payout shared by a quarter's entries, or null when they differ or none
 * has one. Past payouts were per person, so the archive repeats the same
 * result on every row a person has in a quarter; showing it on each row would
 * read as several payments. Results recorded per entry differ and stay on the
 * rows.
 */
export function sharedPayout(entries: HistoryEntry[]): string[] | null {
  const paid = entries.map((e) => payoutParts(e.result).join(' · ')).filter(Boolean)
  if (!paid.length || new Set(paid).size !== 1) return null
  // One entry with a result among others without is still that person's quarter.
  return paid[0].split(' · ')
}

export type EntryStat = { label: string; value: string }

/**
 * The figures shown on one row. Today that is only a per-entry payout; an
 * evaluation score would be one more item here.
 */
export function entryStats(entry: HistoryEntry, opts: { showPayout: boolean }): EntryStat[] {
  const stats: EntryStat[] = []
  const payout = opts.showPayout ? payoutParts(entry.result) : []
  if (payout.length) stats.push({ label: 'Paid', value: payout.join(' · ') })
  return stats
}

export const LONG_DESCRIPTION_CHARS = 280
export const LONG_DESCRIPTION_LINES = 4

/** Whether a description starts collapsed. */
export function isLongDescription(text: string): boolean {
  return text.length > LONG_DESCRIPTION_CHARS || text.split('\n').length > LONG_DESCRIPTION_LINES
}
