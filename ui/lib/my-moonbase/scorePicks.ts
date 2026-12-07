/**
 * Turning Forecasts rows into what the Base Score counts: how many forecasters
 * share each pick, and how long the builder has held theirs.
 *
 * Pure. No React, no network.
 */
import { decodeForecastVote } from '@/lib/deprize/forecastVote'
import type { RaceBook } from './picks'
import type { ScoredPick } from './score'

const DAY_SECONDS = 24 * 60 * 60

/** Picks per outcome slot, by Forecasts vote id. */
export type Crowd = Record<string, number[]>

/** The slot a saved prediction puts the most weight on, or -1. */
function pickedIndex(vote: unknown, outcomes: number): number {
  const decoded = decodeForecastVote(vote, outcomes)
  if (!decoded) return -1
  let best = -1
  decoded.allocation.forEach((weight, index) => {
    if (weight > 0 && (best < 0 || weight > decoded.allocation[best])) best = index
  })
  return best
}

/** Counts every forecaster's pick in every race. */
export function tallyCrowd(
  rows: readonly { voteId: number; vote: unknown }[],
  books: readonly RaceBook[]
): Crowd {
  const byVoteId = new Map(books.map((book) => [book.voteId, book]))
  const crowd: Crowd = {}
  for (const row of rows) {
    const book = byVoteId.get(row.voteId)
    if (!book) continue
    const index = pickedIndex(row.vote, book.outcomeIds.length)
    if (index < 0) continue
    const counts = (crowd[String(book.voteId)] ??= book.outcomeIds.map(() => 0))
    counts[index]++
  }
  return crowd
}

/**
 * The picks to score: one per race the builder backs a competitor in, with
 * how many others share it and how long it has been held.
 */
export function scoredPicks(input: {
  books: readonly RaceBook[]
  /** What the builder backs, by race. */
  backed: readonly { projectId: string; goalIds: readonly string[] }[]
  /** Their own Forecasts rows. */
  rows: readonly { voteId: number; vote: unknown; timestamp: number }[]
  crowd: Crowd
  nowSeconds: number
}): ScoredPick[] {
  const picks: ScoredPick[] = []
  for (const book of input.books) {
    const pick = input.backed.find((entry) => entry.goalIds.includes(book.goalId))
    if (!pick) continue
    const index = book.outcomeIds.indexOf(pick.projectId)
    if (index < 0) continue
    const counts = input.crowd[String(book.voteId)] ?? []
    const row = input.rows.find((entry) => entry.voteId === book.voteId)
    // A position held in the market has no forecast row to date it by.
    const dated =
      row && row.timestamp > 0 && pickedIndex(row.vote, book.outcomeIds.length) === index
    picks.push({
      goalId: book.goalId,
      fieldSize: book.outcomeIds.filter(Boolean).length,
      crowd: counts.reduce((sum, count) => sum + (Number(count) || 0), 0),
      sharedBy: Number(counts[index]) || 0,
      heldDays: dated ? Math.max(0, input.nowSeconds - row.timestamp) / DAY_SECONDS : undefined,
    })
  }
  return picks
}
