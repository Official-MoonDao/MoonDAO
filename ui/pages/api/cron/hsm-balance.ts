import type { NextApiRequest, NextApiResponse } from 'next'
import { authorizeCronRequest, cronSecretFromRequest } from '@/lib/deprize/reconcile'
import { checkHsmArbitrumBalance } from '@/lib/oracle/hsmBalance'

export const config = {
  maxDuration: 30,
}

/**
 * Read-only balance check for the Arbitrum GCP HSM signer.
 * Polled daily by `.github/workflows/hsm-balance-monitor.yml` so operators get
 * an early warning below 0.03 ETH before users hit the 0.01 ETH oracle floor.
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
    const result = await checkHsmArbitrumBalance()
    if (result.low) {
      console.warn('[cron/hsm-balance]', result.warning, {
        address: result.address,
        chainId: result.chainId,
        balanceEth: result.balanceEth,
        thresholdEth: result.thresholdEth,
      })
    }
    return res.status(200).json({ ok: true, ...result })
  } catch (error) {
    console.error('[cron/hsm-balance]', error)
    return res.status(500).json({
      ok: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    })
  }
}
