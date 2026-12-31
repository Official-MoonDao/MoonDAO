import {
  ANNOUNCE_PROJECT_BUDGET,
  DASHBOARD_TOUR_VIMEO_URL,
  MAX_BUDGET_USD,
  NEXT_QUARTER_BUDGET_USD,
  OVERVIEW_FLIGHT_RAISE_CLOSED,
} from 'const/config'
import { utils } from 'ethers'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'
import React, { useContext, useEffect, useRef, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { ownerView } from '@/lib/citizen/privateProfile/client'
import { citizenProfileHref, isProfileComplete } from '@/lib/citizen/profile'
import { nextStep } from '@/lib/dashboard/nextStep'
import { opportunities } from '@/lib/dashboard/opportunities'
import type { DashboardProps } from '@/lib/dashboard/types'
import { useIntroducePrompt } from '@/lib/dashboard/useIntroducePrompt'
import { openPitchDeadline } from '@/lib/home/pitchDeadline'
import { useLivePhase } from '@/lib/operator/useLivePhase'
import { useTotalVP } from '@/lib/tokens/hooks/useTotalVP'
import { getSubmissionWindowClose } from '@/lib/utils/dates'
import { useActiveAccount } from '@/lib/wallet/hooks'
import { useQuestProgress } from '@/lib/xp/useQuestProgress'
import ClaimRewardsSection from '@/components/home/ClaimRewardsSection'
import DashboardHeader from '@/components/home/DashboardHeader'
import type { DashboardTourSource } from '@/components/home/DashboardTourModal'
import Backdrop from '@/components/home/citizen/Backdrop'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import Composer from '@/components/home/dashboard/Composer'
import d from '@/components/home/dashboard/Dashboard.module.css'
import Explore from '@/components/home/dashboard/Explore'
import Feed from '@/components/home/dashboard/Feed'
import NextStep from '@/components/home/dashboard/NextStep'
import Opportunities from '@/components/home/dashboard/Opportunities'
import WalletLine from '@/components/home/dashboard/WalletLine'
import You from '@/components/home/dashboard/You'
import Container from '@/components/layout/Container'
import { ExpandedFooter } from '@/components/layout/ExpandedFooter'
import { NewsletterSubModal } from '@/components/newsletter/NewsletterSubModal'
import useReferralOverview from '@/components/referral/useReferralOverview'
import ClaimCitizenshipMooney from '@/components/subscription/ClaimCitizenshipMooney'

// Loaded on demand so a normal dashboard visit ships no tour code or iframe.
const DashboardTourModal = dynamic(() => import('@/components/home/DashboardTourModal'), {
  ssr: false,
})

/**
 * The citizen's home feed: share your work, a few things worth taking up now,
 * and what people across MoonDAO have been doing.
 */
export default function SignedInDashboard({
  feed,
  jobs,
  listings,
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
  const { reward, overview: invites } = useReferralOverview()
  const self = ownerView(citizen)
  const introduce = useIntroducePrompt(self)

  // A failed read never tells a voter they have no vote.
  const canVote = unknownVP || Number(walletVP) > 0
  const pitchDeadline = isIntake ? openPitchDeadline() : null
  // A bio and a place to find them is what other members look for first.
  const introducing = !!citizen && !isProfileComplete(self)
  const step = nextStep({
    phase,
    openVotes: proposals.open.length,
    canVote,
    introducing: introduce.asking,
    pitchClosesAt: getSubmissionWindowClose().getTime(),
    now: Date.now(),
  })
  const cards = opportunities({
    pinned: step,
    voting: isMemberVote,
    canVote,
    proposals,
    settledIn: !introducing,
    inviteReward: reward,
    pitch: pitchDeadline
      ? {
          deadline: pitchDeadline,
          budgetUsd: ANNOUNCE_PROJECT_BUDGET ? NEXT_QUARTER_BUDGET_USD : null,
          maxUsd: MAX_BUDGET_USD,
        }
      : null,
    nextEvent,
    jobs,
    listings,
    claimableQuests: quests?.claimable ?? 0,
    frankSeatOpen: !OVERVIEW_FLIGHT_RAISE_CLOSED,
    now: Date.now(),
  })
  // Only an open vote depends on the wallet; nothing else waits for it.
  const choosing = isMemberVote && proposals.open.length > 0 && loadingVP

  const citizenId = citizen?.metadata?.id ?? citizen?.id

  const [subscribing, setSubscribing] = useState(false)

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
      <div className={`${styles.root} relative isolate`}>
        <div className={d.cover}>
          <Backdrop src="/assets/home-print/city-dusk.webp" focus="50% 30%">
            <div className={d.shade} />
          </Backdrop>
        </div>
        <div className={d.page}>
          <div className={d.me}>
            <DashboardHeader
              citizen={citizen}
              onOpenTour={DASHBOARD_TOUR_VIMEO_URL ? openTour : undefined}
            />
            {address && <WalletLine address={address} />}
          </div>
          <div className={d.lead}>
            {/* Both show up only when there is something to claim. */}
            <ClaimCitizenshipMooney address={address} />
            {address && <ClaimRewardsSection />}
            {address && (
              <You
                address={address}
                profileHref={citizenProfileHref(citizen)}
                inviteEth={Number(utils.formatEther(invites?.earnedWei ?? '0'))}
                settledIn={!introducing}
              />
            )}
            <Composer
              me={{ name: self?.metadata?.name || 'M', image: self?.metadata?.image }}
              address={address}
              contributionCycle={contributionCycle}
            />
            {!choosing && (
              <NextStep
                step={step}
                openVotes={proposals.open}
                pitchDeadline={pitchDeadline}
                onDismissIntroduce={introduce.dismiss}
              />
            )}
          </div>
          <Opportunities cards={cards} />
          <Feed posts={feed} address={address} onSubscribe={() => setSubscribing(true)} />
          <Explore counts={counts} />
        </div>
      </div>

      {subscribing && <NewsletterSubModal setEnabled={setSubscribing} />}
      {tourOpen && citizen && (
        <DashboardTourModal source={tourSource} introducing={introducing} onClose={closeTour} />
      )}

      <ExpandedFooter hasCallToAction={false} darkBackground={true} isFullwidth={true} />
    </Container>
  )
}
