import type { Job } from '@/components/jobs/Job'
import { deadlinePassed, getApplicationDeadline, isJobOpen, parseJobMetadata } from './jobMetadata'

/** What a list of roles shows. Leaves out how to apply, which is for Citizens. */
export type RoleSummary = {
  id: number
  title: string
  /** e.g. ["Full-time", "Remote", "$80,000 a year"]. */
  details: string[]
  deadline: number | null
}

export function toRoleSummary(job: Job): RoleSummary {
  const metadata = parseJobMetadata(job.metadata)
  return {
    id: Number(job.id),
    title: job.title.trim(),
    details: [metadata.commitment, metadata.location, metadata.compensation]
      .map((detail) => detail?.trim())
      .filter((detail): detail is string => Boolean(detail)),
    deadline: getApplicationDeadline(metadata, job.endTime) || null,
  }
}

/** Leaves out roles whose own application deadline has passed. */
export function openRoles(jobs: Job[], now = Math.floor(Date.now() / 1000)): RoleSummary[] {
  return jobs
    .filter((job) => isJobOpen(job, now))
    .map(toRoleSummary)
    .filter(({ deadline }) => !deadline || !deadlinePassed(deadline, now))
}
