import { DASHBOARD_TOUR_VIMEO_URL } from 'const/config'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'
import React, { useContext, useEffect, useRef, useState } from 'react'
import { useActiveAccount } from 'thirdweb/react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { isProfileComplete } from '@/lib/citizen/profile'
import { nextStep } from '@/lib/dashboard/nextStep'
import type { DashboardProps } from '@/lib/dashboard/types'
import { useIntroducePrompt } from '@/lib/dashboard/useIntroducePrompt'
import { openPitchDeadline } from '@/lib/home/pitchDeadline'
import { useLivePhase } from '@/lib/operator/useLivePhase'
import { useTotalVP } from '@/lib/tokens/hooks/useTotalVP'
import { getSubmissionWindowClose } from '@/lib/utils/dates'
import { useQuestProgress } from '@/lib/xp/useQuestProgress'
import ClaimRewardsSection from '@/components/home/ClaimRewardsSection'
import DashboardHeader from '@/components/home/DashboardHeader'
import type { DashboardTourSource } from '@/components/home/DashboardTourModal'
import Backdrop from '@/components/home/citizen/Backdrop'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import d from '@/components/home/dashboard/Dashboard.module.css'
import Explore from '@/components/home/dashboard/Explore'
import NextStep from '@/components/home/dashboard/NextStep'
import TakePart from '@/components/home/dashboard/TakePart'
import WalletLine from '@/components/home/dashboard/WalletLine'
import WhatsNew from '@/components/home/dashboard/WhatsNew'
import Container from '@/components/layout/Container'
import { ExpandedFooter } from '@/components/layout/ExpandedFooter'
import useReferralOverview from '@/components/referral/useReferralOverview'
import ClaimCitizenshipMooney from '@/components/subscription/ClaimCitizenshipMooney'

// Loaded on demand so a normal dashboard visit ships no tour code or iframe.
const DashboardTourModal = dynamic(() => import('@/components/home/DashboardTourModal'), {
  ssr: false,
})

/**
 * An overview, not a feed: the one thing to do next, the other ways to take
 * part, and what just happened. The content itself lives on the linked pages.
 */
export default function SignedInDashboard({
  newestCitizens,
  newestTeams,
  newestListings,
  newestJobs,
  proposals,
  contributionCycle,
  nextEvent,
  counts,
}: DashboardProps) {
  const router = useRouter()
  const { citizen } = useContext(CitizenContext)
  const address = useActiveAccount()?.address

  const { phase, isIntake, isMemberVote } = useLivePhase()
  const { walletVP, isLoading: loadingVP, isError: unknownVP } = useTotalVP(address ?? '')
  const quests = useQuestProgress(address)
  const { reward } = useReferralOverview()
  const introduce = useIntroducePrompt(citizen)

  // A failed read never tells a voter they have no vote.
  const canVote = unknownVP || Number(walletVP) > 0
  const pitchDeadline = isIntake ? openPitchDeadline() : null
  const step = nextStep({
    phase,
    openVotes: proposals.open,
    canVote,
    introducing: introduce.asking,
    pitchClosesAt: getSubmissionWindowClose().getTime(),
    now: Date.now(),
  })
  // Only an open vote depends on the wallet; nothing else waits for it.
  const choosing = isMemberVote && proposals.open > 0 && loadingVP

  const citizenId = citizen?.metadata?.id ?? citizen?.id
  // A bio and a place to find them is what other members look for first.
  const introducing = !!citizen && !isProfileComplete(citizen)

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

  return (
    <Container>
      <div className={styles.root}>
        <div className={`${styles.print} ${d.top}`}>
          <Backdrop src="/assets/home-print/city-dusk.webp" focus="50% 100%">
            <div className={d.shade} />
          </Backdrop>
          <div className={styles.wrap}>
            <DashboardHeader
              citizen={citizen}
              onOpenTour={DASHBOARD_TOUR_VIMEO_URL ? openTour : undefined}
            />
            {address && <WalletLine address={address} />}

            {/* Both show up only when there is something to claim. */}
            <ClaimCitizenshipMooney address={address} />
            {address && <ClaimRewardsSection />}

            <div className={d.next}>
              {!choosing && (
                <NextStep
                  step={step}
                  openVotes={proposals.open}
                  pitchDeadline={pitchDeadline}
                  contributionCycle={contributionCycle}
                  onDismissIntroduce={introduce.dismiss}
                />
              )}
            </div>
          </div>
        </div>

        <div className={`${styles.wrap} ${d.main}`}>
          <div className={d.columns}>
            <TakePart
              leading={step}
              pitchDeadline={pitchDeadline}
              voting={isMemberVote}
              canVote={canVote}
              proposals={proposals}
              quests={quests}
              inviteReward={reward}
            />
            <WhatsNew
              nextEvent={nextEvent}
              newestCitizens={newestCitizens}
              newestTeams={newestTeams}
              newestJobs={newestJobs}
              newestListings={newestListings}
            />
          </div>
          <Explore counts={counts} />
        </div>
      </div>

      {tourOpen && citizen && (
        <DashboardTourModal source={tourSource} introducing={introducing} onClose={closeTour} />
      )}

      <ExpandedFooter hasCallToAction={false} darkBackground={true} isFullwidth={true} />
    </Container>
  )
}
