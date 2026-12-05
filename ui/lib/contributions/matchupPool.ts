//server-side only
import { getContributions } from './getContributions'
import { getCurrentContributionCycle } from './getOnchainContributions'
import { getMatchupRedis, getRevisions, saveRevisions } from './matchupStore'
import { inMatchupWindow, reviseIds, type IdentifiedContribution } from './matchups'

// Matchup requests arrive one pick at a time, so keep the pool in memory. After
// a minute the cached copy is still served while a fresh one loads in the
// background, so no voter waits on a re-read of both stores.
const POOL_FRESH_MS = 60 * 1000
const POOL_MAX_STALE_MS = 10 * 60 * 1000

type Pool = {
  /** The open cycle, e.g. 20264. */
  cycleId: number | null
  /** Everything submitted in the last 90 days: what matchups draw from and the leaderboard ranks. */
  rows: IdentifiedContribution[]
}

let cached: (Pool & { at: number }) | null = null
let refreshing: Promise<Pool> | null = null

async function readPool(): Promise<Pool> {
  const cycleId = await getCurrentContributionCycle()
  if (cycleId == null) return { cycleId: null, rows: [] }
  const entries = await getContributions()
  // An edited entry gets a new id, so its old votes no longer count for it.
  // Without vote storage there are no votes to protect: use the plain keys.
  const redis = getMatchupRedis()
  const { ids, changed } = reviseIds(entries, redis ? await getRevisions(redis) : {})
  if (redis) await saveRevisions(redis, changed)
  const all = entries.map((e) => ({ ...e, id: ids[e.key] }))
  const rows = inMatchupWindow(all, Date.now())
  // Don't cache an empty result: it usually means a read failed.
  if (all.length > 0) cached = { at: Date.now(), cycleId, rows }
  return { cycleId, rows }
}

function refresh(): Promise<Pool> {
  if (!refreshing) {
    refreshing = readPool().finally(() => {
      refreshing = null
    })
  }
  return refreshing
}

/**
 * Contributions from both stores, submitted in the last 90 days whatever their
 * cycle. Matchups and standings both use this rolling window, so neither
 * empties out when a new quarter opens. Empty until the Contributions table
 * is deployed.
 */
export async function getMatchupPool(): Promise<Pool> {
  const age = cached ? Date.now() - cached.at : Infinity
  if (cached && age < POOL_FRESH_MS) return cached
  if (cached && age < POOL_MAX_STALE_MS) {
    refresh().catch((err) => console.error('[matchupPool] refresh failed:', err))
    return cached
  }
  return refresh()
}

