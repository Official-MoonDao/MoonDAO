import {
  deadlinePassed,
  getApplicationDeadline,
  isJobOpen,
  parseJobMetadata,
} from '@/lib/jobs/jobMetadata'
import type { Job } from '@/components/jobs/Job'

export type OpenRole = { id: number; title: string; pay: string | null }

const ROLES_SHOWN = 3

/** The newest openings that say what they pay, so an invitation to volunteer never leads. */
export function paidRoles(jobs: Job[], now = Math.floor(Date.now() / 1000)): OpenRole[] {
  return jobs
    .map((job) => {
      const metadata = parseJobMetadata(job.metadata)
      const deadline = getApplicationDeadline(metadata, job.endTime)
      return {
        id: Number(job.id),
        title: job.title,
        pay: metadata.compensation?.trim() || null,
        open: isJobOpen(job, now) && (!deadline || !deadlinePassed(deadline, now)),
      }
    })
    .filter(({ pay, open }) => pay && open)
    .slice(0, ROLES_SHOWN)
    .map(({ id, title, pay }) => ({ id, title, pay }))
}
