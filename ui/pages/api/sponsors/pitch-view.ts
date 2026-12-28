import { rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { countPitchView, getDealRedis } from '@/lib/sponsors/dealStore'

/** Counts one reading of a live pitch page. Keeps a number and nothing else. */
async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    res.status(405).end()
    return
  }
  try {
    const redis = getDealRedis()
    if (redis) await countPitchView(redis, req.body?.token)
  } catch (error) {
    // Storage errors quote the command, which holds the link's token.
    console.error('[sponsors/pitch-view] storage request failed:', (error as Error)?.name)
  }
  // The same answer either way, so this cannot be used to test links.
  res.status(204).end()
}

export default withMiddleware(handler, rateLimit)
