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
