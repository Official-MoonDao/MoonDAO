import { useLogin } from '@privy-io/react-auth'
import {
  CITIZEN_TABLE_ADDRESSES,
  CITIZEN_TABLE_NAMES,
  DEFAULT_CHAIN_V5,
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
import { countCitizens, countCountries } from '@/lib/dashboard/communityCounts'
import type { DashboardProps, DashboardProposal } from '@/lib/dashboard/types'
import { getCitizensLocationData } from '@/lib/map'
import { PROJECT_ACTIVE } from '@/lib/nance/types'
import { getRecentCitizenTransfers, getRecentTeamTransfers } from '@/lib/network/networkSubgraph'
import { getLivePhaseOverride, resolveLivePhase } from '@/lib/operator/cyclePhase'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { enrichProjectNames } from '@/lib/project/enrichProjectNames'
import { excludeNonProjectProposals } from '@/lib/project/excludeNonProjectProposals'
import { getCurrentCycleProposals } from '@/lib/project/getCurrentCycleProposals'
import { getProjectDisplayName } from '@/lib/project/getProjectDisplayName'
import { isBlockedProject } from '@/lib/project/isBlockedProject'
import { Project } from '@/lib/project/useProjectData'
import queryTable from '@/lib/tableland/queryTable'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { serverClient } from '@/lib/thirdweb/serverClient'
import { getUpcomingLumaEvents } from '@/lib/townhall/luma'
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
  const checking = !ready || isLoading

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
        <div className="flex items-center justify-center min-h-screen">
          <LoadingSpinner width="w-12" height="h-12" />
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

export async function getStaticProps() {
  // Import ABIs only on server-side to reduce client bundle
  const CitizenTableABI = (await import('const/abis/CitizenTable.json')).default
  const MarketplaceTableABI = (await import('const/abis/MarketplaceTable.json')).default
  const JobTableABI = (await import('const/abis/JobBoardTable.json')).default
  const TeamTableABI = (await import('const/abis/TeamTable.json')).default
  const ProjectTableABI = (await import('const/abis/ProjectTable.json')).default

  let newestCitizens: DashboardProps['newestCitizens'] = []
  let newestListings: DashboardProps['newestListings'] = []
  let newestJobs: DashboardProps['newestJobs'] = []
  let newestTeams: DashboardProps['newestTeams'] = []
  let teamsCount = 0
  let proposals: DashboardProposal[] = []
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
              `SELECT * FROM ${jobTableNameWithFallback} WHERE (endTime = 0 OR endTime >= ${Math.floor(
                Date.now() / 1000
              )}) ORDER BY id DESC LIMIT 100`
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

  const [contractResult, locationResult, recentCitizenResult, recentTeamResult, eventResult] =
    await Promise.allSettled([
      contractOperations(),
      getLocationData(),
      getRecentCitizenTransfers(50),
      getRecentTeamTransfers(20),
      getNextEvent(),
    ])
  if (eventResult.status === 'rejected') {
    console.error('Next event fetch failed:', eventResult.reason)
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
    newestCitizens = citizens
      .filter((c: any) => !BLOCKED_CITIZENS.has(c.id) && c.view !== '' && c.view !== 'private')
      .map((c: any) => ({
        id: c.id,
        name: c.name,
        image: c.image,
        mintTimestamp: mintTsMap[String(c.id)] ?? null,
      }))
    newestListings = listings.map((l: any) => ({
      id: l.id,
      title: l.title,
      image: l.image,
      teamId: l.teamId,
      timestamp: l.timestamp ?? null,
    }))
    jobsCount = jobs.length
    newestJobs = jobs.slice(0, 5).map((j: any) => ({
      id: j.id,
      title: j.title,
      timestamp: j.timestamp ?? null,
    }))
    teamsCount = teams.length
    newestTeams = teams
      .filter((t: any) => teamMintTsMap[String(t.id)])
      .slice(0, 5)
      .map((t: any) => ({
        id: t.id,
        name: t.name,
        image: t.image,
        mintTimestamp: teamMintTsMap[String(t.id)],
      }))

    const allProjects = projects as Project[]
    await enrichProjectNames(allProjects)
    const active = (
      await excludeNonProjectProposals(
        allProjects.filter((project) => Number(project.active) === PROJECT_ACTIVE)
      )
    ).filter((project) => !isBlockedProject(project))
    activeProjectsCount = active.length

    // Proposals open for the Member Vote first, then ones still in the Senate
    // vote, then recently passed projects. Senate failures stay at active =
    // PENDING in the table, including ballots that closed under quorum
    // (`tallyVotes` does not flag those). The live phase tells
    // getCurrentCycleProposals to drop them once the Senate window ends.
    try {
      const byMdpDesc = (a: Project, b: Project) => (b.MDP ?? b.id ?? 0) - (a.MDP ?? a.id ?? 0)
      const livePhase = resolveLivePhase(await getLivePhaseOverride())
      const live = (
        await getCurrentCycleProposals(allProjects, DEFAULT_CHAIN_V5, {
          isSenateVote: livePhase === 'senate',
        })
      ).sort(byMdpDesc)
      const row = (p: Project, stage: DashboardProposal['stage']): DashboardProposal => ({
        id: Number(p.MDP ?? p.id),
        name: getProjectDisplayName(p),
        stage,
      })
      proposals = [
        ...live.filter((p) => p.tempCheckApproved).map((p) => row(p, 'member-vote')),
        ...live.filter((p) => !p.tempCheckApproved).map((p) => row(p, 'review')),
        ...active.sort(byMdpDesc).map((p) => row(p, 'funded')),
      ].slice(0, 3)
    } catch (error) {
      console.error('Dashboard proposals failed:', error)
    }
  }

  const locations = locationResult.status === 'fulfilled' ? locationResult.value : []

  const props: DashboardProps = {
    newestCitizens,
    newestListings,
    newestJobs,
    newestTeams,
    proposals,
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
