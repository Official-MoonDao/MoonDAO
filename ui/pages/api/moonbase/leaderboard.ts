/**
 * The My Moonbase leaderboard.
 *
 *   GET ?board=week|all   the top bases by Base Score, this week or standing
 *
 * Public. A row carries a base's share id, its public name and its score, the
 * same things its share link shows, and only for builders who joined.
 * Answers `enabled: false` when Redis is not configured, so the panel hides
 * the board instead of showing an error.
 */
import { rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { baseRedis } from '@/lib/my-moonbase/baseStore'
import { scoreWeek, scoreWeekEndsMs } from '@/lib/my-moonbase/score'
import { readScoreBoard, type BoardRow, type ScoreBoardName } from '@/lib/my-moonbase/scoreStore'

export type LeaderboardResponse = {
  enabled: boolean
  board: ScoreBoardName
  /** When this week's board closes, in ms. */
  endsAt: number
  top: BoardRow[]
  total: number
}

async function handler(req: NextApiRequest, res: NextApiResponse<LeaderboardResponse | { error: string }>) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  const board: ScoreBoardName = req.query.board === 'all' ? 'all' : 'week'
  const week = scoreWeek(Date.now())
  const empty = { board, endsAt: scoreWeekEndsMs(week), top: [], total: 0 }
  const redis = baseRedis()
  if (!redis) {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(200).json({ enabled: false, ...empty })
  }
  try {
    const { top, total } = await readScoreBoard(redis, board, week)
    res.setHeader('Cache-Control', 'public, s-maxage=20, stale-while-revalidate=60')
    return res.status(200).json({ enabled: true, ...empty, top, total })
  } catch (err) {
    console.error('[my-moonbase] leaderboard read failed', err)
    res.setHeader('Cache-Control', 'no-store')
    return res.status(200).json({ enabled: true, ...empty })
  }
}

export default withMiddleware(handler, rateLimit)
