import {
  DEFAULT_CHAIN_V5,
  TEAM_TABLE_NAMES,
  CITIZEN_TABLE_NAMES,
  TEAM_TABLE_ADDRESSES,
  CITIZEN_TABLE_ADDRESSES,
} from 'const/config'
import { BLOCKED_CITIZENS, BLOCKED_TEAMS } from 'const/whitelist'
import { GetStaticProps } from 'next'
import { useRouter } from 'next/router'
import React, { useState, useEffect, useCallback, useContext } from 'react'
import { useDebounce } from 'react-use'
import CitizenContext from '@/lib/citizen/citizen-context'
import { LISTED_CITIZENS_SQL } from '@/lib/citizen/visibility'
import { NetworkTab } from '@/lib/network/types'
import { useMapData } from '@/lib/network/useMapData'
import { useTeams, useCitizens } from '@/lib/network/useNetworkData'
import { appendToWhereClause, buildExcludeIdsCondition } from '@/lib/network/utils'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import { useShallowQueryRoute } from '@/lib/utils/hooks'
import CitizenButton from '../components/home/citizen/CitizenButton'
import home from '../components/home/citizen/CitizenHome.module.css'
import Head from '../components/layout/Head'
import directory from '@/components/directory/Directory.module.css'
import DirectoryEmpty from '@/components/directory/DirectoryEmpty'
import DirectoryPages from '@/components/directory/DirectoryPages'
import DirectorySearch from '@/components/directory/DirectorySearch'
import DirectoryShell from '@/components/directory/DirectoryShell'
import Segmented from '@/components/directory/Segmented'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import { CardSkeleton, CitizenCard, TeamCard } from '@/components/network/DirectoryCard'
import styles from '@/components/network/Network.module.css'
import NetworkMap from '@/components/network/NetworkMap'

// Fills the last row of the 2, 4 and 5 column citizen grids.
const PAGE_SIZE = 20

type MapView = 'earth' | 'moon'

export default function Network({
  initialTeams,
  initialCitizens,
  citizensLocationData,
  teamCount = 0,
  citizenCount = 0,
}: {
  initialTeams?: any[]
  initialCitizens?: any[]
  citizensLocationData?: any[]
  teamCount?: number
  citizenCount?: number
}) {
  const router = useRouter()
  const { citizen } = useContext(CitizenContext)
  const shallowQueryRoute = useShallowQueryRoute()

  const [input, setInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')

  useDebounce(
    () => {
      setDebouncedSearch(input)
      if (pageIdx !== 1) {
        handlePageChange(1)
      }
    },
    500,
    [input]
  )

  const [tab, setTab] = useState<NetworkTab>('citizens')
  const [mapView, setMapView] = useState<MapView>('earth')
  const [pageIdx, setPageIdx] = useState(1)

  useEffect(() => {
    const { tab: urlTab, page: urlPage } = router.query
    if (urlTab && (urlTab === 'teams' || urlTab === 'citizens' || urlTab === 'map')) {
      setTab(urlTab as NetworkTab)
    }
    if (urlPage && !isNaN(Number(urlPage))) {
      setPageIdx(Number(urlPage))
    }
  }, [router.query])

  const handleTabChange = useCallback(
    (newTab: string) => {
      setTab(newTab as NetworkTab)
      setPageIdx(1)
      shallowQueryRoute({ tab: newTab, page: '1' })
    },
    [shallowQueryRoute]
  )

  const handlePageChange = useCallback(
    (newPage: number) => {
      setPageIdx(newPage)
      shallowQueryRoute({ tab, page: newPage.toString() })
    },
    [shallowQueryRoute, tab]
  )

  const isTeamsTab = tab === 'teams'
  const isCitizensTab = tab === 'citizens'
  const isMapTab = tab === 'map'

  const teamsResult = useTeams({
    page: isTeamsTab ? pageIdx : 1,
    pageSize: PAGE_SIZE,
    search: isTeamsTab ? debouncedSearch : '',
    enabled: isTeamsTab || isMapTab,
    initialData: initialTeams,
  })

  const citizensResult = useCitizens({
    page: isCitizensTab ? pageIdx : 1,
    pageSize: PAGE_SIZE,
    search: isCitizensTab ? debouncedSearch : '',
    enabled: isCitizensTab || isMapTab,
    initialData: initialCitizens,
  })

  // For map tab, use pre-fetched static data from getStaticProps
  const mapData = useMapData(isMapTab, { initialData: citizensLocationData })

  const currentData = isTeamsTab
    ? teamsResult
    : isCitizensTab
    ? citizensResult
    : { data: [], isLoading: false, error: null, maxPage: 1, totalCount: 0 }

  // The live count arrives after the first render; the built page already knows it.
  const builtCount = isTeamsTab ? teamCount : citizenCount
  const maxPage =
    currentData.totalCount || debouncedSearch
      ? currentData.maxPage
      : Math.max(1, Math.ceil(builtCount / PAGE_SIZE))

  // An old link can point past the last page.
  useEffect(() => {
    if (!currentData.isLoading && currentData.totalCount > 0 && pageIdx > currentData.maxPage) {
      handlePageChange(currentData.maxPage)
    }
  }, [
    currentData.isLoading,
    currentData.totalCount,
    currentData.maxPage,
    pageIdx,
    handlePageChange,
  ])

  useChainDefault()

  function renderDirectory() {
    const nfts = currentData.data

    if (nfts.length === 0 && !currentData.isLoading) {
      return (
        <DirectoryEmpty
          message={
            currentData.error
              ? `The ${tab} list didn't load.`
              : debouncedSearch
              ? `No ${tab} match "${debouncedSearch}".`
              : `No ${tab} to show yet.`
          }
          action={
            currentData.error
              ? { label: 'Try again', onClick: () => router.reload() }
              : debouncedSearch
              ? { label: 'Clear search', onClick: () => setInput('') }
              : undefined
          }
        />
      )
    }

    const Card = isTeamsTab ? TeamCard : CitizenCard
    return (
      <>
        <div className={isTeamsTab ? styles.teams : styles.citizens}>
          {nfts.length === 0
            ? Array.from({ length: PAGE_SIZE }, (_, i) => (
                <CardSkeleton key={i} team={isTeamsTab} />
              ))
            : nfts.map((nft, i) => <Card key={`${tab}-${nft.id}`} nft={nft} priority={i < 5} />)}
        </div>
        <DirectoryPages page={pageIdx} maxPage={maxPage} onChange={handlePageChange} />
      </>
    )
  }

  return (
    <>
      <Head
        title="Explore the Network"
        description="Discover and connect with citizens and teams building the future of space exploration"
        image="https://ipfs.io/ipfs/QmbbjvWBUAXPPibj4ZbzzErVaZBSD99r3dbt5CGQMd5Bkh"
      />

      <DirectoryShell
        title="Explore the Network"
        intro="Meet the people and teams working toward a permanent home on the Moon."
        artwork="/assets/home-print/city-dusk.webp"
        focus="50% 91%"
        action={
          !citizen && (
            <div className={styles.joinTop} data-cta-location="network_header">
              <CitizenButton href="/join">Join the Network</CitizenButton>
            </div>
          )
        }
      >
        <div id="network-controls" className={directory.controls}>
          <Segmented
            label="Show"
            className={styles.tabs}
            value={tab}
            onChange={handleTabChange}
            options={[
              { value: 'citizens', label: 'Citizens', count: citizenCount },
              { value: 'teams', label: 'Teams', count: teamCount },
              { value: 'map', label: 'Map' },
            ]}
          />
          {isMapTab ? (
            <Segmented
              label="Globe"
              className={styles.views}
              value={mapView}
              onChange={setMapView}
              options={[
                { value: 'earth', label: 'Earth' },
                { value: 'moon', label: 'Moon' },
              ]}
            />
          ) : (
            <DirectorySearch
              value={input}
              onChange={setInput}
              placeholder={isTeamsTab ? 'Search teams' : 'Search citizens'}
            />
          )}
        </div>

        <div id="network-content">
          {isMapTab ? <NetworkMap view={mapView} places={mapData.data} /> : renderDirectory()}
        </div>

        {!citizen && (
          <div className={styles.joinEnd} data-cta-location="network_end">
            <h2 className={home.title}>There&apos;s room for you here.</h2>
            <CitizenButton href="/join">Join the Network</CitizenButton>
          </div>
        )}
      </DirectoryShell>

      <NoticeFooter
        defaultTitle="Need Help?"
        defaultDescription="Submit a ticket in the support channel on MoonDAO's Discord!"
        defaultButtonText="Submit a Ticket"
        defaultButtonLink="https://moondao.com/discord"
        isFullwidth
      />
    </>
  )
}

export const getStaticProps: GetStaticProps = async () => {
  try {
    // Dynamic imports for large/server-only dependencies to reduce client bundle size
    const { getContract, readContract } = await import('thirdweb')
    const { serverClient } = await import('@/lib/thirdweb/serverClient')
    const TeamTableABI = (await import('const/abis/TeamTable.json')).default
    const CitizenTableABI = (await import('const/abis/CitizenTable.json')).default
    const queryTable = (await import('@/lib/tableland/queryTable')).default
    const { mergePrivateProfiles } = await import('@/lib/citizen/privateProfile/read')
    const { getCitizensLocationData } = await import('@/lib/map')

    const chain = DEFAULT_CHAIN_V5
    const chainSlug = getChainSlug(chain)

    let teamTableName = TEAM_TABLE_NAMES[chainSlug]
    let citizenTableName = CITIZEN_TABLE_NAMES[chainSlug]

    if (!teamTableName && TEAM_TABLE_ADDRESSES[chainSlug]) {
      const teamTableContract = getContract({
        client: serverClient,
        address: TEAM_TABLE_ADDRESSES[chainSlug],
        chain,
        abi: TeamTableABI as any,
      })
      teamTableName = (await readContract({
        contract: teamTableContract,
        method: 'getTableName',
      })) as string
    }

    if (!citizenTableName && CITIZEN_TABLE_ADDRESSES[chainSlug]) {
      const citizenTableContract = getContract({
        client: serverClient,
        address: CITIZEN_TABLE_ADDRESSES[chainSlug],
        chain,
        abi: CitizenTableABI as any,
      })
      citizenTableName = (await readContract({
        contract: citizenTableContract,
        method: 'getTableName',
      })) as string
    }

    // Fetch 3 pages worth of data for pre-rendering
    const PRE_RENDER_PAGES = 3
    const PRE_RENDER_LIMIT = PAGE_SIZE * PRE_RENDER_PAGES

    // The same filters the live queries use, so the first page doesn't shift.
    const teamWhere = appendToWhereClause('', buildExcludeIdsCondition(BLOCKED_TEAMS))
    const citizenWhere = appendToWhereClause(
      appendToWhereClause('', buildExcludeIdsCondition(BLOCKED_CITIZENS)),
      LISTED_CITIZENS_SQL
    )
    const readCount = async (table: string | undefined, where: string) => {
      if (!table) return 0
      try {
        const rows = await queryTable(chain, `SELECT COUNT(*) as count FROM ${table} ${where}`)
        return Number(rows?.[0]?.count) || 0
      } catch {
        return 0
      }
    }

    const [teamRows, citizenRows, citizensLocationData, teamCount, citizenCount] =
      await Promise.all([
        teamTableName
          ? queryTable(
              chain,
              `SELECT * FROM ${teamTableName} ${teamWhere} ORDER BY id DESC LIMIT ${PRE_RENDER_LIMIT}`
            )
          : Promise.resolve([]),
        citizenTableName
          ? queryTable(
              chain,
              `SELECT * FROM ${citizenTableName} ${citizenWhere} ORDER BY id DESC LIMIT ${PRE_RENDER_LIMIT}`
            )
          : Promise.resolve([]),
        getCitizensLocationData(),
        readCount(teamTableName, teamWhere),
        readCount(citizenTableName, citizenWhere),
      ])

    // Pass raw rows as initialData - the hooks will convert and filter them
    // This matches the format expected by useTablelandQuery fallbackData
    return {
      props: {
        initialTeams: teamRows || [],
        initialCitizens: await mergePrivateProfiles(citizenRows || []),
        citizensLocationData: citizensLocationData || [],
        teamCount,
        citizenCount,
      },
      revalidate: 60,
    }
  } catch (error) {
    console.error('Error in getStaticProps for network page:', error)
    return {
      props: {
        initialTeams: [],
        initialCitizens: [],
        citizensLocationData: [],
      },
      revalidate: 60,
    }
  }
}
