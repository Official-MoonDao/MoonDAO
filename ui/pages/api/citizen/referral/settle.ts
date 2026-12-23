import { authMiddleware } from 'middleware/authMiddleware'
import { rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { readReferralCaller } from '@/lib/citizen/referralCaller'
import { settleReferral } from '@/lib/citizen/referralSettlement'

const RECHECK_MS = 3000

/**
 * POST after paying for a year, so the referrer is paid within seconds instead
 * of at the next scheduled run. It carries no claims: the server looks up the
 * caller's own trial and reads the payment from the chain.
 */
async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const caller = await readReferralCaller(req)
  if (!caller) return res.status(401).json({ error: 'Unauthorized' })
  try {
    for (const wallet of caller.wallets) {
      const { status } = await settleReferral(wallet)
      if (status !== 'open') continue
      // The node answering may be a block behind the payment. Look once more.
      await new Promise((resolve) => setTimeout(resolve, RECHECK_MS))
      await settleReferral(wallet)
    }
    return res.status(200).json({ ok: true })
  } catch (err) {
    // The scheduled run picks it up.
    console.error('[citizen-referral] settle failed:', err)
    return res.status(503).json({ error: 'Not settled yet.' })
  }
}

export default withMiddleware(handler, rateLimit, authMiddleware)
