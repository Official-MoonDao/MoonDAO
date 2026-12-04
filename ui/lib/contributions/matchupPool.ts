//server-side only
import { getContributions } from './getContributions'
import { getCurrentContributionCycle } from './getOnchainContributions'
import type { IdentifiedContribution } from './matchups'

// Matchup requests arrive one pick at a time, so keep the pool in memory. After
// a minute the cached copy is still served while a fresh one loads in the
// background, so no voter waits on a re-read of both stores.
const POOL_FRESH_MS = 60 * 1000
const POOL_MAX_STALE_MS = 10 * 60 * 1000

type Pool = { cycleId: number | null; rows: IdentifiedContribution[] }

let cached: (Pool & { at: number }) | null = null
let refreshing: Promise<Pool> | null = null

async function readPool(): Promise<Pool> {
  const cycleId = await getCurrentContributionCycle()
  if (cycleId == null) return { cycleId: null, rows: [] }
  const rows = (await getContributions({ cycleId })).map((e) => ({ ...e, id: e.key }))
  // Don't cache an empty result: it usually means a read failed.
  if (rows.length > 0) cached = { at: Date.now(), cycleId, rows }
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
 * The open cycle's contributions, onchain and archived: the ones the Senate
 * will review next. Empty until the Contributions table is deployed.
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

// Anonymous voters get a client-generated id; signed-in voters use their wallet.
export function parseVoterId(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const v = value.trim().toLowerCase()
  return /^(0x[a-f0-9]{40}|anon-[a-z0-9-]{8,64})$/.test(v) ? v : null
}
