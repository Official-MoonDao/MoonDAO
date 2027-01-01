import { readAnalyticsConsent } from './attribution'

export const MINT_MARKER_KEY_PREFIX = 'citizen_mint_reported:'
// Two tabs settle within minutes, and a recovered payment is reported for a day.
export const MINT_REPORT_MAX_AGE_MS = 24 * 60 * 60 * 1000

export type MintEvent = 'mint' | 'purchase'

function removeMarkers(shouldRemove: (value: string | null) => boolean) {
  const storage = window.localStorage
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index))
  for (const key of keys) {
    if (key?.startsWith(MINT_MARKER_KEY_PREFIX) && shouldRemove(storage.getItem(key))) {
      storage.removeItem(key)
    }
  }
}

/**
 * True the first time this browser asks to send an event about a citizenship.
 * Two tabs can both see the same one land, and only one may count it. Without
 * analytics consent nothing is stored, so the tabs cannot be compared.
 */
export function claimMintEvent(event: MintEvent, id: string): boolean {
  if (readAnalyticsConsent() !== true) return true
  try {
    const now = Date.now()
    const isOld = (value: string | null) => !(now - Number(value) < MINT_REPORT_MAX_AGE_MS)
    const key = `${MINT_MARKER_KEY_PREFIX}${event}:${id}`
    const saved = window.localStorage.getItem(key)
    if (saved && !isOld(saved)) return false
    window.localStorage.setItem(key, String(now))
    removeMarkers(isOld)
  } catch {
    /* Storage is off, so there is no other tab to compare with. */
  }
  return true
}

export function clearMintMarkers(): void {
  try {
    removeMarkers(() => true)
  } catch {
    /* Storage is off, so there is nothing to remove. */
  }
}
