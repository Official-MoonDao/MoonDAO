import type { NextApiRequest, NextApiResponse } from 'next'
import { settleOpenReferrals } from '@/lib/citizen/referralSettlement'
import { authorizeCronRequest, cronSecretFromRequest } from '@/lib/deprize/reconcile'

export const config = { maxDuration: 300 }

const RUN_BUDGET_MS = 240_000

/**
 * Pays citizens whose referral bought a year. Runs hourly from
 * `.github/workflows/citizen-referral-settle.yml`. Returns 500 when a reward
 * is owed but blocked, which is what raises the alert.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ ok: false, message: 'Method not allowed' })
  }
  const auth = authorizeCronRequest({
    production: process.env.NEXT_PUBLIC_ENV === 'prod',
    expectedSecret: process.env.CRON_SECRET,
    providedSecret: cronSecretFromRequest(req),
  })
  if (!auth.ok) return res.status(auth.status).json({ ok: false, message: auth.message })

  try {
    const report = await settleOpenReferrals(Date.now() + RUN_BUDGET_MS)
    const ok = report.problems.length === 0
    if (!ok) console.error('[cron/citizen-referral-settle]', report)
    return res.status(ok ? 200 : 500).json({ ok, ...report })
  } catch (error) {
    console.error('[cron/citizen-referral-settle]', error)
    return res.status(500).json({ ok: false, message: 'Referral settlement failed' })
  }
}
