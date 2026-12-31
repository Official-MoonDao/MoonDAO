import { FEATURED_MISSION, FREE_MINT_THRESHOLD_LABEL } from 'const/config'
import { useRouter } from 'next/router'
import { useState } from 'react'
import { pageTakesBanners, useBannerSlot } from '@/lib/layout/bannerSlot'
import SiteBanner from './SiteBanner'

/** The mission in FEATURED_MISSION. Clear that constant when the mission ends. */
export default function MissionBanner() {
  const router = useRouter()
  const [isVisible, setIsVisible] = useState(true)
  const hasSlot = useBannerSlot(
    'mission',
    isVisible &&
      !!FEATURED_MISSION &&
      pageTakesBanners(router.pathname) &&
      process.env.NEXT_PUBLIC_HIDE_BANNER !== 'true'
  )

  // Local binding so TS narrows past the module-level null check.
  const featured = FEATURED_MISSION
  if (!hasSlot || !featured) return null

  return (
    <SiteBanner
      title={`Featured mission: ${featured.name}.`}
      href={`/mission/${featured.id}`}
      action="Support"
      onClose={() => setIsVisible(false)}
      testId="mission-banner"
      more={`Contribute ${FREE_MINT_THRESHOLD_LABEL} for one sponsored year of citizenship.`}
    />
  )
}
