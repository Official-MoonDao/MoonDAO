import { authMiddleware } from 'middleware/authMiddleware'
import { rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { readReferralCaller } from '@/lib/citizen/referralCaller'
import { readReferral } from '@/lib/citizen/referralStore'

/**
 * GET whose link started the caller's own free month, so their first payment
 * can name that citizen and the checkout can pay them directly. Null when
 * nobody's did, or when the reward was already handled.
 */
async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
  res.setHeader('Cache-Control', 'private, no-store')
  const caller = await readReferralCaller(req)
  if (!caller) return res.status(401).json({ error: 'Unauthorized' })
  try {
    const records = await Promise.all(caller.wallets.map((wallet) => readReferral(wallet)))
    const open = records.find(
      (record) => record?.status === 'open' && record.tokenId === String(req.query.tokenId)
    )
    return res.status(200).json({ referrer: open?.referrer ?? null })
  } catch (err) {
    console.error('[citizen-referral] referrer lookup failed:', err)
    return res.status(503).json({ error: 'Referrals are unavailable right now.' })
  }
}

export default withMiddleware(handler, rateLimit, authMiddleware)
