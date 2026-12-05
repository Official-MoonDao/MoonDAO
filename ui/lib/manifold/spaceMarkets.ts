/**
 * Read-only list of popular space questions on Manifold (play money) for the
 * /deprize index. Data comes from Manifold's public API (no key). Server-side
 * only: call this from an API route, never from getServerSideProps.
 *
 * Questions come from Manifold's own space topics, not a keyword search, so
 * "Houston Rockets" or "Bruno Mars" questions never match. Manifold is play
 * money with little daily volume, so questions rank by number of traders.
 */
import {
  CACHE_TTL_MS,
  EXCLUDED_TITLE,
  type ExternalEvent,
  type ExternalOutcome,
  isLivePrice,
  MAX_EVENTS,
} from '@/lib/externalMarkets/types'

const MANIFOLD_API = 'https://api.manifold.markets/v0'
const SPACE_TOPICS = ['space', 'spacex', 'nasa', 'moon', 'mars', 'space-exploration'] as const
/** Fewer traders than this and a play-money price says little. */
export const MIN_TRADERS = 30
/** Skip questions nobody has traded on in this long. */
const MAX_IDLE_MS = 90 * 24 * 60 * 60 * 1000
const MAX_OUTCOME_ROWS = 4
/** Multiple-choice questions need a second request each; cap how many. */
const MAX_DETAIL_FETCHES = 12

/** Market ids that always show (sorted first). */
export const PIN_IDS: string[] = []

/** Market ids that never show. */
export const BLOCK_IDS: string[] = []

// Not space exploration, or not a real forecast.
const MANIFOLD_EXCLUDED_TITLE = /\baliens?\b|\bufos?\b|\bshares?\b|\bworth\b|#\d+\s*$/i

type ManifoldAnswer = { text?: string; probability?: number; resolution?: string | null }

type ManifoldMarket = {
  id: string
  question: string
  url: string
  slug?: string
  outcomeType?: string
  probability?: number
  closeTime?: number
  isResolved?: boolean
  uniqueBettorCount?: number
  volume?: number
  volume24Hours?: number
  lastBetTime?: number
  token?: string
  answers?: ManifoldAnswer[]
}

let cache: { at: number; events: ExternalEvent[] } | null = null

/** Test hook: clear the in-memory cache. */
export function resetManifoldSpaceCache() {
  cache = null
}

/** Candidate filter on the search-result shape (no answers yet). */
export function isCandidate(m: ManifoldMarket, now = Date.now()): boolean {
  if (!m || BLOCK_IDS.includes(m.id)) return false
  if (m.isResolved) return false
  if (m.token && m.token !== 'MANA') return false
  if (m.outcomeType !== 'BINARY' && m.outcomeType !== 'MULTIPLE_CHOICE') return false
  if (m.closeTime && m.closeTime <= now) return false
  if (EXCLUDED_TITLE.test(m.question) || MANIFOLD_EXCLUDED_TITLE.test(m.question)) return false
  if (PIN_IDS.includes(m.id)) return true
  if ((m.uniqueBettorCount ?? 0) < MIN_TRADERS) return false
  if (m.lastBetTime && now - m.lastBetTime > MAX_IDLE_MS) return false
  return true
}

export function normalizeManifoldMarket(m: ManifoldMarket): ExternalEvent | null {
  let outcomes: ExternalOutcome[]
  if (m.outcomeType === 'BINARY') {
    const yes = m.probability ?? NaN
    if (!isLivePrice(yes)) return null
    outcomes = [{ label: 'Yes', yes }]
  } else {
    outcomes = (m.answers ?? [])
      .filter((a) => !a.resolution && typeof a.probability === 'number')
      .map((a) => ({ label: (a.text ?? '').trim(), yes: a.probability as number }))
      .filter((o) => o.label && isLivePrice(o.yes))
      .sort((a, b) => b.yes - a.yes)
      .slice(0, MAX_OUTCOME_ROWS)
    if (outcomes.length === 0) return null
  }
  return {
    id: `manifold:${m.id}`,
    source: 'manifold',
    title: m.question,
    url: m.url,
    endDate: m.closeTime ? new Date(m.closeTime).toISOString() : null,
    // Play money: no USD volume, so these sort after real-money markets.
    volume: 0,
    volume24hr: 0,
    traders: m.uniqueBettorCount ?? 0,
    outcomes,
    ...(PIN_IDS.includes(m.id) ? { pinned: true } : {}),
  }
}

async function getJson(path: string): Promise<any> {
  const res = await fetch(`${MANIFOLD_API}${path}`, { headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error(`Manifold API ${res.status}`)
  return res.json()
}

/** Pure selection step, exported for tests. `details` maps id → full market. */
export function selectManifoldEvents(
  candidates: ManifoldMarket[],
  details: Map<string, ManifoldMarket> = new Map()
): ExternalEvent[] {
  const out: ExternalEvent[] = []
  for (const m of candidates) {
    const n = normalizeManifoldMarket(details.get(m.id) ?? m)
    if (n) out.push(n)
  }
  return out
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || (b.traders ?? 0) - (a.traders ?? 0))
    .slice(0, MAX_EVENTS)
}

export async function getManifoldSpaceMarkets(): Promise<ExternalEvent[]> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.events

  const results = await Promise.allSettled(
    SPACE_TOPICS.map((topic) =>
      getJson(
        `/search-markets?topicSlug=${encodeURIComponent(
          topic
        )}&filter=open&sort=most-popular&limit=100`
      )
    )
  )
  if (results.every((r) => r.status === 'rejected')) {
    throw new Error('All Manifold topic requests failed')
  }

  // Dedupe and rank candidates by traders before fetching any details.
  const byId = new Map<string, ManifoldMarket>()
  const now = Date.now()
  for (const r of results) {
    if (r.status !== 'fulfilled' || !Array.isArray(r.value)) continue
    for (const m of r.value as ManifoldMarket[]) {
      if (!byId.has(m.id) && isCandidate(m, now)) byId.set(m.id, m)
    }
  }
  const candidates = [...byId.values()].sort(
    (a, b) => (b.uniqueBettorCount ?? 0) - (a.uniqueBettorCount ?? 0)
  )

  // Multiple-choice answers only come with the full market.
  const needDetails = candidates
    .filter((m) => m.outcomeType === 'MULTIPLE_CHOICE')
    .slice(0, MAX_DETAIL_FETCHES)
  const detailResults = await Promise.allSettled(
    needDetails.map((m) => getJson(`/market/${encodeURIComponent(m.id)}`))
  )
  const details = new Map<string, ManifoldMarket>()
  for (const r of detailResults) {
    if (r.status === 'fulfilled' && r.value?.id) details.set(r.value.id, r.value)
  }

  const events = selectManifoldEvents(
    // Multiple-choice questions without details can't show rows; drop them.
    candidates.filter((m) => m.outcomeType === 'BINARY' || details.has(m.id)),
    details
  )
  if (events.length > 0) cache = { at: Date.now(), events }
  return events
}
