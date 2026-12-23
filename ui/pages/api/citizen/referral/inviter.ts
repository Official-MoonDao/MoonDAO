import { setCDNCacheHeaders } from 'middleware/cacheHeaders'
import { rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { readInviter } from '@/lib/citizen/inviter'

/** GET the public name and picture of a citizen, for "Ryan invited you". */
async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
  const wallet = typeof req.query.wallet === 'string' ? req.query.wallet : ''
  try {
    const inviter = await readInviter({ wallet })
    if (!inviter) return res.status(404).json({ error: 'No citizen found' })
    setCDNCacheHeaders(res, 300, 600)
    return res.status(200).json({ name: inviter.name, image: inviter.image })
  } catch (err) {
    console.error('[citizen-referral] inviter lookup failed:', err)
    return res.status(503).json({ error: 'Lookup failed' })
  }
}

export default withMiddleware(handler, rateLimit)
