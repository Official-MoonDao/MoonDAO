import { isUntrackedAddress } from '../layout/fullscreenPaths'
import type { OnrampProvider } from './providerSelection'

/**
 * Short-lived breadcrumb used to return a user to the page they were funding
 * from after a fiat onramp.
 *
 * Privy's in-app fiat onramp (Stripe / Meld / MoonPay) exposes no return-URL
 * option, and a provider's KYC / 3-D Secure step can perform a top-level
 * browser redirect. When that happens the user is dropped back at the site
 * root instead of the flow they were in (e.g. citizen creation), losing their
 * place. We persist the originating path right before opening the widget and,
 * on the next full page load, send the user back there (see OnrampReturnHandler).
 *
 * localStorage (not sessionStorage) is used so the breadcrumb survives a
 * provider redirect that returns in a new tab. A short TTL bounds staleness so
 * an abandoned attempt can't redirect the user much later.
 */

const KEY = 'moondao.onrampReturn'
const INTENT_KEY = 'moondao.onrampReturnIntent'
// Matches the onramp balance-poll window (see MoonPayOnramp pollMaxMinutes).
const TTL_MS = 45 * 60 * 1000

type OnrampReturn = { path: string; ts: number }

export type CardSwapRequest = { idempotencyKey: string; usdcAmount: string }

export type OnrampReturnIntent = {
  address: string
  chainSlug: string
  context?: string
  provider?: OnrampProvider
  /** Card checkout bought USDC that still needs to be swapped to ETH after a redirect. */
  autoSwap?: boolean
  baselineUsdc?: number
  targetUsdc?: number
  /** The conversion already asked for. Repeating it exactly never converts twice. */
  swap?: CardSwapRequest
  ts: number
}

export function sanitizeDefaultOnrampReturn(pathname: string, search: string): string {
  if (!search) return pathname
  const params = new URLSearchParams(search)
  params.delete('fundProject')
  params.delete('onrampSuccess')
  const query = params.toString()
  return query ? `${pathname}?${query}` : pathname
}

export function onrampResumePath(returnPath: string, currentPath: string): string | null {
  const [pathname, query] = returnPath.split(/[?#]/)
  const [current, currentQuery] = currentPath.split(/[?#]/)
  const returnParams = new URLSearchParams(query)
  const funding =
    pathname.startsWith('/deprize/') &&
    returnParams.has('fundProject') &&
    !returnParams.has('outcome')
  // A race page can host several checkouts. Reopen its specific funding form
  // even after returning to that page, but never override an explicit return.
  if (funding && new URLSearchParams(currentQuery).has('onrampSuccess')) return null
  if (!funding && pathname === current) return null
  return `${returnPath}${returnPath.includes('?') ? '&' : '?'}onrampSuccess=true`
}

export function mergeOnrampReloadUrl(currentHref: string, redirectUrl?: string): string {
  const url = new URL(currentHref)
  if (redirectUrl) {
    try {
      const target = new URL(redirectUrl, url.origin)
      if (target.searchParams.has('fundProject')) {
        url.searchParams.delete('outcome')
        url.searchParams.delete('amount')
      } else if (target.searchParams.has('outcome')) {
        url.searchParams.delete('fundProject')
        url.searchParams.delete('amount')
      }
      target.searchParams.forEach((value, key) => {
        url.searchParams.set(key, value)
      })
      if (target.hash && !url.hash) {
        url.hash = target.hash
      }
    } catch {
      // Fall back to the current URL when redirectUrl cannot be parsed.
    }
  }
  url.searchParams.set('onrampSuccess', 'true')
  return url.toString()
}

/**
 * Remember the current location so we can return here after the onramp. Pass an
 * explicit path to override the default (current pathname + query). A return to
 * the site root is never stored — there is nothing to resume there.
 */
export function setOnrampReturn(path?: string): void {
  if (typeof window === 'undefined') return
  try {
    const target =
      path || sanitizeDefaultOnrampReturn(window.location.pathname, window.location.search)
    // Coming back would be an in-app move from a page that has analytics loaded.
    if (!target || target === '/' || isUntrackedAddress(target)) return
    const payload: OnrampReturn = { path: target, ts: Date.now() }
    window.localStorage.setItem(KEY, JSON.stringify(payload))
  } catch {
    // Storage may be unavailable (private mode, quota) — degrade gracefully.
  }
}

export function clearOnrampReturn(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    // no-op
  }
}

/**
 * Read and remove the breadcrumb. Returns the stored path if present and still
 * within the TTL, otherwise null. Consuming clears it so it only fires once.
 */
export function consumeOnrampReturn(): string | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(KEY)
    if (!raw) return null
    window.localStorage.removeItem(KEY)
    const parsed = JSON.parse(raw) as OnrampReturn
    if (!parsed?.path || typeof parsed.ts !== 'number') return null
    if (Date.now() - parsed.ts > TTL_MS) return null
    return parsed.path
  } catch {
    return null
  }
}

/**
 * Record a short-lived return intent before opening a non-Coinbase fiat onramp
 * (Privy Card / MoonPay). If 3-D Secure or KYC triggers a full-page redirect,
 * `useOnrampAutoTransaction` validates this intent instead of aborting when no
 * Coinbase JWT exists.
 */
export function setOnrampReturnIntent(intent: Omit<OnrampReturnIntent, 'ts'>): void {
  if (typeof window === 'undefined') return
  if (!intent.address || !intent.chainSlug) return
  try {
    const payload: OnrampReturnIntent = { ...intent, ts: Date.now() }
    window.localStorage.setItem(INTENT_KEY, JSON.stringify(payload))
  } catch {
    // Storage may be unavailable — degrade gracefully.
  }
}

/** Adds the conversion to the saved intent without extending how long it lasts. */
export function rememberCardSwap(swap: CardSwapRequest | undefined): void {
  const intent = readOnrampReturnIntent()
  if (!intent) return
  try {
    window.localStorage.setItem(INTENT_KEY, JSON.stringify({ ...intent, swap }))
  } catch {
    // Storage may be unavailable — degrade gracefully.
  }
}

export function readOnrampReturnIntent(now = Date.now()): OnrampReturnIntent | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(INTENT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as OnrampReturnIntent
    if (!parsed?.address || !parsed?.chainSlug || typeof parsed.ts !== 'number') return null
    if (now - parsed.ts > TTL_MS) {
      window.localStorage.removeItem(INTENT_KEY)
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function clearOnrampReturnIntent(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(INTENT_KEY)
  } catch {
    // no-op
  }
}

export function matchesOnrampReturnIntent(
  intent: OnrampReturnIntent | null,
  expected: { address: string; chainSlug: string; context?: string },
  now = Date.now()
): boolean {
  if (!intent) return false
  if (now - intent.ts > TTL_MS) return false
  if (intent.address.toLowerCase() !== expected.address.toLowerCase()) return false
  if (intent.chainSlug !== expected.chainSlug) return false
  // A missing context must not match every flow that shares the wallet and chain.
  if (intent.context !== expected.context) return false
  return true
}

/**
 * Card checkout on an embedded wallet buys USDC and converts it to ETH in
 * `PrivyCardOnramp`. That conversion only runs while the funding UI is mounted,
 * so a 3-D Secure reload has to reopen the same checkout.
 */
export function pendingCardAutoSwapIntent(
  intent: OnrampReturnIntent | null,
  expected: { address: string; chainSlug: string; context?: string },
  now = Date.now()
): boolean {
  if (!intent?.autoSwap || typeof intent.baselineUsdc !== 'number') return false
  return matchesOnrampReturnIntent(intent, expected, now)
}
