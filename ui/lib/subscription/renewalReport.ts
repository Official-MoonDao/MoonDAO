const DAY = 86400n
const GRACE = 30n * DAY

export type SubscriptionUpdate = {
  tokenId: bigint
  expiration: bigint
  timestamp: bigint
}

export function renewalWindow(asOf: bigint, since?: string) {
  // Exclude the partial UTC day even when a portion of it has already matured.
  const until = asOf - (asOf % DAY) - GRACE
  let from = until - 90n * DAY
  if (since !== undefined) {
    const date = new Date(`${since}T00:00:00Z`)
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== since) {
      throw new Error('Expected a UTC date (YYYY-MM-DD)')
    }
    from = BigInt(date.getTime() / 1000)
    if (from >= until) throw new Error('No complete mature days in the selected period')
  }
  return { asOf, from, until }
}

// Replay one contract in block/log order. An expiry is an opportunity even if
// superseded early; only the very next increase can extend that opportunity.
export function summarizeRenewals(
  updates: readonly SubscriptionUpdate[],
  { asOf, from, until }: ReturnType<typeof renewalWindow>
) {
  const latest = new Map<bigint, bigint>()
  let expiries = 0
  let earlyExtensions = 0
  let winbacksWithin30Days = 0
  let laterWinbacks = 0
  const inCohort = (expiration: bigint) => expiration >= from && expiration < until

  for (const { tokenId, expiration, timestamp } of updates) {
    if (timestamp > asOf) continue
    const previous = latest.get(tokenId)
    if (previous === expiration) continue
    if (previous !== undefined) {
      // A shortening/cancellation would invalidate a scheduled opportunity.
      // Don't silently treat it as either an extension or a lapse.
      if (expiration < previous) throw new Error('Non-monotonic subscription history')
      if (inCohort(previous)) {
        if (timestamp < previous) earlyExtensions++
        else if (timestamp <= previous + GRACE) winbacksWithin30Days++
        else laterWinbacks++
      }
    }
    if (inCohort(expiration)) expiries++
    latest.set(tokenId, expiration)
  }

  const snapshot = new Date(Number(asOf) * 1000)
  const months = Array.from({ length: 4 }, (_, i) => {
    const start = Date.UTC(snapshot.getUTCFullYear(), snapshot.getUTCMonth() + i, 1)
    const end = Date.UTC(snapshot.getUTCFullYear(), snapshot.getUTCMonth() + i + 1, 1)
    return { month: new Date(start).toISOString().slice(0, 7), end: BigInt(end / 1000), count: 0 }
  })
  let unexpired = 0
  let next30Days = 0
  for (const expiration of latest.values()) {
    if (expiration <= asOf) continue
    unexpired++
    if (expiration <= asOf + GRACE) next30Days++
    const bucket = months.find(({ end }) => expiration < end)
    if (bucket) bucket.count++
  }

  const extendedByDay30 = earlyExtensions + winbacksWithin30Days
  return {
    tokensObserved: latest.size,
    unexpired,
    mature: {
      expiries,
      earlyExtensions,
      winbacksWithin30Days,
      extendedByDay30,
      extensionRatePercent: expiries
        ? Number(((100 * extendedByDay30) / expiries).toFixed(2))
        : null,
      laterWinbacks,
      notExtended: expiries - extendedByDay30 - laterWinbacks,
    },
    upcoming: {
      next30Days,
      byUtcMonth: Object.fromEntries(months.map(({ month, count }) => [month, count])),
      nextThreeFullMonths: months.slice(1).reduce((sum, bucket) => sum + bucket.count, 0),
    },
  }
}
