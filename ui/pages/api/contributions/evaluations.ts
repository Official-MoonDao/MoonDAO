import { rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { evaluationsSinceMs } from '@/lib/contributions/evaluateFirst'
import { getMatchupPool } from '@/lib/contributions/matchupPool'
import { countPicksSince, getMatchupRedis, getVoterState } from '@/lib/contributions/matchupStore'
import { citizenVoter } from '@/lib/contributions/matchupVoter'
import { eligibleCards, MAX_VOTES_PER_DAY } from '@/lib/contributions/matchups'
import { gateStartMs } from '@/lib/contributions/submissionGate'

export type EvaluationsResponse = {
  /** Every pick this voter has made, all time. */
  picksTotal: number
  /** Picks that count toward the submission gate: those made since it went live. */
  gateEvaluations: number
  /** Picks since this voter's latest submission. */
  sinceSubmission: number
  /** False when there is nothing for them to judge right now. */
  canEvaluate: boolean
}

// How many evaluations a signed-in Citizen has made. Unlike the matchup route,
// asking does not deal a pair.
async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'GET') return res.status(405).json({ message: 'Method not allowed' })

  const gate = await citizenVoter(req, res, req.query.voter)
  if (!gate.ok) return res.status(gate.status).json({ message: gate.message, reason: gate.reason })

  const redis = getMatchupRedis()
  if (!redis) return res.status(503).json({ message: 'Vote storage is not configured.' })

  const { voter } = gate
  const { rows: pool } = await getMatchupPool()
  const [state, sinceSubmission] = await Promise.all([
    getVoterState(redis, voter, gateStartMs()),
    countPicksSince(redis, voter, evaluationsSinceMs(pool, voter, Date.now())),
  ])
  const body: EvaluationsResponse = {
    picksTotal: state.picksTotal,
    gateEvaluations: state.picksSince,
    sinceSubmission,
    canEvaluate:
      eligibleCards(pool, { excludeWallet: voter }).length >= 2 &&
      state.votesToday < MAX_VOTES_PER_DAY,
  }
  return res.status(200).json(body)
}

export default withMiddleware(handler, rateLimit)
