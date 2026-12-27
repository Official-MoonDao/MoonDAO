import useSWR from 'swr'
import {
  CITIZENSHIP_RENEWAL_ALERT_DAYS,
  daysUntilCitizenshipExpiry,
  renewalAlertDays,
} from './citizenSubscription'
import { TRIAL_ENDING_DAY } from './renewalCoverage'

async function fetchTrialEnd(url: string): Promise<number | null> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Free month lookup failed (${res.status})`)
  const { trialEndsAt } = await res.json()
  return typeof trialEndsAt === 'number' ? trialEndsAt : null
}

/**
 * Days before the end at which this citizen's renewal alert starts. `undefined`
 * while that is still being looked up. A failed lookup counts as a paid year, so
 * a paying member never misses the alert.
 */
export function useRenewalAlertDays(
  tokenId?: string | number | null,
  expiresAt?: number
): number | undefined {
  const daysLeft = daysUntilCitizenshipExpiry(expiresAt)
  // Outside this range both kinds of member see the same thing.
  const matters =
    daysLeft !== null && daysLeft > TRIAL_ENDING_DAY && daysLeft <= CITIZENSHIP_RENEWAL_ALERT_DAYS
  const { data, error } = useSWR(
    matters && tokenId ? `/api/citizen/trial-end?tokenId=${tokenId}` : null,
    fetchTrialEnd,
    { revalidateOnFocus: false }
  )

  if (!matters || expiresAt === undefined) return CITIZENSHIP_RENEWAL_ALERT_DAYS
  if (data !== undefined) return renewalAlertDays(expiresAt, data)
  return error ? CITIZENSHIP_RENEWAL_ALERT_DAYS : undefined
}
