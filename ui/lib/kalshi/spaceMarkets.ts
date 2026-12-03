/**
 * Read-only list of live space-related Kalshi events for the /deprize index.
 * Data comes from Kalshi's public trade API (no key). Server-side only: call
 * this from an API route, never from getServerSideProps.
 *
 * Kalshi has thousands of open events, so instead of paging through all of
 * them this reads the Science & Technology series once, keeps the space ones
 * (tagged Space/SpaceX, or a space word in the title), and fetches open events
 * per series.
 */
import {
  byPinThenVolume,
  CACHE_TTL_MS,
  EXCLUDED_TITLE,
  type ExternalEvent,
  type ExternalOutcome,
  isLivePrice,
  MAX_EVENTS,
  SPACE_TITLE,
} from '@/lib/externalMarkets/types'

const KALSHI_API = 'https://api.elections.kalshi.com/trade-api/v2'
const CATEGORY = 'Science and Technology'
const SPACE_SERIES_TAGS = new Set(['Space', 'SpaceX'])
const MAX_OUTCOME_ROWS = 4
// Kalshi rate-limits bursts; keep parallel requests low.
const CONCURRENCY = 4

/** Series tickers that always show (sorted first). */
export const PIN_SERIES: string[] = []

/** Series tickers that never show. */
export const BLOCK_SERIES: string[] = [
  'KXALIENS', // aliens: not space exploration, and its volume swamps the list
  'KXGSTORM', // geomagnetic storms (space weather)
  'GSTORM',
  'ECLIPSECOVER', // cloud cover during an eclipse
  'ECLIPSECOVERBUFF',
  'KXSPCXAGI', // "SpaceX announces AGI": tagged SpaceX, not about space
]

type KalshiSeries = {
  ticker: string
  title?: string
  category?: string
  tags?: string[] | null
}

type KalshiMarket = {
  ticker?: string
  status?: string
  yes_sub_title?: string
  subtitle?: string
  title?: string
  close_time?: string
  last_price_dollars?: string
  yes_bid_dollars?: string
  yes_ask_dollars?: string
  volume_fp?: string
  volume_24h_fp?: string
  notional_value_dollars?: string
}

type KalshiEvent = {
  event_ticker: string
  series_ticker: string
  title: string
  sub_title?: string
  mutually_exclusive?: boolean
  markets?: KalshiMarket[] | null
}

let cache: { at: number; events: ExternalEvent[] } | null = null

/** Test hook: clear the in-memory cache. */
export function resetKalshiSpaceCache() {
  cache = null
}

function num(value: unknown): number {
  const n = typeof value === 'number' ? value : parseFloat(String(value ?? ''))
  return Number.isFinite(n) ? n : 0
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/**
 * Yes probability: the bid/ask midpoint when the book is two-sided and tight,
 * otherwise the last traded price.
 */
export function kalshiYesPrice(m: KalshiMarket): number {
  const bid = num(m.yes_bid_dollars)
  const ask = num(m.yes_ask_dollars)
  if (bid > 0 && ask > 0 && ask >= bid && ask - bid <= 0.1) return (bid + ask) / 2
  return num(m.last_price_dollars)
}

export function isSpaceSeries(s: KalshiSeries): boolean {
  if (BLOCK_SERIES.includes(s.ticker)) return false
  // Kalshi re-listed its series under KX-prefixed tickers; the old ones
  // (MOON, SPACEX, ...) have no open events, so skip their requests.
  if (!s.ticker.startsWith('KX')) return false
  if (s.category && s.category !== CATEGORY) return false
  const title = s.title ?? ''
  if (EXCLUDED_TITLE.test(title)) return false
  return (s.tags ?? []).some((t) => SPACE_SERIES_TAGS.has(t)) || SPACE_TITLE.test(title)
}

/**
 * Pick up to 4 rows. Either/or events (one winner) show the likeliest
 * outcomes. Ladders ("Above 135", "Before 2028", ...) show the rows nearest
 * 50%, in ladder order, since the near-certain ends say little.
 */
function pickRows(rows: (ExternalOutcome & { i: number })[], exclusive: boolean) {
  if (exclusive) return [...rows].sort((a, b) => b.yes - a.yes).slice(0, MAX_OUTCOME_ROWS)
  return [...rows]
    .sort((a, b) => Math.abs(a.yes - 0.5) - Math.abs(b.yes - 0.5))
    .slice(0, MAX_OUTCOME_ROWS)
    .sort((a, b) => a.i - b.i)
}

export function normalizeKalshiEvent(
  event: KalshiEvent,
  seriesTitle: string
): ExternalEvent | null {
  if (EXCLUDED_TITLE.test(event.title ?? '')) return null
  const markets = event.markets ?? []
  const single = markets.length === 1

  const rows: (ExternalOutcome & { i: number })[] = []
  let volume = 0
  let volume24hr = 0
  let endDate: string | null = null
  markets.forEach((m, i) => {
    // Kalshi shows volume as contracts × notional ($1), so match that.
    const notional = num(m.notional_value_dollars) || 1
    volume += num(m.volume_fp) * notional
    volume24hr += num(m.volume_24h_fp) * notional
    if (m.status !== 'active') return
    const yes = kalshiYesPrice(m)
    if (!isLivePrice(yes)) return
    const label = single ? 'Yes' : m.yes_sub_title || m.subtitle || m.title || ''
    rows.push({ label, yes, i })
    if (m.close_time && (!endDate || m.close_time > endDate)) endDate = m.close_time
  })
  if (rows.length === 0) return null

  const outcomes = pickRows(rows, !!event.mutually_exclusive).map(({ label, yes }) => ({
    label,
    yes,
  }))
  const series = event.series_ticker.toLowerCase()
  return {
    id: `kalshi:${event.event_ticker}`,
    source: 'kalshi',
    title: event.title,
    url: `https://kalshi.com/markets/${series}/${
      slugify(seriesTitle) || series
    }/${event.event_ticker.toLowerCase()}`,
    endDate,
    volume,
    volume24hr,
    outcomes,
    ...(PIN_SERIES.includes(event.series_ticker) ? { pinned: true } : {}),
  }
}

async function getJson(path: string): Promise<any> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${KALSHI_API}${path}`, { headers: { Accept: 'application/json' } })
    if (res.status === 429 && attempt < 2) {
      await new Promise((r) => setTimeout(r, 750 * (attempt + 1)))
      continue
    }
    if (!res.ok) throw new Error(`Kalshi API ${res.status}`)
    return res.json()
  }
}

/** Run `fn` over `items` with at most `limit` in flight. */
async function mapLimited<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      try {
        results[i] = { status: 'fulfilled', value: await fn(items[i]) }
      } catch (reason) {
        results[i] = { status: 'rejected', reason }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return results
}

export async function getKalshiSpaceMarkets(): Promise<ExternalEvent[]> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.events

  const seriesRes = await getJson(`/series?category=${encodeURIComponent(CATEGORY)}`)
  const series: KalshiSeries[] = (seriesRes?.series ?? []).filter(isSpaceSeries)
  if (series.length === 0) return []

  const results = await mapLimited(series, CONCURRENCY, (s) =>
    getJson(
      `/events?status=open&with_nested_markets=true&series_ticker=${encodeURIComponent(s.ticker)}`
    ).then((j) => ({ s, events: (j?.events ?? []) as KalshiEvent[] }))
  )
  if (results.every((r) => r.status === 'rejected')) {
    throw new Error('All Kalshi series requests failed')
  }

  const events: ExternalEvent[] = []
  for (const r of results) {
    if (r.status !== 'fulfilled') continue
    for (const e of r.value.events) {
      const n = normalizeKalshiEvent(e, r.value.s.title ?? '')
      if (n) events.push(n)
    }
  }
  const top = events.sort(byPinThenVolume).slice(0, MAX_EVENTS)
  if (top.length > 0) cache = { at: Date.now(), events: top }
  return top
}
