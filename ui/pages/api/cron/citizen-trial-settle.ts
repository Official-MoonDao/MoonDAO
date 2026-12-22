import type { NextApiRequest, NextApiResponse } from 'next'
import { listPendingTrials, settleTrial } from '@/lib/citizen/trialSettlement'
import { authorizeCronRequest, cronSecretFromRequest } from '@/lib/deprize/reconcile'
import { createHSMWallet } from '@/lib/google/hsm-signer'

export const config = {
  maxDuration: 300,
}

const MAX_PER_RUN = 20

/**
 * Finishes free-trial citizen mints whose cancel, renew, or DiscountList
 * removal failed after the mint. Until a trial settles the recipient holds a
 * free year and can renew for free, so this runs hourly from
 * `.github/workflows/citizen-trial-settle.yml` and returns 500 while any
 * trial is still unsettled, which is what raises the alert.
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
  if (!auth.ok) {
    return res.status(auth.status).json({ ok: false, message: auth.message })
  }

  try {
    const pending = await listPendingTrials()
    if (pending.length === 0) return res.status(200).json({ ok: true, pending: 0, settled: 0 })

    const account = await createHSMWallet()
    const failed: Array<{ address: string; tokenId: string; attempts: number; error: string }> = []
    let settled = 0
    for (const trial of pending.slice(0, MAX_PER_RUN)) {
      const result = await settleTrial(trial, account)
      if (result.settled) {
        settled++
      } else {
        failed.push({
          address: trial.address,
          tokenId: trial.tokenId,
          attempts: trial.attempts + 1,
          error: result.error,
        })
      }
    }
    const remaining = pending.length - settled
    const body = { ok: remaining === 0, pending: pending.length, settled, remaining, failed }
    if (remaining > 0) console.error('[cron/citizen-trial-settle]', body)
    return res.status(remaining > 0 ? 500 : 200).json(body)
  } catch (error) {
    console.error('[cron/citizen-trial-settle]', error)
    return res.status(500).json({
      ok: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    })
  }
}
