import { DEPLOYED_ORIGIN } from 'const/config'
import type { NextApiRequest, NextApiResponse } from 'next'
import { runProfileCare } from '@/lib/citizen/privateProfile/care'
import { queryPlaceholderRow } from '@/lib/citizen/privateProfile/placeholderRow'
import { errorMessage } from '@/lib/citizen/privateProfile/read'
import { citizenExpiry, ownedCitizenId } from '@/lib/citizen/privateProfile/request'
import { profileStorageReady } from '@/lib/citizen/privateProfile/store'
import { authorizeCronRequest, cronSecretFromRequest } from '@/lib/deprize/reconcile'
import { createMoonDaoGmailTransport, opEmail } from '@/lib/nodemailer/nodemailer'

export const config = { maxDuration: 300 }

const RUN_BUDGET_MS = 240_000

/**
 * Runs daily from `.github/workflows/private-profile-care.yml`. The response
 * holds counts and citizen ids, never profile data, because CI logs it.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, message: 'Method not allowed' })
  }
  const auth = authorizeCronRequest({
    production: process.env.NEXT_PUBLIC_ENV === 'prod',
    expectedSecret: process.env.CRON_SECRET,
    providedSecret: cronSecretFromRequest(req),
  })
  if (!auth.ok) return res.status(auth.status).json({ ok: false, message: auth.message })
  // Nothing is stored until Europe opens, so there is nothing to look after.
  if (!profileStorageReady()) return res.status(200).json({ ok: true, skipped: 'not configured' })

  try {
    const report = await runProfileCare(
      {
        now: Date.now,
        ownedCitizenId,
        isPlaceholder: queryPlaceholderRow,
        citizenExpiry,
        origin: DEPLOYED_ORIGIN,
        sendMail: async (mail) => {
          await createMoonDaoGmailTransport().sendMail({ from: opEmail, ...mail })
        },
      },
      Date.now() + RUN_BUDGET_MS
    )
    const ok = report.problems.length === 0
    if (!ok) console.error('[cron/private-profile-care]', report)
    return res.status(ok ? 200 : 500).json({ ok, ...report })
  } catch (error) {
    console.error('[cron/private-profile-care]', errorMessage(error))
    return res.status(500).json({ ok: false, message: 'Private profile upkeep failed' })
  }
}
