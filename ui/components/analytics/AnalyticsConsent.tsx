import { useEffect } from 'react'
import { readAnalyticsConsent } from '@/lib/analytics/attribution'
import { applyAnalyticsConsent, setAnalyticsConsent } from '@/lib/analytics/consent'
import { reportAnalyticsConsent } from '@/lib/analytics/ga4'
import { notifyConsentChange } from '@/lib/analytics/metaPixel'
import { analyticsDefault, type AnalyticsDefault } from '@/lib/geo/countryCode'

async function lookupDefault(isCancelled: () => boolean): Promise<AnalyticsDefault> {
  for (let attempt = 0; attempt < 2; attempt++) {
    // Unknown can be a one-off header miss, so try once more.
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 400))
    if (isCancelled()) return 'unknown'
    try {
      const res = await fetch('/api/geo/country', { cache: 'no-store' })
      if (!res.ok) continue
      const found = analyticsDefault((await res.json())?.country)
      if (found !== 'unknown') return found
    } catch {
      // Fall through to the next attempt.
    }
  }
  return 'unknown'
}

/**
 * Applies the visitor's analytics choice, or the default for their country.
 * Renders nothing and never asks: where the law wants a yes first, analytics
 * stays off, nothing is stored, and there is nothing to agree to. Anyone can
 * change it on /privacy-choices.
 */
export default function AnalyticsConsent() {
  useEffect(() => {
    const stored = readAnalyticsConsent()
    if (stored !== null) {
      // Not a new choice, so nothing is announced: that would count the page twice.
      applyAnalyticsConsent(stored)
      return
    }

    let cancelled = false
    lookupDefault(() => cancelled).then((found) => {
      // The visitor may have chosen on /privacy-choices while this was looking.
      if (cancelled || readAnalyticsConsent() !== null) return
      if (found === 'on') {
        setAnalyticsConsent(true)
        return
      }
      // The Google tag already starts denied outside the US. Nothing is saved, and
      // held one-shot events go out as they would for anyone without consent.
      reportAnalyticsConsent(found === 'off' ? 'undecided' : 'passthrough')
      // /privacy-choices waits for this answer before it says On or Off.
      notifyConsentChange()
    })
    return () => {
      cancelled = true
    }
  }, [])

  return null
}
