import { DEFAULT_CHAIN_V5 } from 'const/config'
import Link from 'next/link'
import { useContext, useState } from 'react'
import toast from 'react-hot-toast'
import { prepareContractCall, sendAndConfirmTransaction } from 'thirdweb'
import CitizenContext from '@/lib/citizen/citizen-context'
import { applyHref } from '@/lib/jobs/applyLink'
import {
  formatDate,
  formatDeadlineCountdown,
  formatPostedAt,
  getApplicationDeadline,
  getJobHref,
  isJobOpen,
  parseJobMetadata,
} from '@/lib/jobs/jobMetadata'
import { isProjectOwnerId, parseOwnerId } from '@/lib/project/projectOwnerId'
import { writeProjectTable } from '@/lib/project/projectTableWrite'
import useOwnerNFT from '@/lib/project/useOwnerNFT'
import { safeErrorText } from '@/lib/safe/transactionSummary'
import useCurrUnixTime from '@/lib/utils/hooks/useCurrUnixTime'
import { useActiveAccount } from '@/lib/wallet/hooks'
import DeleteConfirm from '../subscription/DeleteConfirm'
import TeamJobModal from '../subscription/TeamJobModal'
import records from '../profile/Records.module.css'
import styles from '../subscription/TeamPosts.module.css'

export type Job = {
  id: number
  teamId: number
  title: string
  description: string
  endTime: number
  timestamp: number
  tag: string
  /** JSON string or already-parsed object — Tableland returns TEXT JSON as either. */
  metadata: string | Record<string, unknown>
  contactInfo: string
  /** Set by the jobs board so search can match the team or project. */
  teamName?: string
}

type JobProps = {
  id?: string
  job: Job
  jobTableContract?: any
  refreshJobs?: any
  editable?: boolean
  teamContract?: any
  showTeam?: boolean
  previewMode?: boolean
}

/** One role in a team's or project's list, with what its managers can do to it. */
export default function Job({
  id,
  job,
  jobTableContract,
  refreshJobs,
  editable,
  teamContract,
  showTeam,
  previewMode = false,
}: JobProps) {
  const account = useActiveAccount()
  const { citizen } = useContext(CitizenContext)
  const canApply = Boolean(citizen || editable)

  const [enabledEditJobModal, setEnabledEditJobModal] = useState(false)
  const [isConfirming, setIsConfirming] = useState(false)
  const [isDeleted, setIsDeleted] = useState(false)
  const { name: ownerName, href: ownerProfileHref } = useOwnerNFT(showTeam ? job.teamId : null, {
    teamContract,
  })

  const currTime = useCurrUnixTime(60_000)

  const metadata = parseJobMetadata(job?.metadata)
  const deadline = getApplicationDeadline(metadata, job?.endTime)
  const countdown = formatDeadlineCountdown(deadline, currTime)
  const isOpen = isJobOpen(job, currTime)
  const details = [job.tag, metadata.commitment, metadata.location, metadata.compensation]
    .map((detail) => detail?.trim())
    .filter(Boolean)
  const applyLink = previewMode || !canApply ? '' : applyHref(job.contactInfo)

  async function deleteJob() {
    try {
      if (!account) throw new Error('No account found')
      let receipt: any
      if (isProjectOwnerId(job.teamId)) {
        receipt = await writeProjectTable({
          table: 'jobs',
          action: 'delete',
          projectId: parseOwnerId(job.teamId).id,
          rowId: job.id,
        })
      } else {
        const transaction = prepareContractCall({
          contract: jobTableContract,
          method: 'deleteFromTable' as string,
          params: [job.id, job.teamId],
        })
        receipt = await sendAndConfirmTransaction({
          transaction,
          account,
        })
      }
      if (receipt) {
        toast.success('Job deleted. It can take a minute to leave the jobs board.')
        setIsDeleted(true)
        // The table takes 20 to 30 seconds to catch up.
        setTimeout(() => refreshJobs(), 25000)
      }
    } catch (err) {
      console.log(err)
      toast.error(safeErrorText(err) ?? "The job wasn't deleted. Try again.")
    }
  }

  if (isDeleted || (!isOpen && !editable)) return null

  return (
    <li id={id}>
      <div className={records.record}>
        <h3 className={records.recordTitle}>
          <Link href={getJobHref(job)} className={styles.jobLink}>
            {job.title}
          </Link>
        </h3>
        <p className={records.meta}>
          {[formatPostedAt(job.timestamp, currTime), isOpen && countdown]
            .filter(Boolean)
            .join(' · ')}
        </p>
        {showTeam && ownerName && ownerProfileHref && (
          <p className={`${records.meta} ${records.wide}`}>
            <Link href={ownerProfileHref} className={styles.jobLink}>
              {ownerName}
            </Link>
          </p>
        )}
        {details.length > 0 && (
          <p className={`${records.meta} ${records.wide}`}>{details.join(' · ')}</p>
        )}
        <p className={`${records.text} ${records.clamped} ${records.wide}`}>{job.description}</p>
        {!isOpen && (
          <p className={records.wide}>
            {job.endTime
              ? `This listing ended on ${formatDate(job.endTime)}.`
              : 'This listing ended.'}{' '}
            It&rsquo;s off the jobs board. Edit it to post it again.
          </p>
        )}

        {(applyLink || editable) && (
          <div className={`${records.wide} ${styles.actions}`}>
            {applyLink && (
              <a
                href={applyLink}
                target="_blank"
                rel="noopener noreferrer"
                className={records.textButton}
              >
                Apply
                <span className="sr-only"> for {job.title}</span>
              </a>
            )}
            {editable && (
              <>
                <button
                  id="edit-job-button"
                  type="button"
                  className={records.textButton}
                  onClick={() => setEnabledEditJobModal(true)}
                >
                  Edit
                  <span className="sr-only"> {job.title}</span>
                </button>
                <button
                  id="delete-job-button"
                  type="button"
                  className={records.textButton}
                  aria-expanded={isConfirming}
                  onClick={() => setIsConfirming(!isConfirming)}
                >
                  Delete
                  <span className="sr-only"> {job.title}</span>
                </button>
              </>
            )}
          </div>
        )}
        {isConfirming && (
          <div className={records.wide}>
            <DeleteConfirm
              id="confirm-delete-job-button"
              text="Delete this job? It goes from the jobs board, and its link stops working. You can't undo this."
              label="Delete job"
              chain={DEFAULT_CHAIN_V5}
              onDelete={deleteJob}
              onKeep={() => setIsConfirming(false)}
            />
          </div>
        )}
      </div>

      {enabledEditJobModal && (
        <TeamJobModal
          teamId={job.teamId as any}
          setEnabled={setEnabledEditJobModal}
          jobTableContract={jobTableContract}
          job={job}
          edit
          refreshJobs={refreshJobs}
        />
      )}
    </li>
  )
}
