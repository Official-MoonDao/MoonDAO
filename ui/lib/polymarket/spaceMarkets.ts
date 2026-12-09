/**
 * Read-only list of live space-related Polymarket events for the /deprize
 * index. Data comes from the public Gamma API (no key). Server-side only:
 * call this from an API route, never from getServerSideProps, so a
 * Polymarket outage can't slow down or break the page.
 */
import {
  byVolume,
  CACHE_TTL_MS,
  EXCLUDED_TITLE,
  type ExternalEvent,
  type ExternalOutcome,
  isLivePrice,
  MAX_EVENTS,
  SPACE_TITLE,
} from '@/lib/externalMarkets/types'

const GAMMA_EVENTS_URL = 'https://gamma-api.polymarket.com/events'
/** Tags whose events are space markets by definition. */
const SPACE_TAGS = [
  'space',
  'spacex',
  'space-exploration',
  'nasa',
  'moon',
  'starship',
  'space-travel',
] as const

/**
 * Broad tags that hold some space markets (e.g. "Human moon landing in
 * 2026?" is tagged only `science`). An event reached through one of these is
 * kept only if it also has a space tag or its title matches SPACE_TITLE.
 */
const BROAD_TAGS = ['science', 'elon-musk'] as const

/** Event slugs that always show (fetched by slug, sorted first). */
export const PIN_SLUGS: string[] = []

/** Event slugs that never show. */
export const BLOCK_SLUGS: string[] = [
  'elon-bull-run-parlay', // "Elon Bull Run Combo": a stock/crypto parlay tagged spacex
]

/** Any of these tags drops the event. */
const EXCLUDED_TAG_SLUGS = new Set([
  'finance',
  'equities',
  'ipo',
  'pre-ipo',
  'crypto',
  'natural-disasters',
  'earthquakes',
  'parlays',
])

/**
 * These tags drop the event only when its title has no space word: Polymarket
 * tags "Starship fully reusable" as `business` and "AI data center in space"
 * as `weather`.
 */
const SOFT_EXCLUDED_TAG_SLUGS = new Set(['business', 'economy', 'weather'])

const SPACE_TAG_SET = new Set<string>(SPACE_TAGS)

// Some events come back with no tags, so EXCLUDED_TITLE is checked too.

export type PolyEvent = ExternalEvent

type GammaMarket = {
  question?: string
  groupItemTitle?: string
  outcomes?: string | string[]
  outcomePrices?: string | string[]
  active?: boolean
  closed?: boolean
  acceptingOrders?: boolean
}

type GammaEvent = {
  id: string | number
  slug: string
  title: string
  endDate?: string | null
  volume?: number | string
  volume24hr?: number | string
  closed?: boolean
  archived?: boolean
  restricted?: boolean
  tags?: { slug?: string }[] | null
  markets?: GammaMarket[] | null
}

let cache: { at: number; events: PolyEvent[] } | null = null

/** Test hook: clear the in-memory cache. */
export function resetPolymarketSpaceCache() {
  cache = null
}

function parseJsonArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value
  if (typeof value !== 'string') return []
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function toNumber(value: unknown): number {
  const n = typeof value === 'number' ? value : parseFloat(String(value ?? ''))
  return Number.isFinite(n) ? n : 0
}

/** Yes probability of a market, or null if it can't be read. */
export function yesPrice(market: GammaMarket): number | null {
  const outcomes = parseJsonArray(market.outcomes).map((o) => String(o).toLowerCase())
  const prices = parseJsonArray(market.outcomePrices)
  const i = outcomes.indexOf('yes')
  if (i < 0 || i >= prices.length) return null
  const p = toNumber(prices[i])
  return Number.isFinite(p) ? p : null
}

function isExcluded(event: GammaEvent): boolean {
  if (event.closed || event.archived) return true
  // NOTE: Polymarket sets event.restricted = true on effectively every event
  // (it marks geo-restricted trading), so it is not used as a filter here.
  const title = event.title ?? ''
  if (EXCLUDED_TITLE.test(title)) return true
  const slugs = (event.tags ?? []).map((t) => t?.slug).filter(Boolean) as string[]
  if (slugs.some((s) => EXCLUDED_TAG_SLUGS.has(s))) return true
  return slugs.some((s) => SOFT_EXCLUDED_TAG_SLUGS.has(s)) && !SPACE_TITLE.test(title)
}

function normalize(event: GammaEvent): PolyEvent | null {
  const outcomes: ExternalOutcome[] = []
  // A single-question event has no groupItemTitle; its question just repeats
  // the event title, so label the row "Yes" instead.
  const single = (event.markets ?? []).length === 1
  for (const m of event.markets ?? []) {
    if (m.active === false || m.closed || m.acceptingOrders === false) continue
    const yes = yesPrice(m)
    if (yes === null || !isLivePrice(yes)) continue
    outcomes.push({ label: m.groupItemTitle || (single ? 'Yes' : m.question || ''), yes })
  }
  if (outcomes.length === 0) return null
  outcomes.sort((a, b) => b.yes - a.yes)
  return {
    id: `polymarket:${event.id}`,
    source: 'polymarket',
    title: event.title,
    url: `https://polymarket.com/event/${event.slug}`,
    endDate: event.endDate ?? null,
    volume: toNumber(event.volume),
    volume24hr: toNumber(event.volume24hr),
    outcomes,
  }
}

async function fetchEvents(query: string): Promise<GammaEvent[]> {
  // limit > 50 is served gzip-only; Node's fetch sends Accept-Encoding: gzip
  // and decompresses by default.
  const res = await fetch(`${GAMMA_EVENTS_URL}?${query}`, {
    headers: { Accept: 'application/json' },
  })
  if (!res.ok) throw new Error(`Gamma API ${res.status}`)
  const data = await res.json()
  if (!Array.isArray(data)) throw new Error('Gamma API returned a non-array')
  return data
}

/** True if a broad-tag event is actually about space. */
function isSpaceRelated(event: GammaEvent): boolean {
  if ((event.tags ?? []).some((t) => t?.slug && SPACE_TAG_SET.has(t.slug))) return true
  return SPACE_TITLE.test(event.title ?? '')
}

/**
 * Pure filtering/sorting step, exported for tests.
 * `tagged`: events fetched through a SPACE_TAGS tag (space by definition).
 * `broad`: events fetched through a BROAD_TAGS tag (must pass isSpaceRelated).
 */
export function selectSpaceEvents(
  tagged: GammaEvent[],
  pinned: GammaEvent[] = [],
  broad: GammaEvent[] = []
): PolyEvent[] {
  const pinnedSlugs = new Set(PIN_SLUGS)
  const blocked = new Set(BLOCK_SLUGS)
  const spaceIds = new Set(tagged.filter(Boolean).map((e) => String(e.id)))

  // Dedupe by id, keeping the copy with the most markets.
  const byId = new Map<string, GammaEvent>()
  for (const e of [...tagged, ...pinned, ...broad]) {
    if (!e || e.id === undefined || e.id === null) continue
    const id = String(e.id)
    const prev = byId.get(id)
    if (!prev || (e.markets?.length ?? 0) > (prev.markets?.length ?? 0)) byId.set(id, e)
  }

  const pins: PolyEvent[] = []
  const rest: PolyEvent[] = []
  for (const e of byId.values()) {
    if (blocked.has(e.slug)) continue
    const isPinned = pinnedSlugs.has(e.slug)
    if (!isPinned && isExcluded(e)) continue
    if (!isPinned && !spaceIds.has(String(e.id)) && !isSpaceRelated(e)) continue
    if (isPinned && (e.closed || e.archived)) continue
    const n = normalize(e)
    if (!n) continue
    if (isPinned) pins.push({ ...n, pinned: true })
    else rest.push(n)
  }

  pins.sort(byVolume)
  rest.sort(byVolume)
  return [...pins, ...rest].slice(0, MAX_EVENTS)
}

export async function getPolymarketSpaceMarkets(): Promise<PolyEvent[]> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.events

  const base = 'active=true&closed=false&archived=false'
  const byTag = (tag: string) =>
    fetchEvents(
      `tag_slug=${encodeURIComponent(tag)}&${base}&limit=100&order=volume&ascending=false`
    )
  const [tagResults, broadResults, pinResults] = await Promise.all([
    Promise.allSettled(SPACE_TAGS.map(byTag)),
    Promise.allSettled(BROAD_TAGS.map(byTag)),
    Promise.allSettled(PIN_SLUGS.map((slug) => fetchEvents(`slug=${encodeURIComponent(slug)}`))),
  ])

  if (tagResults.every((r) => r.status === 'rejected')) {
    throw new Error('All Polymarket tag requests failed')
  }

  const ok = <T>(r: PromiseSettledResult<T[]>) => (r.status === 'fulfilled' ? r.value : [])
  const events = selectSpaceEvents(
    tagResults.flatMap(ok),
    pinResults.flatMap(ok),
    broadResults.flatMap(ok)
  )

  if (events.length > 0) cache = { at: Date.now(), events }
  return events
}
