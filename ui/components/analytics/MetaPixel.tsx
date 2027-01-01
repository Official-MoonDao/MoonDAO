import { useRouter } from 'next/router'
import { useEffect, useRef } from 'react'
import {
  CONSENT_CHANGE_EVENT,
  META_PIXEL_ID,
  isPixelPath,
  pixelPageView,
  releaseHeldPixelView,
} from '@/lib/analytics/metaPixel'

/**
 * Sends a Meta Pixel PageView on funnel pages (see lib/analytics/metaPixel.ts
 * for the consent rules). Renders nothing, and does nothing when no pixel ID
 * is configured.
 */
export default function MetaPixel() {
  const router = useRouter()
  // The router object changes between renders, so this outlives the effect.
  const lastPathRef = useRef<string | null>(null)

  useEffect(() => {
    if (!META_PIXEL_ID) return
    const onPath = (path: string) => {
      const pathname = path.split(/[?#]/)[0]
      if (!isPixelPath(pathname)) {
        lastPathRef.current = null
        return
      }
      if (pathname === lastPathRef.current) return
      // Only a view that was really sent counts, so consent that arrives later
      // still gets one, and a repeated consent notice never sends a second.
      if (pixelPageView()) lastPathRef.current = pathname
    }
    const onRoute = (url: string) => onPath(url)
    // Consent can arrive after the first render (geo lookup, /privacy-choices).
    const onConsent = () => {
      onPath(window.location.pathname)
      releaseHeldPixelView()
    }

    onPath(window.location.pathname)
    router.events.on('routeChangeComplete', onRoute)
    window.addEventListener(CONSENT_CHANGE_EVENT, onConsent)
    return () => {
      router.events.off('routeChangeComplete', onRoute)
      window.removeEventListener(CONSENT_CHANGE_EVENT, onConsent)
    }
  }, [router])

  return null
}
