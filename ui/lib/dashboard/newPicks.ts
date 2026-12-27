type Seen = { picks: number; at: number }

/** Looking again within the same sitting still shows what was new. */
const SITTING_MS = 12 * 60 * 60 * 1000

/** Picks gained since the last visit, and what to remember for the next one. */
export function comparePicks(
  seen: Seen | null,
  picks: number,
  now: number
): { added: number; next: Seen } {
  if (!seen) return { added: 0, next: { picks, at: now } }
  return {
    // Older picks age out after 90 days, so the count can also go down.
    added: Math.max(picks - seen.picks, 0),
    next: now - seen.at < SITTING_MS ? seen : { picks, at: now },
  }
}

/** The same, remembered on this device. */
export function picksSinceLastVisit(wallet: string, picks: number): number {
  const key = `dashboardPicksSeen:${wallet.toLowerCase()}`
  try {
    const seen: Seen | null = JSON.parse(localStorage.getItem(key) ?? 'null')
    const { added, next } = comparePicks(seen, picks, Date.now())
    localStorage.setItem(key, JSON.stringify(next))
    return Number.isFinite(added) ? added : 0
  } catch {
    return 0
  }
}
