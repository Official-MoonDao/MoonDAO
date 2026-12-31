import ProjectABI from 'const/abis/Project.json'
import { JOBS_TABLE_NAMES, PROJECT_ADDRESSES } from 'const/config'
import { useContext, useEffect, useMemo, useState } from 'react'
import { readContract } from 'thirdweb'
import { openJobsWhere } from '@/lib/jobs/jobMetadata'
import { openRoles } from '@/lib/jobs/roleSummary'
import { isOwnerActive } from '@/lib/project/isOwnerActive'
import { isProjectOwnerId } from '@/lib/project/projectOwnerId'
import { useTablelandQuery } from '@/lib/swr/useTablelandQuery'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import useContract from '@/lib/thirdweb/hooks/useContract'
import CitizenButton from '../home/citizen/CitizenButton'
import type { Job as JobType } from '../jobs/Job'
import RoleList from '../jobs/RoleList'
import ProfileSection from '../profile/ProfileSection'
import styles from '../profile/Records.module.css'

type LatestJobsProps = {
  teamContract: any
  jobTableContract: any
}

export default function LatestJobs({ teamContract, jobTableContract }: LatestJobsProps) {
  const { selectedChain } = useContext(ChainContextV5)
  const chainSlug = getChainSlug(selectedChain)
  const projectContract = useContract({
    chain: selectedChain,
    address: PROJECT_ADDRESSES[chainSlug],
    abi: ProjectABI as any,
  })
  const [latestJobs, setLatestJobs] = useState<JobType[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [tableName, setTableName] = useState<string | null>(null)

  // Memoize 'now' to prevent unnecessary re-renders and effect re-runs
  const now = useMemo(() => Math.floor(Date.now() / 1000), [])

  // Get table name from contract, fall back to config constant
  useEffect(() => {
    async function getTableName() {
      const fallback = JOBS_TABLE_NAMES[chainSlug] || null
      if (!jobTableContract) {
        setTableName(fallback)
        return
      }
      try {
        const name: any = await readContract({
          contract: jobTableContract,
          method: 'getTableName' as string,
          params: [],
        })
        setTableName(name || fallback)
      } catch (error) {
        console.error('Error fetching table name:', error)
        setTableName(fallback)
      }
    }
    getTableName()
  }, [jobTableContract, chainSlug])

  // Build statement with memoized timestamp
  const statement = tableName
    ? `SELECT * FROM ${tableName} WHERE ${openJobsWhere(now)} ORDER BY id DESC LIMIT 25`
    : null

  // If tableName resolved to null (no contract + no fallback), stop skeleton
  useEffect(() => {
    if (tableName === null && jobTableContract === null) {
      setIsLoading(false)
    }
  }, [tableName, jobTableContract])

  const { data: jobs } = useTablelandQuery(statement, {
    revalidateOnFocus: false,
  })

  // Process and filter jobs
  useEffect(() => {
    async function processJobs() {
      if (!jobs) return // still loading — don't clear
      if (!teamContract || jobs.length === 0) {
        setLatestJobs([])
        setIsLoading(false)
        return
      }

      // The project contract arrives a render after `teamContract`. Filtering
      // before then would commit an empty project-job list and clear the skeleton.
      if (
        PROJECT_ADDRESSES[chainSlug] &&
        !projectContract &&
        jobs.some((job: JobType) => isProjectOwnerId(job.teamId))
      ) {
        return
      }

      const resolvedJobs = await Promise.all(
        jobs.map(async (job: JobType) =>
          (await isOwnerActive({
            teamId: job.teamId,
            kind: 'job',
            teamContract,
            projectContract,
            now,
          }))
            ? job
            : null
        )
      )

      const validJobs = resolvedJobs.filter((job): job is JobType => job !== null)

      setLatestJobs(validJobs)
      setIsLoading(false)
    }

    processJobs()
  }, [jobs, teamContract, projectContract, now, chainSlug])

  const roles = openRoles(latestJobs, now).slice(0, 5)

  return (
    <ProfileSection
      title="Latest Jobs"
      action={
        <CitizenButton href="/jobs" variant="link">
          See all jobs
        </CitizenButton>
      }
    >
      <div id="latest-jobs-container" aria-busy={isLoading}>
        {isLoading ? (
          <div className={styles.waiting} />
        ) : roles.length > 0 ? (
          <RoleList roles={roles} />
        ) : (
          <p className={styles.meta}>No open positions at the moment.</p>
        )}
      </div>
    </ProfileSection>
  )
}
