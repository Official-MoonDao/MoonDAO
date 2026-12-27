import { PROJECT_CYCLE } from 'const/config'
import { getSubmissionWindowClose } from '@/lib/utils/dates'

/** "January 14" while pitches are open, null once the window has closed. */
export function openPitchDeadline(now: Date = new Date()): string | null {
  if (PROJECT_CYCLE.phase !== 'intake' || now >= getSubmissionWindowClose()) return null
  return new Date(PROJECT_CYCLE.submissionDeadline).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
  })
}
