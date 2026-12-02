/**
 * Base Score: one number for a My Moonbase, out of 1,000.
 *
 *   Operations   400   how well the base runs (Operational %)
 *   Predictions  200   how many of the races have a pick, with diminishing returns
 *   Conviction   400   per pick: how long it has been held, and how few others share it
 *
 * Counting items would reward a plot full of boulders, so nothing here does.
 * A bigger base scores more only when what was added works.
 *
 * Conviction is what stops a free pick being moved to whoever is ahead this
 * week: a pick starts at 40% of its worth and takes 30 days to reach all of
 * it, and changing the pick starts the clock again. A pick most forecasters
 * share is worth less than one few do.
 *
 * Pure. No React, no network.
 */

export const SCORE_MAX = 1000
export const OPERATIONS_POINTS = 400
export const PREDICTIONS_POINTS = 200
export const CONVICTION_POINTS = 400

/** Days for a held pick to reach its full worth. */
export const FULL_TENURE_DAYS = 30
/** Share of its worth a pick has the moment it is made. */
export const TENURE_FLOOR = 0.4
/** Share of its worth a pick keeps when every forecaster in the race shares it. */
export const RARITY_FLOOR = 0.5
/** Forecasters a race needs before its crowd says anything about a pick. */
export const MIN_CROWD = 5

export type ScoredPick = {
  goalId: string
  /** Competitors in the race. */
  fieldSize: number
  /** Forecasters with a pick in this race. */
  crowd: number
  /** How many of them picked the same competitor. */
  sharedBy: number
  /** Days the pick has been held. Undefined when that could not be read. */
  heldDays?: number
}

export type PickScore = {
  goalId: string
  points: number
  /** 0 to 1: the share of the race's forecasters with the same pick. */
  share: number
  tenure: number
  rarity: number
}

export type BaseScore = {
  total: number
  operations: number
  predictions: number
  conviction: number
  picks: PickScore[]
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

/** The share of forecasters behind a pick, or an even split of the field while the crowd is thin. */
export function pickShare(pick: Pick<ScoredPick, 'fieldSize' | 'crowd' | 'sharedBy'>): number {
  if (pick.crowd < MIN_CROWD) return 1 / Math.max(1, pick.fieldSize)
  return clamp01(pick.sharedBy / pick.crowd)
}

export function tenureFactor(heldDays: number | undefined): number {
  // Unknown is treated as new: a pick that cannot be dated has not shown it was held.
  const days = heldDays !== undefined && Number.isFinite(heldDays) ? Math.max(0, heldDays) : 0
  return TENURE_FLOOR + (1 - TENURE_FLOOR) * clamp01(days / FULL_TENURE_DAYS)
}

export function rarityFactor(share: number): number {
  return RARITY_FLOOR + (1 - RARITY_FLOOR) * (1 - clamp01(share))
}

export function computeBaseScore(input: {
  /** 0 to 100. */
  operationalPercent: number
  /** One per race the builder has a pick in. */
  picks: readonly ScoredPick[]
  /** Races that can be predicted at all. */
  totalRaces: number
}): BaseScore {
  const totalRaces = Math.max(1, Math.floor(input.totalRaces))
  // One pick per race, however the list was put together.
  const seen = new Set<string>()
  const picks = input.picks.filter((pick) => {
    if (seen.has(pick.goalId) || seen.size >= totalRaces) return false
    seen.add(pick.goalId)
    return true
  })

  const operations = Math.round(clamp01(input.operationalPercent / 100) * OPERATIONS_POINTS)
  const predictions = Math.round(PREDICTIONS_POINTS * Math.sqrt(picks.length / totalRaces))
  const perPick = CONVICTION_POINTS / totalRaces
  const scored = picks.map<PickScore>((pick) => {
    const share = pickShare(pick)
    const tenure = tenureFactor(pick.heldDays)
    const rarity = rarityFactor(share)
    return { goalId: pick.goalId, points: perPick * tenure * rarity, share, tenure, rarity }
  })
  const conviction = Math.round(scored.reduce((sum, pick) => sum + pick.points, 0))
  for (const pick of scored) pick.points = Math.round(pick.points)

  return {
    total: operations + predictions + conviction,
    operations,
    predictions,
    conviction,
    picks: scored,
  }
}

const DAY_MS = 24 * 60 * 60 * 1000

/** Seven-day boards, turning over at midnight UTC on Mondays. The epoch was a Thursday. */
export function scoreWeek(nowMs: number): number {
  return Math.floor((nowMs - 4 * DAY_MS) / (7 * DAY_MS))
}

/** When the board for `week` closes. */
export function scoreWeekEndsMs(week: number): number {
  return (week + 1) * 7 * DAY_MS + 4 * DAY_MS
}

export function formatScore(score: number): string {
  return Math.round(score).toLocaleString('en-US')
}
