/**
 * The Base Score of the caller's saved My Moonbase.
 *
 *   POST { wallet, listed? }   score the base saved under `wallet`, keep the score, and
 *                              answer with it and where it stands on the boards.
 *                              `listed: true` puts the base on the leaderboard and
 *                              `listed: false` takes it off; left out, it stays as it was.
 *
 * Needs a Privy session that owns `wallet`. Guests are admitted, as they are
 * for saving. The score is worked out here from the saved layout and the
 * predictions on chain; the browser sends nothing that is counted.
 */
import { guestAuthMiddleware } from 'middleware/authMiddleware'
import { getTrustedClientIp, rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { baseCallerWallet } from '@/lib/my-moonbase/baseAuth'
import { baseRedis } from '@/lib/my-moonbase/baseStore'
import { scoreWeek } from '@/lib/my-moonbase/score'
import { scoreSavedBase } from '@/lib/my-moonbase/scoreServer'
import { isListed, rankOn, recordScore, scoreLimiter } from '@/lib/my-moonbase/scoreStore'

async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  const redis = baseRedis()
  if (!redis) return res.status(501).json({ error: 'Scores are not set up on this server.' })

  try {
    const wallet = await baseCallerWallet(req, redis, req.body?.wallet)
    if (!wallet) return res.status(401).json({ error: 'Sign in again to score your base.' })

    const limited = await scoreLimiter(redis).limit(`${wallet}:${getTrustedClientIp(req)}`)
    if (!limited.success) {
      return res.status(429).json({ error: 'Scoring too often. Try again in a few minutes.' })
    }

    const now = Date.now()
    const scored = await scoreSavedBase(redis, wallet, now)
    if (!scored) return res.status(404).json({ error: 'No saved base to score yet.' })

    const week = scoreWeek(now)
    const wanted = req.body?.listed
    const listed = typeof wanted === 'boolean' ? wanted : await isListed(redis, scored.id)
    await recordScore(
      redis,
      scored.id,
      {
        name: scored.name,
        score: scored.score.total,
        percent: scored.percent,
        races: scored.races,
        at: now,
      },
      listed,
      week
    )
    const [weekly, all] = await Promise.all([
      rankOn(redis, 'week', week, scored.score.total),
      rankOn(redis, 'all', week, scored.score.total),
    ])
    return res.status(200).json({
      id: scored.id,
      // The name the board shows this base under.
      name: scored.name,
      listed,
      score: scored.score,
      percent: scored.percent,
      races: scored.races,
      totalRaces: scored.totalRaces,
      // Where this score stands. For a base that is not listed, where it would.
      rank: { week: weekly, all },
    })
  } catch (err) {
    console.error('[my-moonbase] scoring failed', err)
    return res.status(503).json({ error: 'Could not read your predictions. Try again.' })
  }
}

export default withMiddleware(handler, guestAuthMiddleware, rateLimit)
