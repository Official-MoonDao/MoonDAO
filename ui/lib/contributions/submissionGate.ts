// Evaluate-to-submit: a contributor may have to evaluate other people's work
// before submitting more of their own. Off until a go-live date is set; the
// /contributions page already reads it, so turning it on is a config change.
//
// Nothing is backdated. Only submissions and evaluations made from `startsAt`
// on are counted, so on go-live day everyone has a free submission, whatever
// they submitted before.
//
// This is a UI rule. Submissions are written onchain from the contributor's
// wallet, so making it binding also needs a check where the write is sponsored
// or where scores are computed.

export type SubmissionGateConfig = {
  /** ISO date the rule takes effect, e.g. '2027-01-01T00:00:00Z'. Null is off. */
  startsAt: string | null
  /** Submissions anyone may make after go-live before evaluating. */
  freeSubmissions: number
  /** Evaluations owed for each submission after the free ones. */
  evaluationsPerSubmission: number
}

export const SUBMISSION_GATE: SubmissionGateConfig = {
  startsAt: null,
  freeSubmissions: 1,
  evaluationsPerSubmission: 10,
}

/** When counting starts, in ms; null while the rule is off or not yet live. */
export function gateStartMs(
  config: SubmissionGateConfig = SUBMISSION_GATE,
  nowMs = Date.now()
): number | null {
  if (!config.startsAt) return null
  const start = new Date(config.startsAt).getTime()
  return Number.isNaN(start) || nowMs < start ? null : start
}

/** How many of these were made since go-live. `at` values are ms. */
export function countSince(at: number[], startMs: number): number {
  return at.filter((t) => t >= startMs).length
}

export type SubmissionGate = {
  allowed: boolean
  /** Evaluations needed in total before the next submission. */
  required: number
  /** Evaluations still to do; 0 when allowed. */
  remaining: number
}

/**
 * Whether someone may submit again. Both counts are since go-live. Unknown
 * counts (still loading) never lock the form.
 */
export function submissionGate(
  counts: { submissions: number | null; evaluations: number | null },
  config: SubmissionGateConfig = SUBMISSION_GATE,
  nowMs = Date.now()
): SubmissionGate {
  const open = { allowed: true, required: 0, remaining: 0 }
  if (gateStartMs(config, nowMs) == null || counts.submissions == null) return open
  const owedFor = counts.submissions - config.freeSubmissions + 1
  const required = Math.max(0, owedFor) * config.evaluationsPerSubmission
  if (required === 0 || counts.evaluations == null) return { ...open, required }
  const remaining = Math.max(0, required - counts.evaluations)
  return { allowed: remaining === 0, required, remaining }
}
