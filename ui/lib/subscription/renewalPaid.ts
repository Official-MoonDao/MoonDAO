import type { SubscriptionType } from './renewSubscription'

// The dialog reloads the page once a renewal is paid, which drops any message it
// shows. This carries the fact across that reload, in this tab only.
const KEY = 'moondao.renewalPaid'
const TTL_MS = 5 * 60 * 1000

/** `endedAt` is the end date from before the payment, in seconds. */
export function rememberRenewalPaid(type: SubscriptionType, tokenId: string, endedAt: number) {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ type, tokenId, endedAt, ts: Date.now() }))
  } catch {
    // No storage, no message. The page still shows the new date.
  }
}

/**
 * Answers once, on the first page load after this membership was paid for. A page
 * that still has the end date from before the payment was read too early.
 */
export function takeRenewalPaid(
  type: SubscriptionType,
  tokenId: string
): { endedAt: number } | null {
  try {
    const paid = JSON.parse(window.sessionStorage.getItem(KEY) ?? 'null')
    if (paid?.type !== type || paid?.tokenId !== tokenId) return null
    window.sessionStorage.removeItem(KEY)
    return Date.now() - paid.ts < TTL_MS ? { endedAt: Number(paid.endedAt) || 0 } : null
  } catch {
    return null
  }
}

// A payment that was handed to the wallet and has not come back yet. A phone can
// reload the page while the wallet is open, and the new end date is not on chain
// until the payment lands, so nothing else says that it may be on its way. Kept
// for every tab, because a wallet often returns to a new one.
const STARTED_KEY = 'moondao.renewalStarted'
const STARTED_TTL_MS = 10 * 60 * 1000

/** `endsAt` is the end date before this payment, in seconds. */
export function rememberRenewalStarted(type: SubscriptionType, tokenId: string, endsAt: number) {
  try {
    window.localStorage.setItem(
      STARTED_KEY,
      JSON.stringify({ type, tokenId, endsAt, ts: Date.now() })
    )
  } catch {
    // No storage, no warning.
  }
}

export function forgetRenewalStarted() {
  try {
    window.localStorage.removeItem(STARTED_KEY)
  } catch {
    // Nothing was stored.
  }
}

/** Whether a payment for this membership was started and its end date has not moved since. */
export function renewalMayBeOnItsWay(
  type: SubscriptionType,
  tokenId: string,
  endsAt: number
): boolean {
  try {
    const started = JSON.parse(window.localStorage.getItem(STARTED_KEY) ?? 'null')
    return (
      started?.type === type &&
      started?.tokenId === tokenId &&
      started?.endsAt === endsAt &&
      Date.now() - started.ts < STARTED_TTL_MS
    )
  } catch {
    return false
  }
}
