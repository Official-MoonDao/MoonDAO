/**
 * Shared shape and filters for the read-only "External Markets" section on
 * the /deprize index (Polymarket, Kalshi, Manifold). Server-side only.
 */

export type ExternalMarketSource = 'polymarket' | 'kalshi' | 'manifold'

export type ExternalOutcome = { label: string; yes: number }

export type ExternalEvent = {
  /** Unique across sources, e.g. "polymarket:123" or "kalshi:KXMOONMAN-31". */
  id: string
  source: ExternalMarketSource
  title: string
  url: string
  endDate: string | null
  /** Lifetime volume in USD (Kalshi: contracts × $1 notional). */
  volume: number
  /** Last-24h volume in USD (Kalshi: contracts × $1 notional). */
  volume24hr: number
  outcomes: ExternalOutcome[]
  /** Number of distinct traders (Manifold, which has no USD volume). */
  traders?: number
  /** Pinned by a source's PIN list: sorts ahead of everything else. */
  pinned?: boolean
}

export const EXTERNAL_SOURCE_LABEL: Record<ExternalMarketSource, string> = {
  polymarket: 'Polymarket',
  kalshi: 'Kalshi',
  manifold: 'Manifold',
}

/** Max cards from any one source. */
export const MAX_EVENTS = 9

/** Max cards in the merged section (4 rows of 3 on wide screens). */
export const MAX_MERGED = 12

export const CACHE_TTL_MS = 5 * 60 * 1000

// `\bspace\b` deliberately doesn't match "SpaceX", so "X joins SpaceX"-style
// corporate events stay out when only the title is checked.
export const SPACE_TITLE =
  /\b(space|nasa|moon|lunar|mars|artemis|starship|rockets?|orbit(al)?|astronauts?|satellites?|asteroids?|spacecraft|spaceflight|spacewalk|blue origin|new glenn)\b/i

/** A title matching this is never shown, whatever its tags. */
export const EXCLUDED_TITLE =
  /meteor|natural disaster|market cap|\bipo\b|valuation|merger|shares|fdv|largest company/i

/** A Yes price at or beyond these bounds is effectively decided. */
export function isLivePrice(yes: number): boolean {
  return Number.isFinite(yes) && yes > 0.005 && yes < 0.995
}

/** Highest 24h volume first, then lifetime volume. */
export function byVolume(a: ExternalEvent, b: ExternalEvent): number {
  return b.volume24hr - a.volume24hr || b.volume - a.volume
}

/** Pinned events first, then byVolume. */
export function byPinThenVolume(a: ExternalEvent, b: ExternalEvent): number {
  return Number(!!b.pinned) - Number(!!a.pinned) || byVolume(a, b)
}

/** The venue's public slug or ticker: the last segment of the card URL. */
export function marketIdFromUrl(url: string): string {
  try {
    const parts = new URL(url).pathname.split('/').filter(Boolean)
    return parts[parts.length - 1] ?? ''
  } catch {
    return ''
  }
}
