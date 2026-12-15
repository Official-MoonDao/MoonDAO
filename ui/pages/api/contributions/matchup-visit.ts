import { rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { getMatchupRedis, recordGateOutcome } from '@/lib/contributions/matchupStore'
import { citizenVoter } from '@/lib/contributions/matchupVoter'
import { gateOutcome } from '@/lib/contributions/matchups'

// POST { voter } → tally one visit to the matchups on /contributions by what the gate decided
// for it. The page sends this once per load. It is a diagnostic, never a
// reason to fail the page, so it always answers 204.
async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method not allowed' })
  }
  try {
    const redis = getMatchupRedis()
    if (redis) {
      const gate = await citizenVoter(req, res, req.body?.voter)
      await recordGateOutcome(redis, gateOutcome(gate), gate.ok ? gate.voter : undefined)
    }
  } catch (err) {
    console.error('[matchup-visit] could not record the visit:', err)
  }
  res.status(204).end()
}

export default withMiddleware(handler, rateLimit)
