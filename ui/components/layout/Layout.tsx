import { Analytics } from '@vercel/analytics/next'
import CitizenABI from 'const/abis/Citizen.json'
import { CITIZEN_ADDRESSES } from 'const/config'
import useTranslation from 'next-translate/useTranslation'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'
import React, { useContext, useEffect, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { FULLSCREEN_PATHS, isUntrackedPath } from '@/lib/layout/fullscreenPaths'
import { useNavBars } from '@/lib/layout/useNavBars'
import useNavigation from '@/lib/navigation/useNavigation'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import useContract from '@/lib/thirdweb/hooks/useContract'
import MobileMenuTop from './Sidebar/MobileMenuTop'
import MobileSidebar from './Sidebar/MobileSidebar'
import SiteToaster from './SiteToaster'
import TopNavBar from './TopNavBar'

// Lazy load non-critical components for better LCP
const MissionBanner = dynamic(() => import('./MissionBanner'), {
  ssr: false,
})
const ProjectBanner = dynamic(() => import('./ProjectBanner'), {
  ssr: false,
})
const ElectionBanner = dynamic(() => import('./ElectionBanner'), {
  ssr: false,
})
const AnalyticsConsent = dynamic(() => import('@/components/analytics/AnalyticsConsent'), {
  ssr: false,
})
const CitizenExpiredModal = dynamic(() => import('@/components/subscription/CitizenExpiredModal'), {
  ssr: false,
})

// Gate `ssr: false` dynamics so they never enter the SSR tree as dehydrated
// Suspense boundaries. Mounting them only after hydration avoids React 18's
// "Suspense boundary received an update before it finished hydrating" when a
// sibling effect (theme, auth, banners) updates during the same pass.
function ClientOnly({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    setMounted(true)
  }, [])
  if (!mounted) return null
  return <>{children}</>
}

interface Layout {
  children: JSX.Element
  lightMode: boolean
  setLightMode: (mode: boolean) => void
  missions?: any[]
}

export default function Layout({ children, lightMode, setLightMode }: Layout) {
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const router = useRouter()

  const { selectedChain } = useContext(ChainContextV5)
  const chainSlug = getChainSlug(selectedChain)

  const { citizen } = useContext(CitizenContext)
  const citizenContract = useContract({
    address: CITIZEN_ADDRESSES[chainSlug],
    chain: selectedChain,
    abi: CitizenABI as any,
  })

  const navigation = useNavigation()
  const navBars = useNavBars()

  useTranslation('common')

  const untracked = isUntrackedPath(router.pathname, router.asPath)
  const isFullscreen = FULLSCREEN_PATHS.includes(router.pathname)
  const isHomepage = router.pathname === '/' || router.pathname === '/moonbase/tour'
  // The games (Touchdown, Catch, First Tracks) own the whole viewport: no nav, search
  // button or campaign banners over the canvas. Only the analytics choice stays.
  const isChromeless =
    router.pathname === '/touchdown' ||
    router.pathname === '/moonbase/touchdown' ||
    router.pathname === '/starship' ||
    router.pathname === '/rover' ||
    // Paid-traffic landing page: one action, no site navigation.
    router.pathname === '/citizenship/[[...angle]]' ||
    // Signing up: one card, nothing else to click.
    router.pathname === '/citizen' ||
    router.pathname === '/team' ||
    // Editing your own profile and settings look and work the same way.
    router.pathname === '/citizen/edit' ||
    router.pathname === '/citizen/settings' ||
    // A friend's invite: same idea.
    router.pathname === '/invite/[citizen]'

  return (
    <div
      id="app-layout"
      className={`${
        !lightMode ? 'dark background-dark' : 'background-light'
      } min-h-screen relative`}
    >
      <>
        {!isChromeless && (
          <>
            <div className="xl:hidden">
              {navBars.mobile && (
                <MobileMenuTop setSidebarOpen={setSidebarOpen} citizenContract={citizenContract} />
              )}
            </div>

            <MobileSidebar
              navigation={navigation}
              lightMode={lightMode}
              sidebarOpen={sidebarOpen}
              setSidebarOpen={setSidebarOpen}
              isFullscreen={isFullscreen}
            />

            <div className="hidden xl:block">
              {navBars.desktop && (
                <TopNavBar
                  navigation={navigation}
                  lightMode={lightMode}
                  setLightMode={setLightMode}
                  citizenContract={citizenContract}
                />
              )}
            </div>
          </>
        )}

        <main
          className={`${isChromeless ? '' : 'pt-16'} w-full min-h-screen relative z-10 ${
            isFullscreen || isHomepage ? '' : 'flex justify-center'
          }`}
        >
          <div
            className={`w-full min-h-screen ${
              isFullscreen || isHomepage ? '' : 'max-w-7xl px-4 sm:px-6 lg:px-8'
            }`}
          >
            {children}
          </div>
        </main>

        <ClientOnly>
          {!isChromeless && (
            <>
              <MissionBanner />
              <ProjectBanner />
              <ElectionBanner />
            </>
          )}
          {/* It saves the landing address when the link carries a campaign tag. */}
          {!untracked && <AnalyticsConsent />}
          {/* The renewal page has its own payment dialog. A second one could charge twice. */}
          {!isChromeless && router.pathname !== '/renew/[type]/[id]' && <CitizenExpiredModal />}
        </ClientOnly>
      </>

      <ClientOnly>
        <SiteToaster />
        {!untracked && <Analytics />}
      </ClientOnly>
    </div>
  )
}
