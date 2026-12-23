import { rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { errorMessage, searchPublicProfileIds } from '@/lib/citizen/privateProfile/read'

/** Ids of public off-chain profiles matching `q`. Hidden ones never match. */
async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
  const query = typeof req.query.q === 'string' ? req.query.q.slice(0, 100) : ''
  try {
    const ids = await searchPublicProfileIds(query)
    res.setHeader('Cache-Control', 's-maxage=30')
    return res.status(200).json({ ids })
  } catch (error) {
    console.error('[private-profile] search failed:', errorMessage(error))
    return res.status(200).json({ ids: [] })
  }
}

export default withMiddleware(handler, rateLimit)
