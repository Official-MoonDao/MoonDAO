import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'
import { readContract } from 'thirdweb'
import { isJobOpen } from '@/lib/jobs/jobMetadata'
import { isProjectOwnerId } from '@/lib/project/projectOwnerId'
import { useTablelandQuery } from '@/lib/swr/useTablelandQuery'
import Job, { Job as JobType } from '../jobs/Job'
import JobCitizenUpsell from '../jobs/JobCitizenUpsell'
import TeamJobModal from './TeamJobModal'
import home from '../home/citizen/CitizenHome.module.css'
import form from '../layout/Form.module.css'
import records from '../profile/Records.module.css'
import styles from './TeamPosts.module.css'

type TeamJobsProps = {
  teamId: string
  jobTableContract: any
  isManager: boolean
  isCitizen: any
  hasFullAccess?: boolean
  jobs?: JobType[] // Optional: can be provided externally to avoid fetching
  /** Re-reads `jobs` when they are provided externally. */
  onRefresh?: () => void
  /** Say so when there are no jobs, instead of leaving the section out. */
  showWhenEmpty?: boolean
  /** For a place that already has its own space around it. */
  flush?: boolean
}

export default function TeamJobs({
  teamId,
  jobTableContract,
  isManager,
  isCitizen,
  hasFullAccess = false,
  jobs: externalJobs,
  onRefresh,
  showWhenEmpty = false,
  flush = false,
}: TeamJobsProps) {
  const router = useRouter()
  const [internalJobs, setInternalJobs] = useState<JobType[]>()
  const [teamJobModalEnabled, setTeamJobModalEnabled] = useState(false)
  const [tableName, setTableName] = useState<string | null>(null)
  const [tableFailed, setTableFailed] = useState(false)

  const shouldFetch = !externalJobs

  // Get table name from contract
  useEffect(() => {
    async function getTableName() {
      if (!jobTableContract || !shouldFetch) return
      try {
        const name: any = await readContract({
          contract: jobTableContract,
          method: 'getTableName' as string,
          params: [],
        })
        setTableName(name)
      } catch (error) {
        console.error('Error fetching table name:', error)
        setTableFailed(true)
      }
    }
    getTableName()
  }, [jobTableContract, shouldFetch])

  const statement =
    shouldFetch && tableName ? `SELECT * FROM ${tableName} WHERE teamId = ${teamId}` : null
  const { data, error, mutate } = useTablelandQuery(statement, {
    revalidateOnFocus: false,
  })

  useEffect(() => {
    if (data) {
      setInternalJobs(data)
    }
  }, [data])

  // Managers still need to see expired posts so they can renew or remove them.
  const jobs = (externalJobs || internalJobs)?.filter((job) => isManager || isJobOpen(job))

  const getEntityJobs = () => {
    if (externalJobs) onRefresh?.()
    else mutate()
  }

  useEffect(() => {
    if (router.query.job) {
      function scrollToJobs() {
        // First scroll the section into view
        const jobBoard = document.getElementById('jobs section')
        if (jobBoard) {
          jobBoard.scrollIntoView({ behavior: 'smooth' })
        }
      }

      function scrollToJob() {
        const jobElement = document.getElementById(`team-job-${router.query.job}`)
        if (jobElement) {
          jobElement.scrollIntoView({
            behavior: 'smooth',
            block: 'nearest',
            inline: 'center',
          })
        }
      }

      // Wait for elements to be rendered
      const scrollToJobsTimeout = setTimeout(scrollToJobs, 3000)
      const scrollToJobTimeout = setTimeout(scrollToJob, 4000)

      return () => {
        clearTimeout(scrollToJobsTimeout)
        clearTimeout(scrollToJobTimeout)
      }
    }
  }, [router])

  const failed = !jobs && (tableFailed || !!error)
  const count = jobs?.length ?? 0
  if (count === 0 && !showWhenEmpty) return null

  const owner = isProjectOwnerId(teamId) ? 'project' : 'team'

  return (
    <section id="jobs section" className={flush ? undefined : styles.padded}>
      <div id="job-title-container" className={styles.head}>
        <h2 className={home.title}>{isManager ? 'Jobs' : 'Open roles'}</h2>
        {isManager && (
          <button type="button" className={form.small} onClick={() => setTeamJobModalEnabled(true)}>
            Add a job
          </button>
        )}
      </div>

      {count > 0 && !isManager && !isCitizen && <JobCitizenUpsell />}
      {count > 0 ? (
        <ul className={records.records}>
          {jobs?.map((job) => (
            <Job
              id={`team-job-${job.id}`}
              key={`team-job-${job.id}`}
              job={job}
              jobTableContract={jobTableContract}
              editable={isManager}
              refreshJobs={getEntityJobs}
              previewMode={false}
            />
          ))}
        </ul>
      ) : (
        <p className={styles.status} role="status">
          {failed
            ? "The jobs didn't load. Refresh the page to try again."
            : !jobs
            ? 'Loading the jobs…'
            : isManager
            ? `This ${owner} has no jobs yet. Add one to find people for the work.`
            : `This ${owner} has no open roles.`}
        </p>
      )}

      {teamJobModalEnabled && (
        <TeamJobModal
          setEnabled={setTeamJobModalEnabled}
          teamId={teamId}
          jobTableContract={jobTableContract}
          refreshJobs={getEntityJobs}
        />
      )}
    </section>
  )
}
