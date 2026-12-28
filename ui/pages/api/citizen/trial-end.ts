import { rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { readTrialEnd } from '@/lib/citizen/trialSettlement'

/**
 * GET /api/citizen/trial-end?tokenId=270
 * Returns `{ trialEndsAt }`: the unix second a citizen's free month ends, or null.
 * The month's length is already visible on chain, so this needs no sign-in.
 */
async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'no-store')

  if (req.method !== 'GET') return res.status(405).json({ message: 'Method Not Allowed' })

  const { tokenId } = req.query
  if (typeof tokenId !== 'string' || !/^\d{1,12}$/.test(tokenId)) {
    return res.status(400).json({ message: 'Invalid tokenId' })
  }

  try {
    return res.status(200).json({ trialEndsAt: await readTrialEnd(tokenId) })
  } catch (error) {
    console.error('[citizen-trial-end] lookup failed:', error)
    return res.status(503).json({ message: 'Could not check the free month' })
  }
}

export default withMiddleware(handler, rateLimit)
