import {
  CITIZEN_TABLE_ADDRESSES,
  CITIZEN_TABLE_NAMES,
  DEFAULT_CHAIN_V5,
  DISCORD_GUILD_ID,
  JOBS_TABLE_ADDRESSES,
  JOBS_TABLE_NAMES,
  MARKETPLACE_TABLE_ADDRESSES,
  MARKETPLACE_TABLE_NAMES,
  PROJECT_TABLE_ADDRESSES,
  PROJECT_TABLE_NAMES,
  TEAM_TABLE_ADDRESSES,
  TEAM_TABLE_NAMES,
} from 'const/config'
import { BLOCKED_CITIZENS } from 'const/whitelist'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'
import { useContext, useEffect } from 'react'
import { getContract, readContract } from 'thirdweb'
import CitizenContext from '@/lib/citizen/citizen-context'
import { LISTED_CITIZENS_SQL } from '@/lib/citizen/visibility'
import { getContributions } from '@/lib/contributions/getContributions'
import { getCurrentContributionCycle } from '@/lib/contributions/getOnchainContributions'
import { getMatchupAuthors } from '@/lib/contributions/matchupAuthors'
import type { IdentifiedContribution } from '@/lib/contributions/matchups'
import { countCitizens, countCountries } from '@/lib/dashboard/communityCounts'
import {
  announcementPost,
  backingPosts,
  citizenPosts,
  mergeFeed,
  newsPost,
  teamPosts,
  townHallPost,
  workPost,
} from '@/lib/dashboard/feed'
import type { DashboardProps, FeedPost } from '@/lib/dashboard/types'
import { fetchAnnouncements } from '@/lib/discord/announcements'
import { openJobsWhere, parseJobMetadata } from '@/lib/jobs/jobMetadata'
import { getCitizensLocationData } from '@/lib/map'
import { formatListingPrice, isGiftListing } from '@/lib/marketplace/listing'
import { getMissionInfo, getRecentDonations } from '@/lib/mission/recentDonations'
import { PROJECT_ACTIVE } from '@/lib/nance/types'
import { getRecentCitizenTransfers, getRecentTeamTransfers } from '@/lib/network/networkSubgraph'
import { getLivePhaseOverride, resolveLivePhase } from '@/lib/operator/cyclePhase'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { excludeNonProjectProposals } from '@/lib/project/excludeNonProjectProposals'
import { getCurrentCycleProposals } from '@/lib/project/getCurrentCycleProposals'
import { isBlockedProject } from '@/lib/project/isBlockedProject'
import { Project } from '@/lib/project/useProjectData'
import queryTable from '@/lib/tableland/queryTable'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { serverClient } from '@/lib/thirdweb/serverClient'
import { getUpcomingLumaEvents } from '@/lib/townhall/luma'
import { getSummaries } from '@/lib/townhall/summaries'
import { loadFeedProps } from '@/lib/updates/loadFeed'
import { useActiveAccount, useLogin, useWallets } from '@/lib/wallet/hooks'
import Container from '../components/layout/Container'
import WebsiteHead from '../components/layout/Head'
import { LoadingSpinner } from '../components/layout/LoadingSpinner'
import DashboardSignInPrompt from '@/components/dashboard/DashboardSignInPrompt'
import ReferralCard from '@/components/home/ReferralCard'
import CitizenExpiredPanel from '@/components/subscription/CitizenExpiredPanel'

// Dynamic import for SignedInDashboard (client-side only)
const SignedInDashboard = dynamic(() => import('@/components/home/SignedInDashboard'), {
  ssr: false,
  loading: () => (
    <Container>
      <div className="flex items-center justify-center min-h-screen">
        <LoadingSpinner width="w-12" height="h-12" />
      </div>
    </Container>
  ),
})

export default function Dashboard(props: DashboardProps) {
  const router = useRouter()
  const { ready, authenticated } = usePrivyAccount()
  const { login } = useLogin()
  const { citizen, expiredCitizen, isLoading } = useContext(CitizenContext)
  const address = useActiveAccount()?.address
  const { ready: walletsReady, wallets } = useWallets()
  // Citizenship is looked up by wallet, and the wallet connects after the sign-in.
  const connecting =
    authenticated &&
    !citizen &&
    !expiredCitizen &&
    !address &&
    (!walletsReady || wallets.length > 0)
  const checking = !ready || isLoading || connecting

  // Signed-in non-citizens still go home. A logged-out visit stays here so
  // the reminder email can show a sign-in button instead of bouncing to '/'.
  useEffect(() => {
    if (checking || !authenticated) return
    if (!citizen && !expiredCitizen) {
      router.push('/')
    }
  }, [authenticated, checking, citizen, expiredCitizen, router])

  if (checking) {
    return (
      <Container>
        <div className="flex flex-col items-center justify-center gap-6 min-h-screen">
          <LoadingSpinner width="w-12" height="h-12" />
          {connecting && (
            <p role="status" className="px-6 text-center text-white/80">
              Connecting your wallet… If this takes long, refresh the page or sign out and back in.
            </p>
          )}
        </div>
      </Container>
    )
  }

  if (!authenticated) {
    return (
      <>
        <WebsiteHead title="Dashboard" description="Sign in to open your MoonDAO dashboard." />
        <Container>
          <DashboardSignInPrompt onSignIn={() => login()} />
        </Container>
      </>
    )
  }

  if (!citizen) {
    // Expired citizenship: hide the dashboard behind the renewal prompt.
    // Anyone else is mid-redirect.
    return expiredCitizen ? (
      <>
        <WebsiteHead
          title="Dashboard"
          description="Extend your MoonDAO Citizenship to regain access to your dashboard."
        />
        <Container>
          <CitizenExpiredPanel feature="Your citizen dashboard" />
          {/* Lapsed members can still refer and earn. */}
          <div className="mx-auto mb-16 w-full max-w-2xl">
            <ReferralCard
              citizenId={String(expiredCitizen.metadata?.id ?? expiredCitizen.id)}
              name={String(expiredCitizen.metadata?.name ?? '')}
            />
          </div>
        </Container>
      </>
    ) : null
  }

  return (
    <>
      <WebsiteHead
        title="Dashboard"
        description="Your MoonDAO citizen dashboard: contribute, vote, get projects funded and meet the network."
      />
      <SignedInDashboard {...props} />
    </>
  )
}

/** Posts sent to the page, of which it opens with a few. */
const FEED_LIMIT = 15
const TOWN_HALLS_SHOWN = 2
const NEWS_SHOWN = 3
const ANNOUNCEMENTS_SHOWN = 3
const BACKINGS_SHOWN = 2
const PREVIEWS_EACH = 2
const NEW_LISTING_MS = 14 * 24 * 60 * 60 * 1000

export async function getStaticProps() {
  // Import ABIs only on server-side to reduce client bundle
  const CitizenTableABI = (await import('const/abis/CitizenTable.json')).default
  const MarketplaceTableABI = (await import('const/abis/MarketplaceTable.json')).default
  const JobTableABI = (await import('const/abis/JobBoardTable.json')).default
  const TeamTableABI = (await import('const/abis/TeamTable.json')).default
  const ProjectTableABI = (await import('const/abis/ProjectTable.json')).default

  const posts: FeedPost[] = []
  let jobPreviews: DashboardProps['jobs'] = []
  let listingPreviews: DashboardProps['listings'] = []
  let teamsCount = 0
  let proposals: DashboardProps['proposals'] = { open: [], inReview: [] }
  let activeProjectsCount = 0

  const contractOperations = async () => {
    try {
      const chain = DEFAULT_CHAIN_V5
      const chainSlug = getChainSlug(chain)

      const citizenTableContract = CITIZEN_TABLE_ADDRESSES[chainSlug]
        ? getContract({
            client: serverClient,
            address: CITIZEN_TABLE_ADDRESSES[chainSlug],
            chain: chain,
            abi: CitizenTableABI as any,
          })
        : null

      const marketplaceTableContract = getContract({
        client: serverClient,
        address: MARKETPLACE_TABLE_ADDRESSES[chainSlug],
        chain: chain,
        abi: MarketplaceTableABI as any,
      })

      const jobTableContract = getContract({
        client: serverClient,
        address: JOBS_TABLE_ADDRESSES[chainSlug],
        chain: chain,
        abi: JobTableABI as any,
      })

      const teamTableContract = TEAM_TABLE_ADDRESSES[chainSlug]
        ? getContract({
            client: serverClient,
            address: TEAM_TABLE_ADDRESSES[chainSlug],
            chain: chain,
            abi: TeamTableABI as any,
          })
        : null

      const projectTableContract = PROJECT_TABLE_ADDRESSES[chainSlug]
        ? getContract({
            client: serverClient,
            address: PROJECT_TABLE_ADDRESSES[chainSlug],
            chain: chain,
            abi: ProjectTableABI as any,
          })
        : null

      const [
        citizenTableNameResolved,
        marketplaceTableName,
        jobTableName,
        teamTableNameResolved,
        projectTableNameResolved,
      ] = await Promise.all([
        citizenTableContract
          ? readContract({
              contract: citizenTableContract,
              method: 'getTableName',
            }).catch((error) => {
              console.error('Error reading citizen table name:', error)
              return ''
            })
          : Promise.resolve(''),
        readContract({
          contract: marketplaceTableContract,
          method: 'getTableName',
        }).catch((error) => {
          console.error('Error reading marketplace table name:', error)
          return ''
        }),
        readContract({ contract: jobTableContract, method: 'getTableName' }).catch((error) => {
          console.error('Error reading job table name:', error)
          return ''
        }),
        teamTableContract
          ? readContract({ contract: teamTableContract, method: 'getTableName' }).catch((error) => {
              console.error('Error reading team table name:', error)
              return ''
            })
          : Promise.resolve(''),
        projectTableContract
          ? readContract({
              contract: projectTableContract,
              method: 'getTableName',
            }).catch((error) => {
              console.error('Error reading project table name:', error)
              return ''
            })
          : Promise.resolve(''),
      ])

      const citizenTableName = citizenTableNameResolved || CITIZEN_TABLE_NAMES[chainSlug] || ''
      const teamTableName = teamTableNameResolved || TEAM_TABLE_NAMES[chainSlug] || ''
      const projectTableName = projectTableNameResolved || PROJECT_TABLE_NAMES[chainSlug] || ''
      // Marketplace and Jobs tables previously had no fallback. When the
      // on-chain `getTableName()` read fails (RPC blip / ISR build hiccup),
      // queries silently returned empty arrays.
      const marketplaceTableNameWithFallback =
        marketplaceTableName || MARKETPLACE_TABLE_NAMES[chainSlug] || ''
      const jobTableNameWithFallback = jobTableName || JOBS_TABLE_NAMES[chainSlug] || ''

      const blockedIdsCondition =
        BLOCKED_CITIZENS.size > 0 ? `id NOT IN (${Array.from(BLOCKED_CITIZENS).join(',')})` : ''
      const deletedCondition = "view != ''"
      const citizenWhereConditions = [blockedIdsCondition, deletedCondition]
        .filter(Boolean)
        .join(' AND ')
      const citizenWhereClause = citizenWhereConditions ? ` WHERE ${citizenWhereConditions}` : ''
      const [citizens, citizensCountResult, listings, jobs, teams, projects] = await Promise.all([
        citizenTableName
          ? queryTable(
              chain,
              `SELECT * FROM ${citizenTableName}${citizenWhereClause} AND ${LISTED_CITIZENS_SQL} ORDER BY id DESC LIMIT 8`
            ).catch((error) => {
              console.error('Error querying citizen table:', error)
              return []
            })
          : Promise.resolve([]),
        citizenTableName
          ? queryTable(
              chain,
              `SELECT COUNT(*) as count FROM ${citizenTableName}${citizenWhereClause}`
            ).catch((error) => {
              console.error('Error querying citizen count:', error)
              return [{ count: 0 }]
            })
          : Promise.resolve([{ count: 0 }]),
        marketplaceTableNameWithFallback
          ? queryTable(
              chain,
              `SELECT * FROM ${marketplaceTableNameWithFallback} WHERE (startTime = 0 OR startTime <= ${Math.floor(
                Date.now() / 1000
              )}) AND (endTime = 0 OR endTime >= ${Math.floor(
                Date.now() / 1000
              )}) ORDER BY id DESC LIMIT 5`
            ).catch((error) => {
              console.error('Error querying marketplace table:', error)
              return []
            })
          : Promise.resolve([]),
        jobTableNameWithFallback
          ? queryTable(
              chain,
              `SELECT * FROM ${jobTableNameWithFallback} WHERE ${openJobsWhere()} ORDER BY id DESC LIMIT 100`
            ).catch((error) => {
              console.error('Error querying job board table:', error)
              return []
            })
          : Promise.resolve([]),
        teamTableName
          ? queryTable(chain, `SELECT * FROM ${teamTableName} ORDER BY id DESC`).catch((error) => {
              console.error('Error querying team table:', error)
              return []
            })
          : Promise.resolve([]),
        projectTableName
          ? queryTable(chain, `SELECT * FROM ${projectTableName} ORDER BY id DESC`).catch(
              (error) => {
                console.error('Error querying project table:', error)
                return []
              }
            )
          : Promise.resolve([]),
      ])

      const citizensCount = Number(citizensCountResult?.[0]?.count ?? 0)
      return { citizens, citizensCount, listings, jobs, teams, projects }
    } catch (error) {
      console.error('Contract operations failed:', error)
      return {
        citizens: [],
        citizensCount: 0,
        listings: [],
        jobs: [],
        teams: [],
        projects: [],
      }
    }
  }

  const getLocationData = async () => {
    try {
      const locationData = await getCitizensLocationData()
      return locationData
    } catch (error) {
      console.error('Location data fetch failed:', error)
      return []
    }
  }

  // The calendar decides what's next, so skipped weeks and special guests show
  // up as they are.
  const getNextEvent = async () => {
    const [event] = await getUpcomingLumaEvents(1)
    return event ? { name: event.name, startAt: event.startAt, url: event.url } : null
  }

  const getWorkPosts = async () => {
    const entries = (await getContributions()).slice(0, FEED_LIMIT)
    const authors = await getMatchupAuthors(
      entries.map(({ key, wallet, name }) => ({ id: key, wallet, name } as IdentifiedContribution))
    )
    return entries.map((entry) => workPost(entry, authors[entry.key]))
  }

  const getTownHallPosts = async () =>
    (await getSummaries({ limit: TOWN_HALLS_SHOWN })).summaries.map(townHallPost)

  const getNewsPosts = async () =>
    (await loadFeedProps()).entries.slice(0, NEWS_SHOWN).map(newsPost)

  const getAnnouncementPosts = async () =>
    (await fetchAnnouncements(ANNOUNCEMENTS_SHOWN))
      .map((message) => announcementPost(message, DISCORD_GUILD_ID))
      .filter((post): post is FeedPost => !!post)

  const getBackingPosts = async () => {
    const donations = await getRecentDonations()
    const [missions, authors] = await Promise.all([
      getMissionInfo(donations),
      getMatchupAuthors(
        donations.map((d) => {
          const wallet = d.from.toLowerCase()
          return { id: wallet, wallet } as IdentifiedContribution
        })
      ),
    ])
    return backingPosts(donations, missions, authors).slice(0, BACKINGS_SHOWN)
  }

  const [
    contractResult,
    locationResult,
    recentCitizenResult,
    recentTeamResult,
    eventResult,
    cycleResult,
    workResult,
    townHallResult,
    newsResult,
    announcementResult,
    backingResult,
  ] = await Promise.allSettled([
    contractOperations(),
    getLocationData(),
    getRecentCitizenTransfers(50),
    getRecentTeamTransfers(20),
    getNextEvent(),
    getCurrentContributionCycle(),
    getWorkPosts(),
    getTownHallPosts(),
    getNewsPosts(),
    getAnnouncementPosts(),
    getBackingPosts(),
  ])
  if (eventResult.status === 'rejected') {
    console.error('Next event fetch failed:', eventResult.reason)
  }
  for (const result of [
    workResult,
    townHallResult,
    newsResult,
    announcementResult,
    backingResult,
  ]) {
    if (result.status === 'fulfilled') posts.push(...result.value)
    else console.error('Dashboard feed source failed:', result.reason)
  }
  if (cycleResult.status === 'rejected') {
    console.error('Contribution cycle read failed:', cycleResult.reason)
  }

  let citizensCount = 0
  let jobsCount = 0
  if (contractResult.status === 'fulfilled') {
    const { citizens, listings, jobs, teams, projects } = contractResult.value
    // Build tokenId→blockTimestamp maps from Etherscan transfer data
    const recentCitizenTransfers =
      recentCitizenResult.status === 'fulfilled' ? recentCitizenResult.value : []
    const recentTeamTransfers =
      recentTeamResult.status === 'fulfilled' ? recentTeamResult.value : []
    const mintTsMap: Record<string, number> = {}
    for (const t of recentCitizenTransfers) {
      if (t.tokenId && t.blockTimestamp && !(t.tokenId in mintTsMap)) {
        mintTsMap[t.tokenId] = Number(t.blockTimestamp)
      }
    }
    const teamMintTsMap: Record<string, number> = {}
    for (const t of recentTeamTransfers) {
      if (t.tokenId && t.blockTimestamp && !(t.tokenId in teamMintTsMap)) {
        teamMintTsMap[t.tokenId] = Number(t.blockTimestamp)
      }
    }
    citizensCount = contractResult.value.citizensCount
    const { mergePrivateProfiles } = await import('@/lib/citizen/privateProfile/read')
    posts.push(
      ...citizenPosts(
        (await mergePrivateProfiles(citizens as any[]))
          .filter((c: any) => !BLOCKED_CITIZENS.has(c.id) && c.view !== '' && c.view !== 'private')
          .map((c: any) => ({ ...c, mintTimestamp: mintTsMap[String(c.id)] }))
      ),
      ...teamPosts(
        teams.map((t: any) => ({ ...t, mintTimestamp: teamMintTsMap[String(t.id)] })).slice(0, 5)
      )
    )
    const teamOf = (id: unknown) => {
      const team = teams.find((t: any) => String(t.id) === String(id))
      return team ? { name: team.name, image: team.image } : undefined
    }
    listingPreviews = listings
      .filter(
        (l: any) => !isGiftListing(l) && Number(l.timestamp) * 1000 > Date.now() - NEW_LISTING_MS
      )
      .slice(0, PREVIEWS_EACH)
      .map((l: any) => ({
        id: l.id,
        title: l.title,
        image: l.image,
        price: formatListingPrice(l, true).display,
      }))
    jobsCount = jobs.length
    jobPreviews = jobs.slice(0, PREVIEWS_EACH).map((j: any) => {
      const { compensation, location } = parseJobMetadata(j.metadata)
      const team = teamOf(j.teamId)
      return {
        id: j.id,
        title: j.title,
        detail: [compensation, location].filter(Boolean).join(', ') || team?.name || 'Open now',
        team,
      }
    })
    teamsCount = teams.length

    const allProjects = projects as Project[]
    const active = (
      await excludeNonProjectProposals(
        allProjects.filter((project) => Number(project.active) === PROJECT_ACTIVE)
      )
    ).filter((project) => !isBlockedProject(project))
    activeProjectsCount = active.length

    // Senate failures stay at active = PENDING in the table, including ballots
    // that closed under quorum (`tallyVotes` does not flag those). The live
    // phase tells getCurrentCycleProposals to drop them once the Senate window
    // ends.
    try {
      const livePhase = resolveLivePhase(await getLivePhaseOverride())
      const live = await getCurrentCycleProposals(allProjects, DEFAULT_CHAIN_V5, {
        isSenateVote: livePhase === 'senate',
      })
      const preview = (p: Project) => ({ mdp: p.MDP, name: p.name })
      proposals = {
        open: live.filter((p) => p.tempCheckApproved).map(preview),
        inReview: live.filter((p) => !p.tempCheckApproved).map(preview),
      }
    } catch (error) {
      console.error('Dashboard proposals failed:', error)
    }
  }

  const locations = locationResult.status === 'fulfilled' ? locationResult.value : []

  const props: DashboardProps = {
    feed: mergeFeed(posts, FEED_LIMIT),
    jobs: jobPreviews,
    listings: listingPreviews,
    proposals,
    contributionCycle: cycleResult.status === 'fulfilled' ? cycleResult.value : null,
    nextEvent: eventResult.status === 'fulfilled' ? eventResult.value : null,
    counts: {
      citizens: citizensCount || countCitizens(locations),
      countries: countCountries(locations),
      teams: teamsCount,
      jobs: jobsCount,
      activeProjects: activeProjectsCount,
    },
  }

  return {
    // Table rows can carry undefined fields, which Next refuses to serialize.
    props: JSON.parse(JSON.stringify(props)),
    revalidate: 60,
  }
}
