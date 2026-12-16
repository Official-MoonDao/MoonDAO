/**
 * How a base's place on the leaderboard is put into words, for the builder's
 * rank line, the guide's last step and the note that follows a climb.
 *
 * Pure: the places themselves come from the score service.
 */

export type Standing = {
  /** One more than the number of listed bases with a strictly better score. */
  rank: number
  /** Listed bases on the board. */
  total: number
  /** The nearest better score on the board, or null when there is none. */
  ahead: number | null
}

/**
 * Whether the weekly board is shown. Off while there are too few bases for a
 * board that empties every Monday to look like anything but an empty one.
 * Weekly scores are still recorded, so turning this on brings it straight back.
 */
export const WEEKLY_BOARD_SHOWN = false

/** A board this small is not worth quoting a size for: "#2 of 3" undersells a climb. */
export const MIN_BOARD_TO_QUOTE = 10

/** "#2", or "#2 of 14" once the board is big enough for its size to mean something. */
export function placeLabel(standing: Standing, listed: boolean): string {
  // A base that is not on the board would make it one longer.
  const size = Math.max(listed ? standing.total : standing.total + 1, standing.rank)
  return size >= MIN_BOARD_TO_QUOTE ? `#${standing.rank} of ${size}` : `#${standing.rank}`
}

/** How far the next place up is, or that there is none. Empty when it cannot be told. */
export function rivalLine(standing: Standing, score: number): string {
  if (standing.rank <= 1) return 'Nobody is ahead of you'
  if (standing.ahead === null) return ''
  const gap = Math.max(1, Math.ceil(standing.ahead - score))
  return `${gap} ${gap === 1 ? 'point' : 'points'} behind #${standing.rank - 1}`
}

/** The whole rank line under the builder's header. */
export function rankHeadline(standing: Standing, listed: boolean): string {
  const place = placeLabel(standing, listed)
  return listed ? `Ranked ${place}` : `You would rank ${place}`
}

/**
 * What to say when a new score moves a base up the board, or null when it did
 * not climb. The first score of a visit has nothing to be compared with.
 */
export function climbNote(
  before: { rank: number; listed: boolean } | null,
  after: { rank: number; listed: boolean }
): string | null {
  if (!before || after.rank >= before.rank) return null
  // Joining can change the count, not the base: only a like-for-like climb counts.
  if (before.listed !== after.listed) return null
  return after.listed
    ? `Your base moved up to #${after.rank}.`
    : `Your base would now rank #${after.rank}. Join the leaderboard to claim it.`
}

/** How the guide ends once every step is done. */
export function guideEnding(
  standing: Standing | null,
  listed: boolean
): { text: string; action: 'join' | 'share' | null; label: string } {
  if (!standing) {
    return {
      text: 'Every race is predicted and its hardware is placed. Work Running up to 100%, then share your base.',
      action: 'share',
      label: 'Share your base',
    }
  }
  const place = placeLabel(standing, listed)
  if (!listed) {
    return {
      text: `Every step is done, and your base would rank ${place}. Join the leaderboard to take the place.`,
      action: 'join',
      label: 'Join the leaderboard',
    }
  }
  return {
    text: `Every step is done, and your base ranks ${place}. Picks gain worth as they age, so it keeps climbing. Share it and see who can beat it.`,
    action: 'share',
    label: 'Share your base',
  }
}
