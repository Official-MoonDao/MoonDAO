import { rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { getPoolAuthors, type MatchupAuthor } from '@/lib/contributions/matchupAuthors'
import { getMatchupPool } from '@/lib/contributions/matchupPool'
import { getMatchupRedis, getMatchupStats, getVoterCounts } from '@/lib/contributions/matchupStore'
import {
  authorKeys,
  computeContributorStandings,
  computeStandings,
  eligibleCards,
  MATCHUP_WINDOW_DAYS,
  MIN_MATCHUPS_FOR_PAYOUT,
  MIN_VOTERS_FOR_PAYOUT,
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
  /** The open cycle, for the reward pool figure. Standings are not limited to it. */
  cycleId: number | null
  standings: Standing[]
  /** One row per person, best first. */
  contributors: ContributorRow[]
  totalPicks: number
  /** Matchups and standings cover contributions this recent, across cycles. */
  windowDays: number
  minMatchups: number
  /** Distinct voters an entry needs before it is ranked. */
  minVoters: number
  cutoffFraction: number
  storage: boolean
}

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ message: 'Method not allowed' })
  }

  const redis = getMatchupRedis()
  const emptyStats: MatchupStats = { wins: {}, matchups: {} }
  const [{ cycleId, rows: pool }, stats] = await Promise.all([
    getMatchupPool(),
    redis ? getMatchupStats(redis) : emptyStats,
  ])
  const cards = eligibleCards(pool)
  const voters = redis
    ? await getVoterCounts(
        redis,
        cards.map((c) => c.id)
      )
    : {}
  const standings = computeStandings(cards, { ...stats, voters })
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
    minMatchups: MIN_MATCHUPS_FOR_PAYOUT,
    minVoters: MIN_VOTERS_FOR_PAYOUT,
    cutoffFraction: PAYOUT_CUTOFF_FRACTION,
    storage: !!redis,
  }
  return res.status(200).json(body)
}

export default withMiddleware(handler, rateLimit)
