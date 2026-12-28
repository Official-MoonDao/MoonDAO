import type { ProjectCyclePhase } from 'const/config'

export type NextStepKey = 'introduce' | 'vote' | 'pitch' | 'contribute'

/** A pitch deadline leads the page once it is this close. */
export const PITCH_LEADS_DAYS = 14

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * The one thing the dashboard leads with. What runs out comes first, then
 * the profile other members look for, then the work that is always open.
 */
export function nextStep({
  phase,
  openVotes,
  canVote,
  introducing,
  pitchClosesAt,
  now,
}: {
  phase: ProjectCyclePhase
  openVotes: number
  canVote: boolean
  introducing: boolean
  pitchClosesAt: number
  now: number
}): NextStepKey {
  if (phase === 'member' && openVotes > 0 && canVote) return 'vote'
  if (introducing) return 'introduce'
  const left = pitchClosesAt - now
  if (phase === 'intake' && left > 0 && left <= PITCH_LEADS_DAYS * DAY_MS) return 'pitch'
  return 'contribute'
}

/** "December 31" for a quarter code such as 20264, or null once that quarter is over. */
export function quarterCloses(cycleId: number | null, now: number): string | null {
  if (cycleId == null) return null
  const end = Date.UTC(Math.floor(cycleId / 10), (cycleId % 10) * 3, 1)
  if (now >= end) return null
  return new Date(end - DAY_MS).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  })
}
