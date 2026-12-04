//server-side only
import { getContributions } from './getContributions'
import { getCurrentContributionCycle } from './getOnchainContributions'
import type { IdentifiedContribution } from './matchups'

// Matchup requests arrive one pick at a time, so keep the pool for a minute
// instead of re-reading both stores on every request.
const POOL_TTL_MS = 60 * 1000

let cached: { at: number; cycleId: number; rows: IdentifiedContribution[] } | null = null

/**
 * The open cycle's contributions, onchain and archived: the ones the Senate
 * will review next. Empty until the Contributions table is deployed.
 */
export async function getMatchupPool(): Promise<{
  cycleId: number | null
  rows: IdentifiedContribution[]
}> {
  if (cached && Date.now() - cached.at < POOL_TTL_MS) return cached
  const cycleId = await getCurrentContributionCycle()
  if (cycleId == null) return { cycleId: null, rows: [] }
  const rows = (await getContributions({ cycleId })).map((e) => ({ ...e, id: e.key }))
  // Don't cache an empty result: it usually means a read failed.
  if (rows.length > 0) cached = { at: Date.now(), cycleId, rows }
  return { cycleId, rows }
}

// Anonymous voters get a client-generated id; signed-in voters use their wallet.
export function parseVoterId(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const v = value.trim().toLowerCase()
  return /^(0x[a-f0-9]{40}|anon-[a-z0-9-]{8,64})$/.test(v) ? v : null
}
