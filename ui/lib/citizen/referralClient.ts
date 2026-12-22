import { getAccessToken } from '@privy-io/react-auth'
import type { ReferralSummaryStatus } from '@/lib/citizen/referralTrial'

/** Browser calls to the referral API. Each one sends the Privy bearer token. */

export type ReferralOverview = {
  /** What one yearly signup pays today. Null when the price could not be read. */
  rewardWei: string | null
  earnedWei: string
  referrals: {
    citizenId: string
    /** Empty when the profile could not be read. */
    name: string
    image: string
    startedAt: number
    trialEndsAt: number
    status: ReferralSummaryStatus
    rewardWei: string | null
    payoutTx: string | null
    /** When the reward was sent, in Unix seconds. */
    paidAt: number | null
  }[]
}

async function callReferralApi(path: string, method: 'GET' | 'POST'): Promise<Response | null> {
  const token = await getAccessToken().catch(() => null)
  if (!token) return null
  return fetch(`/api/citizen/referral/${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}` },
    keepalive: method === 'POST',
  })
}

export async function fetchReferralOverview(): Promise<ReferralOverview | null> {
  const res = await callReferralApi('status', 'GET')
  return res?.ok ? ((await res.json()) as ReferralOverview) : null
}

const SETTLE_WAIT_MS = 4000

/** Ask the server to pay this citizen's referrer. Never throws or waits long. */
export async function settleReferralSoon(): Promise<void> {
  await Promise.race([
    callReferralApi('settle', 'POST').catch(() => null),
    new Promise((resolve) => setTimeout(resolve, SETTLE_WAIT_MS)),
  ])
}
