import { applyConsentToAttribution, CONSENT_STORAGE_KEY } from './attribution'
import { reportAnalyticsConsent } from './ga4'
import { notifyConsentChange } from './metaPixel'
import { clearMintMarkers } from './mintMarkers'

function updateGoogleTag(granted: boolean) {
  try {
    const w = window as Window & { dataLayer?: unknown[] }
    w.dataLayer = w.dataLayer || []
    if (typeof w.gtag !== 'function') {
      // Same queue the Google tag snippet drains once it loads.
      w.gtag = function gtag() {
        w.dataLayer?.push(arguments)
      }
    }
    w.gtag('consent', 'update', { analytics_storage: granted ? 'granted' : 'denied' })
  } catch {
    // The choice is already in localStorage and is applied on the next load.
  }
}

/** Applies a choice this browser already holds. */
export function applyAnalyticsConsent(granted: boolean): void {
  // Update the tag before releasing a held event, so the hit is not pushed
  // ahead of the consent command.
  updateGoogleTag(granted)
  applyConsentToAttribution(granted)
  if (!granted) clearMintMarkers()
  reportAnalyticsConsent(granted ? 'granted' : 'denied')
}

/** Saves a new choice in this browser and tells every tool that reads it. */
export function setAnalyticsConsent(granted: boolean): void {
  try {
    localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(granted))
  } catch {
    // Private mode can reject storage. The choice still applies to this page load.
  }
  applyAnalyticsConsent(granted)
  notifyConsentChange()
}
