//server-side only
import { getMatchupPool } from './matchupPool'
import { getMatchupRedis, getMatchupStats, getVoterCounts } from './matchupStore'
import {
  authorKeys,
  computeContributorStandings,
  computeStandings,
  eligibleCards,
  type MatchupStats,
} from './matchups'

/** How the last 90 days of contributions rank, by entry and by person. */
export async function getStandings() {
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
  const contributors = computeContributorStandings(standings, authorKeys(pool))
  return { cycleId, pool, stats, standings, contributors, storage: !!redis }
}
