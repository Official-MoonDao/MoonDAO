import { rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { evaluationsSinceMs } from '@/lib/contributions/evaluateFirst'
import { getMatchupAuthors, type MatchupAuthor } from '@/lib/contributions/matchupAuthors'
import { getMatchupPool } from '@/lib/contributions/matchupPool'
import {
  countPicksSince,
  getMatchupRedis,
  getMatchupStats,
  getVoterState,
  issueMatchup,
  recordPick,
} from '@/lib/contributions/matchupStore'
import { citizenVoter } from '@/lib/contributions/matchupVoter'
import {
  authorKeys,
  eligibleCards,
  MAX_SKIPS_PER_DAY,
  MAX_VOTES_PER_DAY,
  picksPerEntry,
  selectMatchupPair,
  type MatchupCard,
} from '@/lib/contributions/matchups'
import { gateStartMs } from '@/lib/contributions/submissionGate'

export type MatchupResponse = {
  /** Null when votes can't be saved (storage not configured). */
  matchupId: string | null
  cards: [MatchupCard, MatchupCard] | null
  /** The open cycle the pool comes from, e.g. 20264. */
  cycleId: number | null
  poolSize: number
  votesToday: number
  /** Every pick this voter has made, all time. */
  picksTotal: number
  /** Picks that count toward the submission gate: those made since it went live. */
  gateEvaluations: number
  /** Picks since this voter's latest submission. */
  sinceSubmission: number
  maxVotesPerDay: number
  skipsToday: number
  maxSkipsPerDay: number
  storage: boolean
}

export type PickResponse = {
  votesToday: number
  skipsToday: number
  /** Authors of both contributions, keyed by id; only sent after a counted pick. */
  authors: Record<string, MatchupAuthor> | null
}

// Signed-in Citizens only: the voter is the wallet from the verified session,
// and `voter` in the request only chooses between that user's own wallets.
// GET  ?voter=<wallet>[&exclude=<id>,<id>]  → a fresh pair of contributions to compare
// POST { voter, matchupId, winnerId } → record the pick.
//      winnerId is a contribution id, 'neither' (both lose) or null (skip).
async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store')

  if (req.method === 'GET') {
    const gate = await citizenVoter(req, res, req.query.voter)
    if (!gate.ok)
      return res.status(gate.status).json({ message: gate.message, reason: gate.reason })
    const { voter } = gate

    const redis = getMatchupRedis()
    const { cycleId, rows: pool } = await getMatchupPool()
    // The page loads the next pair while the voter reads the current one.
    // `exclude` is that pair. Prefer two other cards, but don't delete these:
    // with three contributions in the pool, deleting both left nothing to compare.
    const excludeIds =
      typeof req.query.exclude === 'string' ? req.query.exclude.split(',').slice(0, 2) : []
    // A voter never sees their own submissions.
    const cards = eligibleCards(pool, { excludeWallet: voter })

    const [stats, voterState, sinceSubmission] = redis
      ? await Promise.all([
          getMatchupStats(redis),
          getVoterState(redis, voter, gateStartMs()),
          countPicksSince(redis, voter, evaluationsSinceMs(pool, voter, Date.now())),
        ])
      : [
          { wins: {}, matchups: {} },
          {
            judgedPairs: new Set<string>(),
            picksTotal: 0,
            picksSince: 0,
            votesToday: 0,
            skipsToday: 0,
            recentPairs: [] as string[],
          },
          0,
        ]

    const pair = selectMatchupPair(
      cards,
      stats.matchups,
      voterState.judgedPairs,
      excludeIds,
      Math.random,
      authorKeys(pool),
      picksPerEntry(voterState.recentPairs)
    )
    const matchupId =
      pair && redis ? await issueMatchup(redis, voter, pair[0].id, pair[1].id) : null

    const body: MatchupResponse = {
      matchupId,
      cards: pair,
      cycleId,
      poolSize: cards.length,
      votesToday: voterState.votesToday,
      picksTotal: voterState.picksTotal,
      gateEvaluations: voterState.picksSince,
      sinceSubmission,
      maxVotesPerDay: MAX_VOTES_PER_DAY,
      skipsToday: voterState.skipsToday,
      maxSkipsPerDay: MAX_SKIPS_PER_DAY,
      storage: !!redis,
    }
    return res.status(200).json(body)
  }

  if (req.method === 'POST') {
    const { voter: rawVoter, matchupId, winnerId, ignoreDailyLimit } = req.body || {}
    const gate = await citizenVoter(req, res, rawVoter)
    if (!gate.ok)
      return res.status(gate.status).json({ message: gate.message, reason: gate.reason })
    const { voter } = gate
    if (typeof matchupId !== 'string' || !matchupId) {
      return res.status(400).json({ message: 'Missing matchupId' })
    }
    if (winnerId !== null && typeof winnerId !== 'string') {
      return res
        .status(400)
        .json({ message: "winnerId must be a contribution id, 'neither' or null" })
    }

    const redis = getMatchupRedis()
    if (!redis) {
      return res.status(503).json({ message: 'Vote storage is not configured on this deployment.' })
    }

    const result = await recordPick(redis, voter, matchupId, winnerId, {
      // Local testing only: a deployed build always enforces the limit.
      ignoreDailyLimit: ignoreDailyLimit === true && process.env.NODE_ENV === 'development',
    })
    if (!result.ok) return res.status(result.status).json({ message: result.message })

    // Reveal who did the work only once the pick is saved (not on a skip).
    let authors: PickResponse['authors'] = null
    if (winnerId !== null) {
      const { rows: pool } = await getMatchupPool()
      const pair = pool.filter((c) => result.contributionIds.includes(c.id))
      authors = await getMatchupAuthors(pair)
    }
    const body: PickResponse = {
      votesToday: result.votesToday,
      skipsToday: result.skipsToday,
      authors,
    }
    return res.status(200).json(body)
  }

  return res.status(405).json({ message: 'Method not allowed' })
}

export default withMiddleware(handler, rateLimit)
