import type { OnrampProviderName } from '@/lib/analytics/ga4'

const KEY = 'moondao.citizenOnrampProvider'
// Same window as the onramp return breadcrumb, so a stale provider cannot
// label a later checkout.
const TTL_MS = 45 * 60 * 1000

type StoredProvider = { provider: OnrampProviderName; ts: number }

function isProvider(value: unknown): value is OnrampProviderName {
  return value === 'card' || value === 'coinbase' || value === 'moonpay'
}

/**
 * Remember which fiat onramp the citizen checkout opened, so the
 * `?onrampSuccess` return can name it after a full navigation. localStorage
 * survives the provider redirect, including a new tab.
 */
export function rememberCitizenOnrampProvider(provider: OnrampProviderName): void {
  if (typeof window === 'undefined' || !isProvider(provider)) return
  try {
    const payload: StoredProvider = { provider, ts: Date.now() }
    window.localStorage.setItem(KEY, JSON.stringify(payload))
  } catch {
    // Private mode: the return event still fires, without onramp_provider.
  }
}

export function readCitizenOnrampProvider(): OnrampProviderName | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredProvider
    if (!isProvider(parsed?.provider) || typeof parsed.ts !== 'number') return null
    if (Date.now() - parsed.ts > TTL_MS) return null
    return parsed.provider
  } catch {
    return null
  }
}
