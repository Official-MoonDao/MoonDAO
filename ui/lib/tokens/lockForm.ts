/** Pure parts of the lock form. The numbers match contracts/src/governance/VotingEscrow.vy. */
const DAY = 86400
const WEEK = 7 * DAY
const MAX_LOCK = 4 * 365 * DAY

const LENGTHS = [
  { label: '3 months', days: 91 },
  { label: '1 year', days: 365 },
  { label: '2 years', days: 730 },
  { label: '4 years', days: 1460 },
]

export type LockWeeks = { first: number; last: number }

/**
 * The unlock dates to choose from, counted in weeks since 1970. The contract moves any other time
 * back to the start of its week (Thursday, 00:00 UTC), and refuses to extend a lock to a week it
 * already covers.
 */
export function lockWeeks(now: number, lockedUntil = 0): LockWeeks {
  const from = lockedUntil || now + WEEK
  return { first: Math.floor(from / WEEK) + 1, last: Math.floor((now + MAX_LOCK) / WEEK) }
}

export const weekToMs = (week: number) => week * WEEK * 1000
export const msToWeek = (ms: number) => Math.floor(ms / 1000 / WEEK)

/** The first unlock date at least this many days away, within the ones on offer. */
export function weekAfter(days: number, now: number, { first, last }: LockWeeks): number {
  return Math.min(last, Math.max(first, Math.ceil((now + days * DAY) / WEEK)))
}

/** Lengths to offer as buttons. One that ends before the first date on offer would do nothing. */
export function lengthsOnOffer(now: number, weeks: LockWeeks) {
  return LENGTHS.filter(({ days }) => now + days * DAY >= weeks.first * WEEK).map((length) => ({
    ...length,
    week: weekAfter(length.days, now, weeks),
  }))
}

export function formatWeek(week: number): string {
  return new Date(weekToMs(week)).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

/** vMOONEY falls in a straight line to zero at the unlock date. Votes are its square root. */
export function lockPower(amount: number, unlocksAt: number, now: number) {
  const share = Math.min(1, Math.max(0, (unlocksAt - now) / MAX_LOCK))
  const vMooney = amount * share
  return { vMooney, votes: Math.sqrt(vMooney) }
}

/** What someone typed, as digits with at most one decimal point. */
export function cleanAmount(typed: string): string {
  const [whole, ...rest] = typed.replace(/[^0-9.]/g, '').split('.')
  const digits = whole.replace(/^0+(?=\d)/, '')
  return rest.length > 0 ? `${digits}.${rest.join('')}` : digits
}

export function formatAmount(amount: number, decimals = 2): string {
  return amount.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  })
}
