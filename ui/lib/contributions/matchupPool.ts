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
  /** What matchups draw from: everything submitted in the last 90 days. */
  rows: IdentifiedContribution[]
  /** What the leaderboard ranks: the open cycle's contributions, however old. */
  cycleRows: IdentifiedContribution[]
}

let cached: (Pool & { at: number }) | null = null
let refreshing: Promise<Pool> | null = null

async function readPool(): Promise<Pool> {
  const cycleId = await getCurrentContributionCycle()
  if (cycleId == null) return { cycleId: null, rows: [], cycleRows: [] }
  const entries = await getContributions()
  // An edited entry gets a new id, so its old votes no longer count for it.
  // Without vote storage there are no votes to protect: use the plain keys.
  const redis = getMatchupRedis()
  const { ids, changed } = reviseIds(entries, redis ? await getRevisions(redis) : {})
  if (redis) await saveRevisions(redis, changed)
  const all = entries.map((e) => ({ ...e, id: ids[e.key] }))
  const rows = inMatchupWindow(all, Date.now())
  const cycleRows = all.filter((e) => e.cycleId === cycleId)
  // Don't cache an empty result: it usually means a read failed.
  if (all.length > 0) cached = { at: Date.now(), cycleId, rows, cycleRows }
  return { cycleId, rows, cycleRows }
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
 * Contributions from both stores. Matchups use a rolling 90-day window, so a
 * new quarter starts with last quarter's work to compare against; standings
 * count only the open cycle, the one the Senate reviews next. Empty until the
 * Contributions table is deployed.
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

