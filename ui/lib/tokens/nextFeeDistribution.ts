const WEEK = 7 * 24 * 60 * 60

type Week = { start: bigint | number; count: bigint | number }

/**
 * When the next FeeHook payout is due, in milliseconds. A chain pays once its
 * seven days are over and somebody has checked in, so a chain nobody checked in
 * on is ignored: its week can have ended long ago without a payout coming.
 * 0 means one is due now, null that no chain has a check-in yet.
 */
export function nextFeeDistribution(weeks: Week[], nowMs: number): number | null {
  const ends = weeks
    .filter(({ count }) => Number(count) > 0)
    .map(({ start }) => (Number(start) + WEEK) * 1000)
  if (!ends.length) return null
  const next = Math.min(...ends)
  return next <= nowMs ? 0 : next
}
