import { DASHBOARD_TOUR_VIMEO_URL } from 'const/config'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'
import React, { useContext, useEffect, useRef, useState } from 'react'
import { useActiveAccount } from 'thirdweb/react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { citizenProfileHref } from '@/lib/citizen/profileCompleteness'
import { useTopBuilders } from '@/lib/contributions/useTopBuilders'
import type { DashboardProps } from '@/lib/dashboard/types'
import { useQuestProgress } from '@/lib/xp/useQuestProgress'
import ClaimRewardsSection from '@/components/home/ClaimRewardsSection'
import DashboardHeader from '@/components/home/DashboardHeader'
import type { DashboardTourSource } from '@/components/home/DashboardTourModal'
import RecentActivity, { recentActivity } from '@/components/home/RecentActivity'
import {
  BenefitLinks,
  BuildersPanel,
  ContributePanel,
  FundingPanel,
  InvitePanel,
  NextEventPanel,
  ProposalsPanel,
  QuestPanel,
} from '@/components/home/dashboard/DashboardPanels'
import Panel from '@/components/home/dashboard/Panel'
import WalletLine from '@/components/home/dashboard/WalletLine'
import Container from '@/components/layout/Container'
import { ExpandedFooter } from '@/components/layout/ExpandedFooter'
import ClaimCitizenshipMooney from '@/components/subscription/ClaimCitizenshipMooney'

// Loaded on demand so a normal dashboard visit ships no tour code or iframe.
const DashboardTourModal = dynamic(() => import('@/components/home/DashboardTourModal'), {
  ssr: false,
})

/**
 * The citizen's control panel: what you can do here and where to go for it.
 * Each panel is one idea and one link. The content itself lives on those pages.
 */
export default function SignedInDashboard({
  newestCitizens,
  newestTeams,
  newestListings,
  newestJobs,
  proposals,
  nextEvent,
  counts,
}: DashboardProps) {
  const router = useRouter()
  const { citizen } = useContext(CitizenContext)
  const address = useActiveAccount()?.address

  const { builders, ranked, cycleId } = useTopBuilders(5)
  const questProgress = useQuestProgress(address)

  const citizenId = citizen?.metadata?.id ?? citizen?.id
  const name = citizen?.metadata?.name || 'Citizen'
  const profileHref = citizenProfileHref(citizen)
  const profileEditHref = profileHref ? `${profileHref}?edit=1` : '/join'

  // Dashboard tour. Auto-opens once per citizen per device on the first
  // dashboard visit after minting (the mint flow sets ?tour=1 and a
  // localStorage flag); any citizen can replay it from the header link.
  const [tourOpen, setTourOpen] = useState(false)
  const [tourSource, setTourSource] = useState<DashboardTourSource>('header')
  const tourOpenerRef = useRef<HTMLElement | null>(null)
  const hasCitizen = !!citizen
  const tourQuery = router.query.tour
  useEffect(() => {
    if (!DASHBOARD_TOUR_VIMEO_URL || !router.isReady || router.pathname !== '/dashboard') return
    // Right after mint the citizen can be seeded before its id resolves; wait.
    if (!hasCitizen || !citizenId) return
    const fromQuery = tourQuery === '1'
    let pending = false
    let seen = false
    const seenKey = `dashboardTourSeen:${citizenId}`
    try {
      pending = localStorage.getItem('dashboardTourPending') === '1'
      seen = localStorage.getItem(seenKey) === '1'
    } catch {}
    if (!fromQuery && !pending) return
    const clearSignals = () => {
      try {
        localStorage.removeItem('dashboardTourPending')
      } catch {}
      // Strip ?tour=1 so a refresh doesn't reopen it.
      if (fromQuery) router.replace('/dashboard', undefined, { shallow: true })
    }
    if (seen) {
      clearSignals()
      return
    }
    // Let the dashboard paint first so the film opens over it.
    const timer = setTimeout(() => {
      // Marked seen on open, so it auto-shows once even if they refresh mid-film.
      try {
        localStorage.setItem(seenKey, '1')
      } catch {}
      clearSignals()
      tourOpenerRef.current = null
      setTourSource('mint')
      setTourOpen(true)
    }, 500)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, router.pathname, hasCitizen, citizenId, tourQuery])

  const openTour = (e: React.MouseEvent<HTMLElement>) => {
    tourOpenerRef.current = e.currentTarget
    setTourSource('header')
    setTourOpen(true)
  }
  const closeTour = () => {
    setTourOpen(false)
    tourOpenerRef.current?.focus()
  }

  const showBuilders = builders === null || builders.length > 0
  const activity = recentActivity({ newestCitizens, newestTeams, newestJobs, newestListings }, 6)

  return (
    <Container>
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6">
        <DashboardHeader
          citizen={citizen}
          onOpenTour={DASHBOARD_TOUR_VIMEO_URL ? openTour : undefined}
        />
        {address && <WalletLine address={address} />}

        {/* Both show up only when there is something to claim. */}
        <ClaimCitizenshipMooney address={address} />
        {address && <ClaimRewardsSection />}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <ContributePanel cycleId={cycleId} />
          <NextEventPanel event={nextEvent} />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <ProposalsPanel proposals={proposals} />
          <FundingPanel activeProjects={counts.activeProjects} />
          <QuestPanel progress={questProgress} />
        </div>

        <BenefitLinks counts={counts} />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12">
          <Panel
            title="Recent activity"
            className={showBuilders ? 'md:col-span-2 lg:col-span-6' : 'lg:col-span-9'}
            link={{ href: '/this-week', label: "Read this week's summary" }}
          >
            <RecentActivity items={activity} />
          </Panel>
          {showBuilders && (
            <BuildersPanel builders={builders} ranked={ranked} className="lg:col-span-3" />
          )}
          {citizenId != null && (
            <InvitePanel citizenId={String(citizenId)} name={name} className="lg:col-span-3" />
          )}
        </div>
      </div>

      {tourOpen && citizen && (
        <DashboardTourModal
          source={tourSource}
          profileEditHref={profileEditHref}
          onClose={closeTour}
        />
      )}

      <ExpandedFooter hasCallToAction={false} darkBackground={true} isFullwidth={true} />
    </Container>
  )
}
