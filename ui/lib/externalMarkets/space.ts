/**
 * Space markets from every external source (Polymarket, Kalshi, Manifold), merged for
 * the /deprize "External Markets" section. Server-side only.
 */
import { getKalshiSpaceMarkets } from '@/lib/kalshi/spaceMarkets'
import { getManifoldSpaceMarkets } from '@/lib/manifold/spaceMarkets'
import { getPolymarketSpaceMarkets } from '@/lib/polymarket/spaceMarkets'
import { byPinThenVolume, type ExternalEvent, MAX_MERGED } from './types'

/** Each source that has events gets at least this many cards. */
export const MIN_PER_SOURCE = 3

/**
 * Merge per-source lists (each already sorted best-first): reserve the top
 * MIN_PER_SOURCE of each source, fill the rest by 24h volume, then sort the
 * result pinned-first, by 24h volume.
 */
export function mergeExternalEvents(lists: ExternalEvent[][]): ExternalEvent[] {
  const picked = new Set<ExternalEvent>()
  for (const list of lists) {
    for (const e of [...list].sort(byPinThenVolume).slice(0, MIN_PER_SOURCE)) picked.add(e)
  }
  const rest = lists
    .flat()
    .filter((e) => !picked.has(e))
    .sort(byPinThenVolume)
  for (const e of rest) {
    if (picked.size >= MAX_MERGED) break
    picked.add(e)
  }
  // Stable sort: play-money (zero-USD) Manifold cards keep their traders order at the end.
  return [...picked].sort(byPinThenVolume).slice(0, MAX_MERGED)
}

/** Throws only when every source fails. */
export async function getExternalSpaceMarkets(): Promise<ExternalEvent[]> {
  const results = await Promise.allSettled([
    getPolymarketSpaceMarkets(),
    getKalshiSpaceMarkets(),
    getManifoldSpaceMarkets(),
  ])
  if (results.every((r) => r.status === 'rejected')) {
    throw new Error('All external market sources failed')
  }
  for (const r of results) {
    if (r.status === 'rejected') console.error('external market source failed:', r.reason)
  }
  return mergeExternalEvents(results.map((r) => (r.status === 'fulfilled' ? r.value : [])))
}
