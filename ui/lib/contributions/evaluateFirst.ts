// The evaluate step before a submission: someone about to submit is asked to
// judge a few of their peers' contributions first. It is an ask, not a lock.
// It can be skipped, and anything unknown skips it. The enforced version is
// SUBMISSION_GATE, which stays off until it has a go-live date.
import { MATCHUP_WINDOW_DAYS } from './matchups'
import { SUBMISSION_GATE } from './submissionGate'

export const EVALUATIONS_BEFORE_SUBMIT = SUBMISSION_GATE.evaluationsPerSubmission

export const EVALUATE_PATH = '/contributions/evaluate'
/** The evaluate page with the "then submit" progress bar. */
export const EVALUATE_THEN_SUBMIT_PATH = `${EVALUATE_PATH}?next=submit`
/** Opens the submission form on arrival, without asking again. */
export const SUBMIT_PATH = '/contributions?submit=1'

/**
 * When a voter's count starts, in ms: their latest submission, so each new one
 * comes with a fresh ask. With none in the window it is the whole window.
 * `createdAt` is in seconds.
 */
export function evaluationsSinceMs(
  entries: { wallet: string | null; createdAt: number }[],
  voter: string,
  nowMs: number
): number {
  const windowStart = nowMs - MATCHUP_WINDOW_DAYS * 24 * 60 * 60 * 1000
  return entries
    .filter((e) => e.wallet?.toLowerCase() === voter.toLowerCase())
    .reduce((latest, e) => Math.max(latest, e.createdAt * 1000), windowStart)
}

/** Whether to send someone to evaluate before the form. Null means not known. */
export function shouldEvaluateFirst(
  progress: { sinceSubmission: number; canEvaluate: boolean } | null
): boolean {
  return !!progress && progress.canEvaluate && progress.sinceSubmission < EVALUATIONS_BEFORE_SUBMIT
}
