import type { NextApiRequest, NextApiResponse } from 'next'
import { authorizeRenewalCron } from '@/lib/citizen/renewalCronAuth'
import {
  CloseCycleRefusal,
  isCloseDue,
  prepareClose,
  proposePrepared,
  type ClosePlan,
} from '@/lib/contributions/closeCycle'

export const config = {
  maxDuration: 60,
}

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

function providedSecret(req: NextApiRequest): string | undefined {
  const authHeader = first(req.headers.authorization)
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined
  return bearer || first(req.headers['x-cron-secret']) || first(req.query.secret)
}

function refusalMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Refused'
}

function dryRunBody(plan: ClosePlan) {
  return {
    ok: true as const,
    mode: 'dry-run' as const,
    live: false as const,
    current: plan.current,
    next: plan.next,
    quarterEnd: plan.quarterEnd,
    due: isCloseDue(plan.quarterEnd),
    pending: plan.pending,
    safeUrl: plan.safeUrl,
    calldata: plan.calldata,
    transactionBuilder: plan.transactionBuilder,
  }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ message: 'Method not allowed' })
  }

  const auth = authorizeRenewalCron(process.env.CRON_SECRET, providedSecret(req))
  if (!auth.ok) {
    return res.status(auth.status).json(auth.body)
  }

  const live = first(req.query.live) === '1'

  let plan: ClosePlan
  try {
    plan = await prepareClose({})
  } catch (error) {
    if (error instanceof CloseCycleRefusal) {
      return res.status(409).json({ ok: false, error: refusalMessage(error) })
    }
    console.error('[cron/contributions-quarter-close]', error)
    return res.status(502).json({ ok: false, error: 'Could not read the close' })
  }

  if (!live) {
    return res.status(200).json(dryRunBody(plan))
  }

  // The schedule repeats daily, so these two are normal days, not failures.
  if (plan.pending) {
    return res.status(200).json({ ...dryRunBody(plan), mode: 'already-pending', live: true })
  }
  if (!isCloseDue(plan.quarterEnd)) {
    return res.status(200).json({ ...dryRunBody(plan), mode: 'not-due', live: true })
  }

  try {
    const proposed = await proposePrepared(plan)
    return res.status(200).json({
      ...dryRunBody(plan),
      mode: 'proposed',
      live: true,
      safeUrl: proposed.safeUrl,
      safeTxHash: proposed.safeTxHash,
    })
  } catch (error) {
    // The plan is sound, only the proposal failed, so send it back for a signer
    // to import by hand.
    const manual = { safeUrl: plan.safeUrl, transactionBuilder: plan.transactionBuilder }
    if (error instanceof CloseCycleRefusal) {
      return res.status(409).json({ ok: false, error: refusalMessage(error), ...manual })
    }
    console.error('[cron/contributions-quarter-close]', error)
    return res.status(502).json({ ok: false, error: 'Could not propose the close', ...manual })
  }
}
