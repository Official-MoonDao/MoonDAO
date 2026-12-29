import { DEFAULT_CHAIN_V5 } from 'const/config'
import { useRouter } from 'next/router'
import { useContext, useMemo, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import {
  BoardRole,
  filterRoles,
  NO_FILTERS,
  roleOptions,
  RoleFilters,
  RoleSort,
  toBoardRoles,
} from '@/lib/jobs/jobsBoard'
import { fetchActiveJobs } from '@/lib/jobs/jobsTable'
import { attachTeamNames } from '@/lib/marketplace/marketplaceTable'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import { PRODUCTION_BUILD_PHASE } from '@/lib/updates/newsletter'
import directory from '@/components/directory/Directory.module.css'
import DirectoryEmpty from '@/components/directory/DirectoryEmpty'
import DirectorySearch from '@/components/directory/DirectorySearch'
import DirectorySelect from '@/components/directory/DirectorySelect'
import DirectoryShell from '@/components/directory/DirectoryShell'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import RoleList from '@/components/jobs/RoleList'
import Head from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import styles from '@/components/marketplace/Marketplace.module.css'

// A shorter board is quicker to read than to filter.
const ENOUGH_TO_FILTER = 9

type JobsProps = {
  roles: BoardRole[]
  /** The roles couldn't be read, as opposed to there being none. */
  failed?: boolean
}

export default function Jobs({ roles, failed = false }: JobsProps) {
  const router = useRouter()
  const { citizen } = useContext(CitizenContext)
  const [filters, setFilters] = useState<RoleFilters>(NO_FILTERS)
  const change = (next: Partial<RoleFilters>) => setFilters((now) => ({ ...now, ...next }))

  const filterable = roles.length >= ENOUGH_TO_FILTER
  const commitments = useMemo(() => roleOptions(roles, 'commitmentType', 'Any hours'), [roles])
  const locations = useMemo(() => roleOptions(roles, 'locationType', 'Anywhere'), [roles])
  const shown = useMemo(() => filterRoles(roles, filters), [roles, filters])

  useChainDefault()

  function renderRoles() {
    if (failed) {
      return (
        <DirectoryEmpty
          message="The jobs didn't load."
          action={{ label: 'Try again', onClick: () => router.reload() }}
        />
      )
    }
    if (roles.length === 0) return <DirectoryEmpty message="No teams are hiring right now." />
    if (shown.length === 0) {
      return (
        <DirectoryEmpty
          message="No open roles match."
          action={{ label: 'Show all roles', onClick: () => setFilters(NO_FILTERS) }}
        />
      )
    }
    return <RoleList roles={shown} />
  }

  return (
    <>
      <Head
        title="Jobs"
        description="Open roles with the space teams and projects in MoonDAO's network."
        image="https://ipfs.io/ipfs/QmSuJQjNWDQn5Wht6d6PqUoten6DVm3cLocoHxi85G9N8T"
      />

      <DirectoryShell
        title="Jobs"
        intro="Open roles with the teams and projects in our network."
        artwork="/assets/home-print/foil-lines.webp"
      >
        {roles.length > 1 && (
          <div className={directory.controls}>
            {filterable && commitments.length > 0 && (
              <DirectorySelect
                label="Hours"
                value={filters.commitment}
                onChange={(commitment) => change({ commitment })}
                options={commitments}
              />
            )}
            {filterable && locations.length > 0 && (
              <DirectorySelect
                label="Location"
                value={filters.location}
                onChange={(location) => change({ location })}
                options={locations}
              />
            )}
            {filterable && (
              <DirectorySelect
                label="Sort"
                value={filters.sort}
                onChange={(sort) => change({ sort: sort as RoleSort })}
                options={[
                  { value: 'newest', label: 'Newest' },
                  { value: 'closing', label: 'Closing soon' },
                ]}
              />
            )}
            <DirectorySearch
              value={filters.search}
              onChange={(search) => change({ search })}
              placeholder="Search roles, skills, teams"
            />
          </div>
        )}

        <div id="jobs-content">{renderRoles()}</div>

        {!citizen && roles.length > 0 && (
          <div className={styles.join} data-cta-location="jobs">
            <h2 className={home.title}>Citizens can apply.</h2>
            <p>Anyone can read a role. How to apply is shown to Citizens.</p>
            <CitizenButton href="/join">Become a Citizen</CitizenButton>
          </div>
        )}
      </DirectoryShell>

      <NoticeFooter isFullwidth />
    </>
  )
}

export async function getStaticProps() {
  try {
    const jobs = await attachTeamNames(DEFAULT_CHAIN_V5, await fetchActiveJobs(DEFAULT_CHAIN_V5))

    return {
      props: { roles: toBoardRoles(jobs) },
      revalidate: 60,
    }
  } catch (error) {
    // On a rebuild, the board that is up stays up.
    if (process.env.NEXT_PHASE !== PRODUCTION_BUILD_PHASE) throw error
    console.error(error)
    return {
      props: { roles: [], failed: true },
      revalidate: 10,
    }
  }
}
