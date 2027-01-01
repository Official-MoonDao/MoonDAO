import { OPEN_FIELD_PROJECT_ID } from '@/lib/deprize/competitions'
import { mergeLiveMarket } from '@/lib/deprize/goal-market'
import { SEED_ATLAS } from '@/lib/lunar-atlas/seed'

export type LiveOdds =
  | (NonNullable<Parameters<typeof mergeLiveMarket>[1]> & { loading?: boolean })
  | undefined

export type RaceRow = { id: string; label: string; odds: number }

export type RaceReading = {
  /** Every named entrant, most likely first. */
  rows: RaceRow[]
  /** Where the numbers come from: the open market, a closed one, or the dated forecast. */
  source: 'live' | 'final' | 'forecast'
  /** The day the forecast was written, for `source: 'forecast'`. */
  forecastDate: string
}

/**
 * The chances in one race of the Moon Base atlas: live market prices when its
 * market is open, otherwise the atlas's own dated forecast.
 */
export function readRace(
  goalId: string,
  live: LiveOdds,
  names: Record<string, string> = {}
): RaceReading {
  const goal = SEED_ATLAS.sharedGoals.find((g) => g.id === goalId)
  const merged = goal && mergeLiveMarket(goal, live)
  const market = merged?.market
  const priced = !!merged && merged !== goal && !!live?.oddsByProjectId
  const rows: RaceRow[] = []
  for (const [id, odds] of Object.entries(market?.impliedOdds ?? {})) {
    if (!Number.isFinite(odds) || id === OPEN_FIELD_PROJECT_ID) continue
    const project = SEED_ATLAS.projects.find((p) => p.id === id)
    const org = project && SEED_ATLAS.organizations.find((o) => o.id === project.orgId)
    rows.push({ id, label: names[id] ?? org?.name ?? project?.name ?? id, odds })
  }
  rows.sort((a, b) => b.odds - a.odds)
  return {
    rows,
    source: !priced ? 'forecast' : market?.status === 'live' ? 'live' : 'final',
    forecastDate: SEED_ATLAS.updatedAt,
  }
}

/** The top three, or the top two and `keepId` when it is further down. */
export function raceLeaders(rows: RaceRow[], keepId?: string): RaceRow[] {
  const at = keepId ? rows.findIndex((r) => r.id === keepId) : -1
  return at > 2 ? [...rows.slice(0, 2), rows[at]] : rows.slice(0, 3)
}
