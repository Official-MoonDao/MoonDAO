import {
  RocketLaunchIcon,
  BanknotesIcon,
  CheckBadgeIcon,
  UserGroupIcon,
  ShoppingBagIcon,
  NewspaperIcon,
  GlobeAmericasIcon,
  BriefcaseIcon,
  TrophyIcon,
  CalendarDaysIcon,
  WalletIcon,
  ClipboardDocumentIcon,
  PlusIcon,
  ArrowUpRightIcon,
  ArrowRightIcon,
  SparklesIcon,
  BoltIcon,
  ChartBarIcon,
  DocumentTextIcon,
  FireIcon,
  UserCircleIcon,
  PencilSquareIcon,
  ExclamationTriangleIcon,
  XMarkIcon,
  ChatBubbleLeftRightIcon,
  PlayCircleIcon,
} from '@heroicons/react/24/outline'
import { useFundWallet } from '@privy-io/react-auth'
import HatsABI from 'const/abis/Hats.json'
import JBV5Controller from 'const/abis/JBV5Controller.json'
import JBV5Directory from 'const/abis/JBV5Directory.json'
import JBV5Tokens from 'const/abis/JBV5Tokens.json'
import MarketplaceTableABI from 'const/abis/MarketplaceTable.json'
import MissionCreator from 'const/abis/MissionCreator.json'
import MissionTableABI from 'const/abis/MissionTable.json'
import ProjectsABI from 'const/abis/Project.json'
import TeamABI from 'const/abis/Team.json'
import {
  DEFAULT_CHAIN_V5,
  FEATURED_MISSION,
  HATS_ADDRESS,
  JBV5_CONTROLLER_ADDRESS,
  JBV5_DIRECTORY_ADDRESS,
  PROJECT_ADDRESSES,
  JBV5_TOKENS_ADDRESS,
  MARKETPLACE_TABLE_ADDRESSES,
  MISSION_CREATOR_ADDRESSES,
  MISSION_TABLE_ADDRESSES,
  TEAM_ADDRESSES,
  USD_BUDGET,
  ANNOUNCE_PROJECT_BUDGET,
  DASHBOARD_TOUR_VIMEO_URL,
} from 'const/config'
import {
  getMissionMinimumUsdGoal,
  getMissionTagline,
  MISSION_MINIMUM_GOAL_TOOLTIP,
} from 'const/missionMilestones'
import dynamic from 'next/dynamic'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/router'
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'react-hot-toast'
import { useActiveAccount } from 'thirdweb/react'
import CitizenContext from '@/lib/citizen/citizen-context'
import useMissionData from '@/lib/mission/useMissionData'
import useMissionRaisedProgress from '@/lib/mission/useMissionRaisedProgress'
import { PROJECT_ACTIVE, PROJECT_PENDING } from '@/lib/nance/types'
import { isBlockedProject } from '@/lib/project/isBlockedProject'
import { generatePrettyLinks, generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { useNativeBalance } from '@/lib/thirdweb/hooks/useNativeBalance'
import { useTotalLockedMooney } from '@/lib/tokens/hooks/useTotalLockedMooney'
import { useTotalMooneyBalance } from '@/lib/tokens/hooks/useTotalMooneyBalance'
import { useTotalVMOONEY } from '@/lib/tokens/hooks/useTotalVMOONEY'
import { useTotalVP } from '@/lib/tokens/hooks/useTotalVP'
import { truncateTokenValue } from '@/lib/utils/numbers'
import ClaimRewardsSection from '@/components/home/ClaimRewardsSection'
import ReferralCard from '@/components/home/ReferralCard'
import WalletInfoCard from '@/components/home/WalletInfoCard'
import Container from '@/components/layout/Container'
import { ExpandedFooter } from '@/components/layout/ExpandedFooter'
import { LoadingSpinner } from '@/components/layout/LoadingSpinner'
import MissionFundingBreakdown from '@/components/mission/MissionFundingBreakdown'
import StandardButton from '@/components/layout/StandardButton'
import Tooltip from '@/components/layout/Tooltip'
import { NewsletterSubModal } from '@/components/newsletter/NewsletterSubModal'
import { SendModal } from '@/components/privy/PrivyConnectWallet'
import { useWalletTokens } from '@/components/privy/PrivyConnectWallet'
import CitizenMetadataModal from '@/components/subscription/CitizenMetadataModal'
import type { DashboardTourSource } from '@/components/home/DashboardTourModal'
import CitizenRenewalStatus from '@/components/subscription/CitizenRenewalStatus'
import ClaimCitizenshipMooney from '@/components/subscription/ClaimCitizenshipMooney'
import WeeklyRewardPool from '@/components/tokens/WeeklyRewardPool'
import IPFSRenderer from '../layout/IPFSRenderer'
import ProposalList from '../nance/ProposalList'
import NewMarketplaceListings from '../subscription/NewMarketplaceListings'
import DashboardActiveProjects from '../project/DashboardActiveProjects'
import ActivitySummaryCard from './ActivitySummaryCard'
import DashboardMatchupPreview, { type MatchupStatus } from './DashboardMatchupPreview'
import DashboardQuests from './DashboardQuests'
import RecentActivity from './RecentActivity'
import { countClaimable, useQuestStatuses } from '@/lib/xp/useClaimableQuestsCount'
import { useTopBuilders } from '@/lib/contributions/useTopBuilders'
import { useLastVisit } from '@/lib/dashboard/useLastVisit'
import { useRaceSnapshots } from '@/lib/dashboard/useRaceSnapshots'
import { readStoredShareId } from '@/lib/my-moonbase/useMoonbaseSync'
import { useLivePhase } from '@/lib/operator/useLivePhase'
import LazyEarth from '@/components/globe/LazyEarth'
import { networkCard } from '@/lib/layout/styles'
import CitizensNearYou from '@/components/dashboard/CitizensNearYou'
import FlyWithFrank from '@/components/dashboard/FlyWithFrank'
import ForYou, { type CheckInStatus } from '@/components/dashboard/ForYou'
import PredictAndPlay from '@/components/dashboard/PredictAndPlay'
import SinceLastVisit from '@/components/dashboard/SinceLastVisit'
import UpcomingEvents from '@/components/dashboard/UpcomingEvents'
import WelcomeChecklist from '@/components/dashboard/WelcomeChecklist'

// Count citizens from location data (sum of citizens in each group)
function countCitizensFromLocationData(locations: any[]): number {
  if (!locations || locations.length === 0) return 0
  try {
    return locations.reduce((sum, g) => sum + (g.citizens?.length || 0), 0)
  } catch {
    return 0
  }
}

// Function to count unique countries from location data
function countUniqueCountries(locations: any[]): number {
  if (!locations || locations.length === 0) return 25

  try {
    const countries = new Set(
      locations
        .map((loc) => loc.country || loc.formattedAddress?.split(',').pop()?.trim() || 'Unknown')
        .filter((country) => country && country !== 'Unknown' && country !== '')
    )

    // Return fallback of 25 if no valid countries found
    return countries.size > 0 ? countries.size : 25
  } catch (error) {
    console.error('Error counting countries:', error)
    return 25
  }
}

// Parse citizen location from Tableland (can be JSON or plain string)
function getCitizenLocation(citizen: any): string | null {
  const loc = citizen?.location ?? citizen?.metadata?.attributes?.find((a: any) => a.trait_type === 'location')?.value
  if (!loc || typeof loc !== 'string') return null
  const trimmed = loc.trim()
  if (!trimmed || trimmed.startsWith('[object')) return null
  try {
    if (trimmed.startsWith('{')) {
      const parsed = JSON.parse(trimmed)
      return parsed?.name || null
    }
    return trimmed
  } catch {
    return trimmed
  }
}

// Loaded on demand so a normal dashboard visit ships no tour code or iframe.
const DashboardTourModal = dynamic(() => import('@/components/home/DashboardTourModal'), {
  ssr: false,
})

// Get citizen metadata for card (location, or fallback to twitter/discord handle)
function getCitizenMetadata(citizen: any): string | null {
  const location = getCitizenLocation(citizen)
  if (location) return location
  const twitter = citizen?.twitter ?? citizen?.metadata?.attributes?.find((a: any) => a.trait_type === 'twitter')?.value
  if (twitter) {
    const handle = twitter.includes('twitter.com/') ? '@' + twitter.split('twitter.com/').pop()?.split(/[?/]/)[0] : twitter
    return handle?.length > 25 ? handle.slice(0, 22) + '…' : handle
  }
  const discord = citizen?.discord ?? citizen?.metadata?.attributes?.find((a: any) => a.trait_type === 'discord')?.value
  if (discord) return discord.length > 25 ? discord.slice(0, 22) + '…' : discord
  return null
}

// Determine which key profile fields a citizen is still missing.
// Mirrors the on-chain HAS_COMPLETED_CITIZEN_PROFILE verifier (see
// ui/lib/xp/config.ts + has-completed-citizen-profile-proof.ts): a profile is
// considered complete with a description (bio) + at least one of
// location / discord / twitter / website.
function getMissingProfileFields(citizen: any): string[] {
  if (!citizen) return []

  const getAttr = (trait: string) =>
    citizen?.[trait] ??
    citizen?.metadata?.attributes?.find((a: any) => a.trait_type === trait)?.value

  const hasValue = (val: any) =>
    typeof val === 'string' ? val.trim().length > 0 : !!val

  const missing: string[] = []

  // Bio (description) — required by the verifier
  if (!hasValue(citizen?.metadata?.description ?? citizen?.description)) {
    missing.push('Bio')
  }

  // At least one of location / discord / twitter / website — required by the verifier
  const hasContact =
    !!getCitizenLocation(citizen) ||
    ['discord', 'twitter', 'website'].some((trait) => hasValue(getAttr(trait)))
  if (!hasContact) {
    missing.push('Location or a social/website link')
  }

  return missing
}

// Get team metadata for card (description preview, communications, or website)
function getTeamMetadata(team: any): string | null {
  const desc = (team?.description ?? team?.metadata?.description ?? '').replace(/<[^>]*>/g, '').trim()
  if (desc) return desc.length > 60 ? desc.slice(0, 57) + '…' : desc
  const comms = team?.communications ?? team?.metadata?.attributes?.find((a: any) => a.trait_type === 'communications')?.value
  if (comms) return comms.length > 40 ? comms.slice(0, 37) + '…' : comms
  const website = team?.website ?? team?.metadata?.attributes?.find((a: any) => a.trait_type === 'website')?.value
  if (website) {
    try {
      const url = new URL(website.startsWith('http') ? website : `https://${website}`)
      return url.hostname.replace(/^www\./, '')
    } catch {
      return website.length > 30 ? website.slice(0, 27) + '…' : website
    }
  }
  return null
}

// A new order on every call (Fisher-Yates), leaving the input untouched.
function shuffled<T>(list: T[]): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

// ── Premium UI primitives ──────────────────────────────────────────────────

function StatCard({
  icon,
  iconBg,
  label,
  value,
  unit,
  ctaLabel,
  onCta,
  ctaLink,
}: {
  icon: React.ReactNode
  iconBg: string
  label: string
  value: React.ReactNode
  unit?: string
  ctaLabel?: string
  onCta?: () => void
  ctaLink?: string
}) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl p-4 sm:p-5 hover:border-white/20 transition-colors">
      <div className="flex items-start justify-between mb-3">
        <div
          className={`w-10 h-10 rounded-xl bg-gradient-to-br ${iconBg} flex items-center justify-center`}
        >
          {icon}
        </div>
        {ctaLabel && (ctaLink ? (
          <Link
            href={ctaLink}
            className="text-xs font-medium text-white/50 hover:text-white transition-colors"
          >
            {ctaLabel} →
          </Link>
        ) : (
          <button
            onClick={onCta}
            className="text-xs font-medium text-white/50 hover:text-white transition-colors"
          >
            {ctaLabel} →
          </button>
        ))}
      </div>
      <p className="text-white/50 text-xs font-medium uppercase tracking-wider mb-1">
        {label}
      </p>
      <div className="flex items-baseline gap-1.5">
        <p className="text-white text-xl sm:text-2xl font-bold leading-none">{value}</p>
        {unit && <span className="text-white/40 text-xs font-medium">{unit}</span>}
      </div>
    </div>
  )
}

function SectionHeader({
  title,
  subtitle,
  icon,
  actions,
  small,
}: {
  title: string
  subtitle?: string
  icon?: React.ReactNode
  actions?: React.ReactNode
  small?: boolean
}) {
  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${small ? 'mb-4' : 'mb-5 sm:mb-6'}`}
    >
      <div className="min-w-0 flex-1">
        <h3
          className={`font-bold text-white flex items-center gap-2 ${small ? 'text-lg' : 'text-xl sm:text-2xl'}`}
        >
          {icon}
          <span className="truncate">{title}</span>
        </h3>
        {subtitle && (
          <p className={`text-white/55 ${small ? 'text-xs' : 'text-sm'} mt-1 leading-snug`}>
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex-shrink-0">{actions}</div>}
    </div>
  )
}

function SubtleButton({
  children,
  link,
  onClick,
  color = 'blue',
}: {
  children: React.ReactNode
  link?: string
  onClick?: () => void
  color?: 'blue' | 'purple' | 'indigo' | 'teal' | 'white'
}) {
  const colorMap: Record<string, string> = {
    blue: 'bg-blue-500/10 hover:bg-blue-500/20 text-blue-200 border-blue-400/20',
    purple: 'bg-purple-500/10 hover:bg-purple-500/20 text-purple-200 border-purple-400/20',
    indigo: 'bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-200 border-indigo-400/20',
    teal: 'bg-teal-500/10 hover:bg-teal-500/20 text-teal-200 border-teal-400/20',
    white: 'bg-white/5 hover:bg-white/10 text-white/80 border-white/10',
  }
  const cls = `inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-all whitespace-nowrap ${colorMap[color]}`
  if (link) {
    const isExternal = link.startsWith('http')
    if (isExternal) return <a href={link} target="_blank" rel="noreferrer" className={cls}>{children}</a>
    return <Link href={link} className={cls}>{children}</Link>
  }
  return <button onClick={onClick} className={cls}>{children}</button>
}

export default function SignedInDashboard({
  newestCitizens,
  newestListings,
  newestJobs,
  citizenSubgraphData,
  aumData,
  filteredTeams,
  projects,
  nonProjectProjectIds = [],
  featuredProposals = [],
  missions,
  featuredMissionData,
  upcomingEvents = [],
  frankCampaign,
  citizensLocationData = [],
  citizensCount = 0,
}: any) {
  const proposals = []
  const currentProjects: any[] = []
  const governanceProjectIds = new Set(
    (nonProjectProjectIds as Array<number | string>).map((id) => Number(id))
  )
  for (let i = 0; i < projects.length; i++) {
    if (!isBlockedProject(projects[i])) {
      const activeStatus = projects[i].active
      if (activeStatus == PROJECT_PENDING) {
        proposals.push(projects[i])
      } else if (
        activeStatus == PROJECT_ACTIVE &&
        !governanceProjectIds.has(Number(projects[i].id))
      ) {
        currentProjects.push(projects[i])
      }
    }
  }
  // Projects and listings change rarely, so the same few would sit here for
  // weeks. Show a different handful on each visit instead.
  const featuredProjects = useMemo(
    () => shuffled(currentProjects),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [projects, nonProjectProjectIds]
  )
  // Whole rows only: three jobs, or six when there are that many.
  const featuredJobs = useMemo(() => {
    const jobs = shuffled<any>(newestJobs ?? [])
    return jobs.slice(0, jobs.length < 3 ? jobs.length : jobs.length >= 6 ? 6 : 3)
  }, [newestJobs])
  const featuredListings = useMemo(() => shuffled(newestListings ?? []).slice(0, 5), [newestListings])
  const selectedChain = DEFAULT_CHAIN_V5
  const chainSlug = getChainSlug(selectedChain)

  const router = useRouter()
  const { fundWallet } = useFundWallet()

  const { citizen } = useContext(CitizenContext)

  // Send modal state
  const [sendModalEnabled, setSendModalEnabled] = useState(false)

  // Newsletter modal state
  const [newsletterModalOpen, setNewsletterModalOpen] = useState(false)

  // Top of the contribution standings; reloads when a dashboard pick is saved.
  const [builderRefresh, setBuilderRefresh] = useState(0)
  const {
    builders: topBuilders,
    all: allBuilders,
    ranked: buildersRanked,
  } = useTopBuilders(8, builderRefresh)

  // Proposals only earn a panel while a vote is live.
  const { isSenateVote, isMemberVote } = useLivePhase()
  const voteIsLive = isSenateVote || isMemberVote

  // Citizens' race predictions, as rows for the activity feed.
  const { calls: raceCalls, races: raceSnapshots } = useRaceSnapshots()
  const predictionItems = useMemo(
    () =>
      raceCalls.slice(0, 30).map((call) => ({
        id: `prediction-${call.id}`,
        type: 'prediction' as const,
        title: call.name,
        subtitle: `Called ${call.pick} in ${call.raceTitle}`,
        image: call.image,
        link: call.href,
        timestamp: call.updatedAt,
      })),
    [raceCalls]
  )

  // Reported by the matchup card: how many pairs this Citizen has judged today.
  // Undefined while it loads; null when there is no matchup to show.
  const [matchupStatus, setMatchupStatus] = useState<MatchupStatus | null | undefined>(undefined)

  // Reported by the weekly pool once it has read the chain.
  const [checkIn, setCheckIn] = useState<CheckInStatus | null>(null)

  // The base last saved from this browser; undefined until read on mount.
  const [moonbaseShareId, setMoonbaseShareId] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    setMoonbaseShareId(readStoredShareId())
  }, [])
  const onMatchupPickSaved = useCallback(() => setBuilderRefresh((n) => n + 1), [])

  // Citizen metadata modal state
  const [citizenMetadataModalEnabled, setCitizenMetadataModalEnabled] = useState(false)

  // Incomplete profile notice state — persisted per citizen so dismiss survives remounts
  const citizenId = citizen?.metadata?.id ?? citizen?.id
  const storageKey = citizenId ? `profileNoticeDismissed:${citizenId}` : null
  const [profileNoticeDismissed, setProfileNoticeDismissed] = useState(() => {
    if (typeof window === 'undefined' || !storageKey) return false
    return localStorage.getItem(storageKey) === '1'
  })
  const dismissProfileNotice = () => {
    setProfileNoticeDismissed(true)
    if (storageKey) localStorage.setItem(storageKey, '1')
  }
  const missingProfileFields = getMissingProfileFields(citizen)
  const showProfileNotice =
    !!citizen && missingProfileFields.length > 0 && !profileNoticeDismissed
  const profileEditHref =
    citizen?.metadata?.name && (citizen?.metadata?.id ?? citizen?.id)
      ? `/citizen/${generatePrettyLinkWithId(
          citizen.metadata.name,
          citizen.metadata?.id ?? citizen.id
        )}?edit=1`
      : '/join'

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

  const account = useActiveAccount()
  const address = account?.address

  const questStatuses = useQuestStatuses(address)

  // Since your last visit: this wallet's ranks now, against what was saved.
  const { previous: lastVisit, record: recordVisit } = useLastVisit(address)
  const [newFeedCount, setNewFeedCount] = useState<number | null>(null)
  const myKey = address?.toLowerCase()
  const builderRank = useMemo(() => {
    if (!allBuilders || !myKey) return undefined
    const index = allBuilders.findIndex((row) => row.key === myKey)
    return index >= 0 ? index + 1 : null
  }, [allBuilders, myKey])
  const frankRank = useMemo(() => {
    const board: any[] | undefined = frankCampaign?.leaderboard
    if (!board || !myKey) return undefined
    const index = board.findIndex(
      (entry) =>
        entry.delegateeAddress?.toLowerCase() === myKey ||
        (citizenId != null && String(entry.citizenId) === String(citizenId))
    )
    return index >= 0 ? index + 1 : null
  }, [frankCampaign, myKey, citizenId])
  const claimableQuestsCount = countClaimable(questStatuses)
  const { nativeBalance } = useNativeBalance()
  const { tokens: walletTokens } = useWalletTokens(address, chainSlug)

  const { balance: MOONEYBalance, isLoading: isLoadingMOONEY } = useTotalMooneyBalance(address)
  const {
    totalLockedMooney: lockedMooneyAmount,
    nextUnlockDate: lockedMooneyUnlockDate,
    breakdown: lockedMooneyBreakdown,
    isLoading: isLoadingLockedMooney,
  } = useTotalLockedMooney(address)

  const { totalVMOONEY, isLoading: isLoadingVMOONEY } = useTotalVMOONEY(
    address,
    lockedMooneyBreakdown
  )

  const { walletVP, isLoading: isLoadingVP, isError: isErrorVP } = useTotalVP(address || '')

  const teamContract = useContract({
    address: TEAM_ADDRESSES[chainSlug],
    abi: TeamABI,
    chain: selectedChain,
  })

  const marketplaceTableContract = useContract({
    address: MARKETPLACE_TABLE_ADDRESSES[chainSlug],
    abi: MarketplaceTableABI as any,
    chain: selectedChain,
  })

  // Mission contracts - exactly like launchpad
  const missionTableContract = useContract({
    address: MISSION_TABLE_ADDRESSES[chainSlug],
    abi: MissionTableABI,
    chain: selectedChain,
  })

  const missionCreatorContract = useContract({
    address: MISSION_CREATOR_ADDRESSES[chainSlug],
    abi: MissionCreator.abi,
    chain: selectedChain,
  })

  const jbControllerContract = useContract({
    address: JBV5_CONTROLLER_ADDRESS,
    abi: JBV5Controller.abi,
    chain: selectedChain,
  })

  const jbDirectoryContract = useContract({
    address: JBV5_DIRECTORY_ADDRESS,
    abi: JBV5Directory.abi,
    chain: selectedChain,
  })

  const jbTokensContract = useContract({
    address: JBV5_TOKENS_ADDRESS,
    abi: JBV5Tokens.abi,
    chain: selectedChain,
  })

  const hatsContract = useContract({
    address: HATS_ADDRESS,
    abi: HatsABI as any,
    chain: selectedChain,
  })

  const projectContract = useContract({
    address: PROJECT_ADDRESSES[chainSlug],
    abi: ProjectsABI,
    chain: selectedChain,
  })

  // Find the best mission to feature - one with active funding, otherwise the newest one
  const featuredMission =
    featuredMissionData?.mission ||
    missions?.find(
      (mission: any) =>
        mission.projectId && mission.projectId > 0 && mission.fundingGoal && mission.fundingGoal > 0
    ) ||
    (missions?.length > 0 ? missions[0] : null)

  // Featured mission data - exactly like launchpad
  const {
    subgraphData: featuredMissionSubgraphData,
    fundingGoal: featuredMissionFundingGoal,
    deadline: featuredMissionDeadline,
  } = useMissionData({
    mission: featuredMission,
    missionTableContract,
    missionCreatorContract,
    jbControllerContract,
    jbDirectoryContract,
    jbTokensContract,
    projectMetadata: featuredMissionData?.projectMetadata,
    _stage: featuredMissionData?._stage,
    _deadline: featuredMissionData?._deadline,
    _refundPeriod: featuredMissionData?._refundPeriod,
    _primaryTerminalAddress: featuredMissionData?._primaryTerminalAddress,
    _token: featuredMissionData?._token,
    _fundingGoal: featuredMissionData?._fundingGoal,
    _ruleset: featuredMissionData?._ruleset,
  })

  const featuredMinUsdGoal = getMissionMinimumUsdGoal(featuredMission?.id)
  const featuredTagline = getMissionTagline(featuredMission?.id, featuredMission?.metadata?.tagline)

  const {
    raisedUsd: featuredRaisedUsd,
    milestoneFunding: featuredFunding,
    milestoneProgressPercent: featuredMilestoneProgress,
    milestoneCaption: featuredMilestoneCaption,
    isLoading: isLoadingFeaturedRaised,
  } = useMissionRaisedProgress({
    projectId: featuredMission?.projectId,
    missionId: featuredMission?.id,
    subgraphVolume: featuredMissionSubgraphData?.volume,
  })

  return (
    <Container>
      <div className="max-w-7xl mx-auto px-4 py-4">

        {/* ── Mobile-only hero bar ─────────────────────────── */}
        <div className="lg:hidden flex flex-wrap items-center gap-3 mb-4 bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-4">
          {/* Avatar */}
          <div className="w-12 h-12 rounded-xl overflow-hidden flex-shrink-0">
            {citizen?.metadata?.image ? (
              <IPFSRenderer
                src={citizen.metadata.image}
                alt={citizen?.metadata?.name || 'Citizen'}
                className="w-full h-full object-cover"
                width={48}
                height={48}
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white font-bold text-lg">
                {citizen?.metadata?.name?.[0] || address?.[2] || 'M'}
              </div>
            )}
          </div>
          {/* Name + greeting */}
          <div className="flex-1 min-w-[140px]">
            <p className="text-white font-semibold truncate">
              {citizen?.metadata?.name || 'Welcome back'}
            </p>
            {showProfileNotice ? (
              <Link
                href={profileEditHref}
                className="inline-flex items-center gap-1 text-amber-300 hover:text-amber-200 text-xs transition-colors"
              >
                <ExclamationTriangleIcon className="w-3 h-3 flex-shrink-0" />
                Profile incomplete — complete it
              </Link>
            ) : (
              <p className="text-white/50 text-xs">MoonDAO Citizen</p>
            )}
            {claimableQuestsCount !== null && claimableQuestsCount > 0 && (
              <Link
                href="/quests"
                className="flex items-center gap-1 mt-0.5 text-purple-300 hover:text-purple-200 text-xs transition-colors"
              >
                <TrophyIcon className="w-3 h-3 flex-shrink-0" />
                {claimableQuestsCount} quest{claimableQuestsCount !== 1 ? 's' : ''} to claim
              </Link>
            )}
          </div>
          {/* Edit profile link */}
          <div className="flex items-center gap-2 flex-shrink-0 ml-[60px] sm:ml-0">
            {citizen && DASHBOARD_TOUR_VIMEO_URL && (
              <button
                type="button"
                onClick={openTour}
                className="inline-flex items-center gap-1 text-xs text-white/60 hover:text-white transition-colors px-2.5 py-1.5 bg-white/5 rounded-lg border border-white/10"
              >
                <PlayCircleIcon className="w-3.5 h-3.5" />
                Tour
              </button>
            )}
            <Link
              href={
                citizen?.metadata?.name && (citizen?.metadata?.id ?? citizen?.id)
                  ? `/citizen/${generatePrettyLinkWithId(
                      citizen.metadata.name,
                      citizen.metadata?.id ?? citizen.id
                    )}`
                  : '/join'
              }
              className="text-xs text-white/60 hover:text-white transition-colors px-2.5 py-1.5 bg-white/5 rounded-lg border border-white/10"
            >
              View
            </Link>
            <Link
              href={
                citizen?.metadata?.name && (citizen?.metadata?.id ?? citizen?.id)
                  ? `/citizen/${generatePrettyLinkWithId(
                      citizen.metadata.name,
                      citizen.metadata?.id ?? citizen.id
                    )}?edit=1`
                  : '/join'
              }
              className="text-xs text-blue-300 hover:text-blue-200 transition-colors px-2.5 py-1.5 bg-blue-500/10 rounded-lg border border-blue-500/20"
            >
              Edit
            </Link>
            <CitizenRenewalStatus />
          </div>
        </div>

        {/* ──────────────── PREMIUM HERO: Greeting + KPIs ──────────────── */}
        <div className="hidden lg:block mb-6">
          {/* Welcome banner */}
          <div className="relative overflow-hidden bg-gradient-to-br from-indigo-900/40 via-blue-900/30 to-purple-900/40 backdrop-blur-xl border border-white/10 rounded-2xl p-4 mb-4">
            {/* decorative gradient blobs */}
            <div className="absolute -top-24 -right-24 w-72 h-72 bg-blue-500/15 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute -bottom-24 -left-24 w-72 h-72 bg-purple-500/15 rounded-full blur-3xl pointer-events-none" />

            <div className="relative flex items-center justify-between gap-6">
              {/* Avatar + Greeting */}
              <div className="flex items-center gap-4 min-w-0">
                {citizen?.metadata?.image ? (
                  <Link
                    href={
                      citizen?.metadata?.name && (citizen?.metadata?.id ?? citizen?.id)
                        ? `/citizen/${generatePrettyLinkWithId(citizen.metadata.name, citizen.metadata?.id ?? citizen.id)}`
                        : '/join'
                    }
                    className="flex-shrink-0"
                  >
                    <div className="w-12 h-12 rounded-xl overflow-hidden ring-2 ring-white/20 shadow-lg shadow-blue-500/20 hover:ring-blue-400/40 transition-all">
                      <IPFSRenderer
                        src={citizen.metadata.image}
                        alt={citizen.metadata.name}
                        className="w-full h-full object-cover"
                        width={48}
                        height={48}
                      />
                    </div>
                  </Link>
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center flex-shrink-0 ring-2 ring-white/20 shadow-lg shadow-blue-500/20">
                    <span className="text-white font-bold text-xl">
                      {citizen?.metadata?.name?.[0] || address?.[2]?.toUpperCase() || 'M'}
                    </span>
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-white/40 text-xs font-semibold uppercase tracking-widest mb-1">
                    Welcome back
                  </p>
                  <h2 className="text-white text-2xl xl:text-3xl font-bold truncate leading-tight">
                    {citizen?.metadata?.name || 'Explorer'}
                  </h2>
                  {!citizen && (
                    <Link
                      href="/join"
                      data-cta-location="dashboard"
                      className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 bg-purple-500/15 border border-purple-400/30 rounded-md text-purple-300 text-xs font-medium hover:bg-purple-500/25 transition-colors"
                    >
                      <SparklesIcon className="w-3.5 h-3.5" />
                      Become a Citizen →
                    </Link>
                  )}
                </div>
              </div>

              {/* View / Edit Profile buttons */}
              {citizen && (
                <div className="flex items-center gap-2 flex-shrink-0">
                  {showProfileNotice && (
                    <div className="inline-flex items-center border border-amber-400/25 rounded-xl overflow-hidden">
                      <Link
                        href={profileEditHref}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 hover:text-amber-200 text-sm font-medium transition-all"
                      >
                        <ExclamationTriangleIcon className="w-4 h-4 flex-shrink-0" />
                        Your profile is incomplete
                      </Link>
                      <button
                        type="button"
                        onClick={dismissProfileNotice}
                        aria-label="Dismiss"
                        className="self-stretch px-2.5 bg-amber-500/10 hover:bg-amber-500/30 text-amber-300/60 hover:text-amber-200 border-l border-amber-400/25 transition-all flex items-center"
                      >
                        <XMarkIcon className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  {claimableQuestsCount !== null && claimableQuestsCount > 0 && (
                    <Link
                      href="/quests"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-purple-500/10 hover:bg-purple-500/20 border border-purple-400/25 rounded-xl text-purple-300 hover:text-purple-200 text-sm font-medium transition-all"
                    >
                      <TrophyIcon className="w-4 h-4 flex-shrink-0" />
                      {claimableQuestsCount} quest{claimableQuestsCount !== 1 ? 's' : ''} to claim
                    </Link>
                  )}
                  {DASHBOARD_TOUR_VIMEO_URL && (
                    <button
                      type="button"
                      onClick={openTour}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-white/70 hover:text-white text-sm font-medium transition-all"
                    >
                      <PlayCircleIcon className="w-4 h-4" />
                      {/* Short label below xl, where this row can carry up to six items. */}
                      <span className="xl:hidden">Tour</span>
                      <span className="hidden xl:inline">Tour Dashboard</span>
                    </button>
                  )}
                  <Link
                    href={
                      citizen?.metadata?.name && (citizen?.metadata?.id ?? citizen?.id)
                        ? `/citizen/${generatePrettyLinkWithId(citizen.metadata.name, citizen.metadata?.id ?? citizen.id)}`
                        : '/citizens'
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-white/70 hover:text-white text-sm font-medium transition-all"
                  >
                    <UserCircleIcon className="w-4 h-4" />
                    View Profile
                  </Link>
                  <Link
                    href={profileEditHref}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/20 rounded-xl text-blue-300 hover:text-blue-200 text-sm font-medium transition-all"
                  >
                    <PencilSquareIcon className="w-4 h-4" />
                    Edit Profile
                  </Link>
                  <CitizenRenewalStatus />
                </div>
              )}
            </div>
          </div>

        </div>

        <ClaimCitizenshipMooney address={address} />

        {/* ──────────────── SINCE YOUR LAST VISIT: what moved while they were away ──────────────── */}
        <SinceLastVisit
          previous={lastVisit}
          record={recordVisit}
          newFeedCount={newFeedCount}
          builderRank={builderRank}
          frankRank={frankRank}
          races={raceSnapshots}
        />

        {/* ──────────────── GET STARTED: the things to do at least once ──────────────── */}
        {citizen && (
          <WelcomeChecklist
            address={address}
            missingProfileFields={missingProfileFields}
            profileEditHref={profileEditHref}
            lockedMooney={isLoadingLockedMooney ? null : Number(lockedMooneyAmount ?? 0)}
            questStatuses={questStatuses}
            matchup={matchupStatus}
          />
        )}

        {/* ──────────────── FOR YOU: personal, time-bound actions ──────────────── */}
        <ForYou
          address={address}
          claimableQuests={claimableQuestsCount}
          checkIn={checkIn}
          contributors={allBuilders}
          nextEvent={upcomingEvents[0] ?? null}
          hasMoonbase={moonbaseShareId === undefined ? null : !!moonbaseShareId}
          matchup={matchupStatus}
          frankLeaderboard={frankCampaign?.leaderboard ?? []}
          citizenId={citizenId}
        />

        {/* ──────────────── THIS WEEK: builders + events, activity, wallet ──────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-6 items-stretch">
          {/* MIDDLE — Recent Activity (6 cols). On desktop the column's content
              is taken out of flow (absolute) so the side columns alone set the
              row height; the activity panel fills that height and scrolls
              inside. Otherwise expanding the feed or summary would stretch
              the side columns' flex-1 boxes into empty space. */}
          <div className="lg:col-span-6 order-2 lg:order-2 relative lg:min-h-[640px]">
          <div className="flex flex-col gap-4 lg:absolute lg:inset-0">
            {/* One live contribution matchup; hides itself when there is none */}
            <div id="evaluate" className="scroll-mt-24 empty:hidden">
              <DashboardMatchupPreview onPickSaved={onMatchupPickSaved} onStatus={setMatchupStatus} />
            </div>
            <div id="activity" className="scroll-mt-24 bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-6 flex-1 flex flex-col lg:min-h-0">
              <SectionHeader
                title="Recent Activity"
                subtitle="Latest happenings across the network"
                icon={<NewspaperIcon className="w-6 h-6 text-blue-400" />}
                actions={
                  <div className="flex gap-2">
                    <SubtleButton color="blue" link="/news">News</SubtleButton>
                    <SubtleButton color="purple" onClick={() => setNewsletterModalOpen(true)}>Subscribe</SubtleButton>
                    <SubtleButton color="indigo" link="/townhall">Town Hall</SubtleButton>
                  </div>
                }
              />
              {/* Scrolls inside the panel at every width: on phones the
                  columns stack, so a feed that kept growing with the page
                  would push the rest of the dashboard out of reach. */}
              <div className="max-h-[70vh] overflow-y-auto -mr-3 pr-3 lg:max-h-none lg:flex-1 lg:min-h-0">
                <ActivitySummaryCard />
                <RecentActivity
                  newestCitizens={newestCitizens}
                  newestJobs={newestJobs}
                  newestListings={(newestListings ?? []).slice(0, 5)}
                  showContributions={false}
                  newSince={lastVisit?.at}
                  onNewCount={setNewFeedCount}
                  extraItems={predictionItems}
                  newestTeams={filteredTeams}
                  proposals={proposals}
                  missions={missions}
                  pageSize={15}
                />
              </div>
            </div>
          </div>
          </div>

          {/* LEFT — Top Builders + Upcoming events (3 cols) */}
          <div className="lg:col-span-3 flex flex-col gap-6 order-3 lg:order-1 min-w-0">
            {topBuilders === null ? (
              // Holds the panel's place while the standings load.
              <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-4 flex-1 min-h-[480px] animate-pulse" />
            ) : topBuilders.length > 0 ? (
              <div className="bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-4 flex-1">
                <SectionHeader
                  small
                  title="Top Builders"
                  icon={<TrophyIcon className="w-5 h-5 text-amber-400" />}
                  actions={<SubtleButton color="teal" link="/contributions#standings">All →</SubtleButton>}
                />
                <p className="text-white/40 text-[11px] -mt-1">
                  {buildersRanked
                    ? 'Ranked by peer votes on contributions'
                    : 'Ranking in progress: more votes needed'}
                </p>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  {topBuilders.map((b, i) => {
                    const name = b.author.name
                    const scored = b.share !== null && b.share > 0
                    const podium = [
                      'bg-amber-400 text-black',
                      'bg-slate-300 text-black',
                      'bg-orange-400 text-black',
                    ][i]
                    return (
                      <Link
                        key={b.key}
                        href={b.author.profileUrl || '/contributions#standings'}
                        className="group flex flex-col items-center gap-1.5 py-3 px-1 rounded-xl hover:bg-white/[0.05] transition-all text-center"
                      >
                        <div className="relative">
                          <div className="w-20 h-20 rounded-xl overflow-hidden flex-shrink-0 ring-2 ring-white/10 group-hover:ring-amber-400/40 transition-all">
                            {b.author.image ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={b.author.image}
                                alt={name}
                                loading="lazy"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center">
                                <span className="text-white font-bold text-xl">{name[0]?.toUpperCase()}</span>
                              </div>
                            )}
                          </div>
                          <span
                            aria-label={`Rank ${i + 1}`}
                            className={`absolute -top-1.5 -left-1.5 w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold tabular-nums ring-2 ring-[#0b0f24] ${
                              scored && podium ? podium : 'bg-slate-700 text-white/80'
                            }`}
                          >
                            {i + 1}
                          </span>
                        </div>
                        <p className="text-white text-xs font-medium truncate w-full">{name}</p>
                        <p className="text-[10px] tabular-nums -mt-1">
                          {b.share === null ? (
                            <span className="text-amber-300/70">Needs votes</span>
                          ) : scored ? (
                            <span className="text-emerald-300">{(b.share * 100).toFixed(1)}% share</span>
                          ) : (
                            <span className="text-white/40">Below cutoff</span>
                          )}
                        </p>
                      </Link>
                    )
                  })}
                </div>
              </div>
            ) : newestCitizens && newestCitizens.length > 0 && (
              // No standings to show (or they failed to load): the old panel.
              <div className="bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-4 flex-1">
                <SectionHeader
                  small
                  title="New Citizens"
                  icon={<UserGroupIcon className="w-5 h-5 text-green-400" />}
                  actions={<SubtleButton color="teal" link="/citizens">All →</SubtleButton>}
                />
                <div className="grid grid-cols-2 gap-2 mt-2">
                  {newestCitizens.slice(0, 8).map((c: any) => {
                    const name = c.name || c.metadata?.name || `Citizen #${c.id}`
                    const image = c.image || c.metadata?.image
                    const location = getCitizenLocation(c)
                    const href = name && c.id
                      ? `/citizen/${generatePrettyLinkWithId(name, c.id)}`
                      : `/citizen/${c.id}`
                    return (
                      <Link
                        key={c.id}
                        href={href}
                        className="group flex flex-col items-center gap-2 py-3 px-1 rounded-xl hover:bg-white/[0.05] transition-all text-center"
                      >
                        <div className="w-20 h-20 rounded-xl overflow-hidden flex-shrink-0 ring-2 ring-white/10 group-hover:ring-green-400/40 transition-all">
                          {image ? (
                            <IPFSRenderer
                              src={image}
                              alt={name}
                              width={80}
                              height={80}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-green-500 to-teal-600 flex items-center justify-center">
                              <span className="text-white font-bold text-xl">{name[0]?.toUpperCase()}</span>
                            </div>
                          )}
                        </div>
                        <p className="text-white text-xs font-medium truncate w-full">{name}</p>
                      </Link>
                    )
                  })}
                </div>
              </div>
            )}

            <UpcomingEvents events={upcomingEvents} />

            <CitizensNearYou
              locations={citizensLocationData}
              citizenId={citizenId}
              profileEditHref={profileEditHref}
            />
          </div>

          {/* RIGHT — Invite, weekly check-in, rewards, wallet (3 cols). First on
              phones, so the invite link and the check-in lead there. */}
          <div className="lg:col-span-3 flex flex-col gap-6 order-1 lg:order-3 min-w-0">
            {citizen?.id != null && (
              <ReferralCard
                citizenId={String(citizen.id)}
                name={String(citizen.metadata?.name ?? '')}
              />
            )}

            {/* Weekly check-in: the habit to build. */}
            <div id="weekly-rewards" className="scroll-mt-24">
              <WeeklyRewardPool onStatus={setCheckIn} />
            </div>

            {/* Quarterly rewards: renders nothing until there is something to claim */}
            {address && <ClaimRewardsSection hideWhenEmpty />}

            {/* Wallet */}
            {address && (
              <WalletInfoCard
                unlockedMooney={MOONEYBalance ?? 0}
                lockedMooney={lockedMooneyAmount ?? 0}
                votingPower={walletVP}
                totalVMOONEY={totalVMOONEY ?? 0}
                isUnlockedLoading={isLoadingMOONEY}
                isLockedLoading={isLoadingLockedMooney}
                isVotingPowerLoading={!!isLoadingVP}
                isVMOONEYLoading={isLoadingVMOONEY}
                setSendModalEnabled={setSendModalEnabled}
              />
            )}

          </div>
        </div>

        {/* ──────────────── FLY WITH FRANK: the campaign and the contest ──────────────── */}
        <FlyWithFrank
          leaderboard={frankCampaign?.leaderboard ?? []}
          projectId={frankCampaign?.projectId ?? undefined}
          address={address}
          citizenId={citizenId}
        />

        {/* ──────────────── PREDICT AND PLAY: races, My Moonbase, daily games ──────────────── */}
        <PredictAndPlay address={address} moonbaseShareId={moonbaseShareId ?? null} />

        {/* Quests Section */}
        <div className="bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-6 mt-8 mb-8">
          <SectionHeader
            title="Quests"
            subtitle="Your next quests: ready to claim first, then what is left to do"
            icon={<TrophyIcon className="w-6 h-6 text-yellow-400" />}
            actions={<SubtleButton color="white" link="/quests">View All →</SubtleButton>}
          />
          <DashboardQuests selectedChain={selectedChain} statuses={questStatuses} />
        </div>

        {/* Proposals: only while a Senate or member vote is live. Between
            votes the list does not change, and For You carries the deadline. */}
        {voteIsLive && featuredProposals.length > 0 && (
          <div className="bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-6 mt-8">
            <SectionHeader
              title={isMemberVote ? 'Member vote is open' : 'With the Senate now'}
              subtitle="Vote on the future of MoonDAO"
              icon={<DocumentTextIcon className="w-6 h-6 text-purple-400" />}
              actions={<SubtleButton color="white" link="/projects">View All →</SubtleButton>}
            />
            <ProposalList noPagination compact feedCardStyle projects={featuredProposals} />
          </div>
        )}

        {/* Launchpad Feature - Featured Mission */}
        {FEATURED_MISSION && (
        <div className="bg-gradient-to-br from-blue-600/20 to-blue-800/20 backdrop-blur-xl border border-blue-500/20 rounded-2xl p-4 sm:p-6 lg:p-8 mt-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
            <div className="min-w-0 flex-1">
              <h3 className="text-lg sm:text-xl lg:text-2xl font-bold text-white mb-2 flex items-center gap-2">
                <RocketLaunchIcon className="w-5 h-5 sm:w-6 sm:h-6 lg:w-7 lg:h-7 flex-shrink-0" />
                <span className="leading-tight">Featured Mission</span>
              </h3>
              <p className="text-blue-200 text-sm sm:text-base leading-tight">
                Support MoonDAO's latest space mission
              </p>
            </div>
            <StandardButton
              className="bg-blue-600/20 hover:bg-blue-600/40 text-blue-300 text-sm px-4 py-2 rounded-lg transition-all"
              link="/launchpad"
            >
              View Launchpad
            </StandardButton>
          </div>

          <div className="bg-black/20 rounded-xl p-4 sm:p-5 lg:p-6 border border-blue-500/20">
            {featuredMission ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 lg:gap-8 items-start">
                {/* Mission image — full grid cell width; no max-w/mx-auto (was shrinking vs stats) */}
                <div className="w-full min-w-0">
                  <div className="relative w-full aspect-square rounded-2xl overflow-hidden shadow-xl">
                    {featuredMission.metadata?.logoUri ? (
                      <IPFSRenderer
                        src={featuredMission.metadata.logoUri}
                        alt={featuredMission.metadata.name || 'Mission'}
                        className="w-full h-full object-cover"
                        width={720}
                        height={720}
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-blue-600/30 to-purple-600/30 flex items-center justify-center">
                        <RocketLaunchIcon className="w-16 h-16 text-blue-400/60" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />

                    {/* Mission Status Badge */}
                    <div className="absolute top-3 right-3">
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-medium backdrop-blur-sm ${
                          featuredMission.projectId && featuredMission.projectId > 0
                            ? 'bg-green-500/20 text-green-300 border border-green-500/30'
                            : 'bg-gray-500/20 text-gray-300 border border-gray-500/30'
                        }`}
                      >
                        {featuredMission.projectId && featuredMission.projectId > 0
                          ? 'Active'
                          : 'Completed'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Mission copy + funding — same width track as image */}
                <div className="w-full min-w-0 space-y-4">
                  {/* Mission Title */}
                  <div>
                    <h4 className="font-bold text-white text-xl lg:text-2xl mb-2 leading-tight">
                      {featuredMission.metadata.name}
                    </h4>
                    {featuredTagline && (
                      <p className="text-blue-200/80 text-sm md:text-base mb-3 leading-relaxed">
                        {featuredTagline}
                      </p>
                    )}
                  </div>
                  {/* Mission Description */}
                  <div>
                    <p className="text-blue-200 text-sm leading-relaxed">
                      {(() => {
                        // Strip HTML tags from description
                        const description =
                          featuredMission.metadata.description ||
                          "Support MoonDAO's mission to democratize space exploration"
                        const strippedDescription = description.replace(/<[^>]*>/g, '').trim()
                        return strippedDescription.length > 200
                          ? `${strippedDescription.substring(0, 200)}...`
                          : strippedDescription
                      })()}
                    </p>
                  </div>{' '}
                  {/* Mission Stats - Exact same as launchpad */}
                  {featuredMission.projectId && featuredMission.projectId > 0 ? (
                    <div className="space-y-4">
                      {featuredFunding && <MissionFundingBreakdown funding={featuredFunding} />}
                      {/* Progress Bar */}
                      {featuredMilestoneProgress != null && (
                        <div className="space-y-2">
                          <div className="flex justify-between items-center">
                            <span className="text-blue-200 text-xs font-medium">
                              Combined progress
                            </span>
                            <span className="text-white font-bold text-sm">
                              {Math.floor(featuredMilestoneProgress)}%
                            </span>
                          </div>
                          <div className="w-full bg-blue-900/30 rounded-full h-2 overflow-hidden">
                            <div
                              className="bg-gradient-to-r from-blue-500 to-purple-500 h-full rounded-full transition-all duration-1000"
                              style={{
                                width: `${Math.min(100, featuredMilestoneProgress)}%`,
                              }}
                            />
                          </div>
                          {featuredMilestoneCaption && (
                            <p className="text-blue-200/60 text-xs">
                              {featuredMilestoneCaption}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Stats Grid */}
                      <div className={`grid grid-cols-2 gap-3 ${featuredFunding ? 'sm:grid-cols-3' : ''}`}>
                        {/* Raised - shown first like on launch page */}
                        {!featuredFunding && (
                          <div className="bg-blue-900/20 rounded-lg p-3 border border-blue-500/10">
                            <div className="flex items-center gap-2 mb-2">
                              <BanknotesIcon className="w-4 h-4 text-blue-400" />
                              <span className="text-blue-200 text-xs font-medium">Raised</span>
                            </div>
                            <p className="text-white font-bold text-sm">
                              {isLoadingFeaturedRaised || featuredRaisedUsd == null ? (
                                <LoadingSpinner width="w-4" height="h-4" />
                              ) : (
                                `$${Math.round(featuredRaisedUsd).toLocaleString()}`
                              )}
                            </p>
                          </div>
                        )}

                        {/* Goal - shown second like on launch page */}
                        <div className="bg-blue-900/20 rounded-lg p-3 border border-blue-500/10">
                          <div className="flex items-center gap-2 mb-2">
                            <TrophyIcon className="w-4 h-4 text-blue-400" />
                            <span className="text-blue-200 text-xs font-medium">
                              {featuredMinUsdGoal != null ? 'Milestone' : 'Goal'}
                            </span>
                            {featuredMinUsdGoal != null ? (
                              <Tooltip
                                compact
                                text={MISSION_MINIMUM_GOAL_TOOLTIP}
                                buttonClassName="!h-3.5 !w-3.5 !text-[8px] !pl-0 -ml-0.5"
                              >
                                ?
                              </Tooltip>
                            ) : null}
                          </div>
                          <p className="text-white font-bold text-sm">
                            {featuredMinUsdGoal != null
                              ? `$${featuredMinUsdGoal.toLocaleString('en-US')}`
                              : featuredMissionFundingGoal
                                ? truncateTokenValue(featuredMissionFundingGoal / 1e18, 'ETH')
                                : '0'}
                            {featuredMinUsdGoal != null ? '' : ' ETH'}
                          </p>
                        </div>

                        {/* Contributions */}
                        <div className="bg-blue-900/20 rounded-lg p-3 border border-blue-500/10">
                          <div className="flex items-center gap-2 mb-2">
                            <UserGroupIcon className="w-4 h-4 text-blue-400" />
                            <span className="text-blue-200 text-xs font-medium">Contributions</span>
                          </div>
                          <p className="text-white font-bold text-sm">
                            {featuredMissionSubgraphData?.paymentsCount || 0}
                          </p>
                        </div>

                        {/* Time */}
                        <div className="bg-blue-900/20 rounded-lg p-3 border border-blue-500/10">
                          <div className="flex items-center gap-2 mb-2">
                            <TrophyIcon className="w-4 h-4 text-blue-400" />
                            <span className="text-blue-200 text-xs font-medium">Time</span>
                          </div>
                          <p className="text-white font-bold text-sm">
                            {(() => {
                              if (!featuredMissionDeadline)
                                return (
                                  <span className="flex items-left gap-2">
                                    <LoadingSpinner width="w-4" height="h-4" />
                                  </span>
                                )

                              const now = Date.now()
                              if (featuredMissionDeadline <= now) return 'Expired'

                              const daysLeft = Math.floor(
                                (featuredMissionDeadline - now) / (1000 * 60 * 60 * 24)
                              )
                              return daysLeft > 0 ? `${daysLeft}d left` : 'Less than 1d left'
                            })()}
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-blue-900/20 rounded-lg p-4 border border-blue-500/10 text-center">
                      <p className="text-blue-200 text-sm mb-2">Mission in Planning</p>
                      <p className="text-white font-medium text-xs">
                        This mission is being prepared for launch
                      </p>
                    </div>
                  )}
                  {/* Action Buttons */}
                  <div className="flex gap-3 pt-2">
                    <StandardButton
                      className="bg-gradient-to-r from-[#6C407D] to-[#5F4BA2] hover:from-[#7A4A8C] hover:to-[#6B57B7] text-white px-4 py-2 rounded-lg text-sm font-medium transition-all w-full"
                      link={`/mission/${featuredMission.id}`}
                    >
                      Contribute
                    </StandardButton>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-8">
                <div className="w-16 h-16 bg-blue-600/20 rounded-xl flex items-center justify-center text-blue-400 mx-auto mb-4">
                  <RocketLaunchIcon className="w-8 h-8" />
                </div>
                <h4 className="font-bold text-white text-xl mb-2">Missions Loading</h4>
                <p className="text-blue-200 text-sm mb-4">
                  We're preparing exciting new missions for space exploration.
                </p>
                <div className="text-blue-300 text-xs">Stay tuned for mission updates!</div>
              </div>
            )}
          </div>
        </div>
        )}

        {/* Open Jobs Section - Full Width. Hidden when nothing is open. */}
        {newestJobs && newestJobs.length > 0 && (
        <div className="mt-8 mb-8">
          <div className="bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-6">
            <SectionHeader
              title="Open Jobs"
              subtitle="Find open positions within the MoonDAO Network"
              icon={<BriefcaseIcon className="w-6 h-6 text-blue-400" />}
              actions={<SubtleButton color="white" link="/jobs">View All →</SubtleButton>}
            />
            {newestJobs && newestJobs.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {featuredJobs.map((job: any) => (
                  <Link
                    key={job.id}
                    href={job?.id !== undefined ? `/jobs/${job.id}` : '/jobs'}
                    className="flex items-center gap-3 bg-black/20 hover:bg-black/40 border border-white/5 hover:border-white/10 rounded-xl p-3 transition-all"
                  >
                    <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center text-white flex-shrink-0">
                      <BriefcaseIcon className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-white font-medium text-sm truncate">{job?.title || 'Open Position'}</h4>
                      {job?.description && typeof job.description === 'string' && (
                        <p className="text-gray-400 text-xs truncate mt-0.5">{job.description}</p>
                      )}
                    </div>
                    <ArrowRightIcon className="w-4 h-4 text-gray-400 flex-shrink-0" />
                  </Link>
                ))}
              </div>
            ) : (
              <div className="flex items-center justify-center py-10">
                <div className="text-center">
                  <BriefcaseIcon className="w-10 h-10 text-gray-500 mx-auto mb-2" />
                  <p className="text-gray-400 text-sm">No open positions right now</p>
                </div>
              </div>
            )}
          </div>
        </div>
        )}

        {/* Active Projects Section - Full Width */}
        <DashboardActiveProjects
          currentProjects={featuredProjects}
          usdBudget={USD_BUDGET}
          showBudget={ANNOUNCE_PROJECT_BUDGET}
          maxProjects={6}
        />

        {/* Marketplace Section - Full Width */}
        <div className="mt-8 mb-8">
          <NewMarketplaceListings
            selectedChain={selectedChain}
            teamContract={teamContract}
            marketplaceTableContract={marketplaceTableContract}
            initialListings={featuredListings}
            title="From the marketplace"
            subtitle="A different pick of what Teams are offering, each visit"
          />
        </div>

        {/* Global Community Map - Enhanced */}
        <div className="bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-6 mb-8">
          <SectionHeader
            title="Global Community"
            subtitle="MoonDAO citizens around the world"
            icon={<GlobeAmericasIcon className="w-6 h-6 text-teal-400" />}
            actions={<SubtleButton color="teal" link="/map">Explore Map →</SubtleButton>}
          />

          {/* Mobile: lightweight stats grid + CTA instead of 3D globe */}
          <div className="sm:hidden">
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="bg-white/5 rounded-xl p-4 border border-white/10 text-center">
                <div className="text-2xl font-bold text-white">
                  {citizensCount || countCitizensFromLocationData(citizensLocationData || []) || 0}
                </div>
                <div className="text-xs text-white/60 mt-1">Global Citizens</div>
              </div>
              <div className="bg-white/5 rounded-xl p-4 border border-white/10 text-center">
                <div className="text-2xl font-bold text-white">
                  {countUniqueCountries(citizensLocationData)}
                </div>
                <div className="text-xs text-white/60 mt-1">Countries</div>
              </div>
              <div className="bg-white/5 rounded-xl p-4 border border-white/10 text-center">
                <div className="text-2xl font-bold text-white">24/7</div>
                <div className="text-xs text-white/60 mt-1">Active Community</div>
              </div>
              <div className="bg-white/5 rounded-xl p-4 border border-white/10 text-center">
                <div className="text-2xl font-bold text-white">{filteredTeams?.length ?? 0}</div>
                <div className="text-xs text-white/60 mt-1">Total Teams</div>
              </div>
            </div>
            <Link
              href="/map"
              className="flex items-center justify-center gap-2 bg-teal-600/20 hover:bg-teal-600/30 border border-teal-500/30 rounded-xl py-4 transition-all text-teal-300 font-semibold"
            >
              <GlobeAmericasIcon className="w-5 h-5" />
              Explore the Community Map
            </Link>
          </div>

          {/* Desktop: full 3-D globe */}
          <div
            className={`relative w-full h-[400px] sm:h-[500px] lg:h-[650px] xl:h-[700px] ${networkCard.base} overflow-hidden hidden sm:block`}
          >
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="flex items-center justify-center">
                <LazyEarth
                  pointsData={citizensLocationData || []}
                  width={undefined}
                  height={undefined}
                />
              </div>
            </div>

            {/* Enhanced Stats overlay with optimized glassmorphism */}
            <div
              className="absolute top-3 left-3 sm:top-4 sm:left-4 lg:top-6 lg:left-6 bg-black/60 backdrop-blur-sm rounded-xl sm:rounded-2xl p-3 sm:p-4 lg:p-6 border border-white/10 max-w-[120px] sm:max-w-none"
              style={{ contain: 'paint' }}
            >
              <div className="text-white">
                <div className="text-lg sm:text-2xl lg:text-3xl font-bold mb-1 leading-tight">
                  {citizensCount ||
                    countCitizensFromLocationData(citizensLocationData || []) ||
                    0}
                </div>
                <div className="text-xs sm:text-sm opacity-90 leading-tight">Global Citizens</div>
              </div>
            </div>

            <div
              className="absolute top-3 right-3 sm:top-4 sm:right-4 lg:top-6 lg:right-6 bg-black/60 backdrop-blur-sm rounded-xl sm:rounded-2xl p-3 sm:p-4 lg:p-6 border border-white/10 max-w-[120px] sm:max-w-none"
              style={{ contain: 'paint' }}
            >
              <div className="text-white">
                <div className="text-lg sm:text-2xl lg:text-3xl font-bold mb-1 leading-tight">
                  {countUniqueCountries(citizensLocationData)} {/* Unique countries */}
                </div>
                <div className="text-xs sm:text-sm opacity-90 leading-tight">Countries</div>
              </div>
            </div>

            <div
              className="absolute bottom-3 left-3 sm:bottom-4 sm:left-4 lg:bottom-6 lg:left-6 bg-black/60 backdrop-blur-sm rounded-xl sm:rounded-2xl p-3 sm:p-4 lg:p-6 border border-white/10 max-w-[120px] sm:max-w-none"
              style={{ contain: 'paint' }}
            >
              <div className="text-white">
                <div className="text-lg sm:text-2xl lg:text-3xl font-bold mb-1 leading-tight">
                  24/7
                </div>
                <div className="text-xs sm:text-sm opacity-90 leading-tight">Active Community</div>
              </div>
            </div>

            <div
              className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 lg:bottom-6 lg:right-6 bg-black/60 backdrop-blur-sm rounded-xl sm:rounded-2xl p-3 sm:p-4 lg:p-6 border border-white/10 max-w-[120px] sm:max-w-none"
              style={{ contain: 'paint' }}
            >
              <div className="text-white">
                <div className="text-lg sm:text-2xl lg:text-3xl font-bold mb-1 leading-tight">
                  {filteredTeams?.length ?? 0}
                </div>
                <div className="text-xs sm:text-sm opacity-90 leading-tight">Total Teams</div>
              </div>
            </div>
          </div>{/* /desktop globe */}
        </div>


      </div>

      {/* Newsletter Modal */}
      {newsletterModalOpen && <NewsletterSubModal setEnabled={setNewsletterModalOpen} />}

      {/* Send Modal */}
      {sendModalEnabled && (
        <SendModal
          account={account}
          selectedChain={selectedChain}
          setEnabled={setSendModalEnabled}
          networkIcon={
            <Image
              src={`/icons/networks/${chainSlug}.svg`}
              width={20}
              height={20}
              alt="Network Icon"
              className="object-contain"
            />
          }
          nativeBalance={nativeBalance}
          tokens={walletTokens}
        />
      )}

      {/* Citizen Metadata Modal */}
      {citizenMetadataModalEnabled && citizen && (
        <CitizenMetadataModal
          nft={citizen}
          selectedChain={selectedChain}
          setEnabled={setCitizenMetadataModalEnabled}
        />
      )}

      {/* Dashboard Tour Modal */}
      {tourOpen && citizen && (
        <DashboardTourModal
          source={tourSource}
          profileEditHref={profileEditHref}
          onClose={closeTour}
        />
      )}

      {/* Extended Footer */}
      <ExpandedFooter hasCallToAction={false} darkBackground={true} isFullwidth={true} />
    </Container>
  )
}
