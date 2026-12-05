import { rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { getPoolAuthors, type MatchupAuthor } from '@/lib/contributions/matchupAuthors'
import { getMatchupPool } from '@/lib/contributions/matchupPool'
import { getMatchupRedis, getMatchupStats } from '@/lib/contributions/matchupStore'
import {
  authorKeys,
  computeContributorStandings,
  computeStandings,
  eligibleCards,
  MATCHUP_WINDOW_DAYS,
  MIN_MATCHUPS_FOR_PAYOUT,
  PAYOUT_CUTOFF_FRACTION,
  type MatchupStats,
  type Standing,
} from '@/lib/contributions/matchups'

export type ContributorRow = {
  key: string
  author: MatchupAuthor
  /** Ids into `standings`, most valuable first. */
  entryIds: string[]
  score: number
  share: number | null
  rankedEntries: number
}

export type StandingsResponse = {
  cycleId: number | null
  standings: Standing[]
  /** One row per person, best first. */
  contributors: ContributorRow[]
  totalPicks: number
  /** Matchups draw from contributions this recent, across cycles. */
  windowDays: number
  /** How many contributions matchups currently draw from. */
  windowSize: number
  minMatchups: number
  cutoffFraction: number
  storage: boolean
}

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ message: 'Method not allowed' })
  }

  const redis = getMatchupRedis()
  const emptyStats: MatchupStats = { wins: {}, matchups: {} }
  // Only the open cycle is ranked; older entries in the 90-day window are
  // opponents, not competitors for this cycle's pool.
  const [{ cycleId, cycleRows: pool, rows: inWindow }, stats] = await Promise.all([
    getMatchupPool(),
    redis ? getMatchupStats(redis) : emptyStats,
  ])
  const standings = computeStandings(eligibleCards(pool), stats)
  const authors = await getPoolAuthors(pool)
  const contributors: ContributorRow[] = computeContributorStandings(
    standings,
    authorKeys(pool)
  ).map(({ entries, ...row }) => ({
    ...row,
    author: authors[entries[0].card.id] ?? { name: 'Anonymous', profileUrl: null, image: null },
    entryIds: entries.map((e) => e.card.id),
  }))
  // Every counted pick (including "Neither") adds one matchup to each side.
  const totalPicks = Math.round(Object.values(stats.matchups).reduce((sum, n) => sum + n, 0) / 2)

  res.setHeader('Cache-Control', 's-maxage=15, stale-while-revalidate=60')
  const body: StandingsResponse = {
    cycleId,
    standings,
    contributors,
    totalPicks,
    windowDays: MATCHUP_WINDOW_DAYS,
    windowSize: inWindow.length,
    minMatchups: MIN_MATCHUPS_FOR_PAYOUT,
    cutoffFraction: PAYOUT_CUTOFF_FRACTION,
    storage: !!redis,
  }
  return res.status(200).json(body)
}

export default withMiddleware(handler, rateLimit)
