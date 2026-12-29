import type { Quarter } from './projectListing'

type Query = Record<string, string | string[] | undefined>

/** Member votes are stored from this quarter on; earlier ones have no audit. */
export const FIRST_MEMBER_VOTE: Quarter = { quarter: 2, year: 2026 }

/** The oldest rewards vote on record. */
export const FIRST_REWARDS_VOTE: Quarter = { quarter: 2, year: 2024 }

/**
 * What each quarter paid out is kept from here on (`HISTORICAL_RETRO_POOLS` in
 * lib/proposals/computeRetroactiveOutcome.ts). For older quarters the tally falls back to today's
 * budget, which isn't what they paid.
 */
const FIRST_RECORDED_POOL: Quarter = { quarter: 1, year: 2026 }

const order = ({ quarter, year }: Quarter) => year * 4 + quarter

/** Whether `cycle` is `first` or later. */
export const isFrom = (first: Quarter, cycle: Quarter) => order(cycle) >= order(first)

export const hasMemberVoteAudit = (cycle: Quarter) => isFrom(FIRST_MEMBER_VOTE, cycle)
export const hasRecordedPool = (cycle: Quarter) => isFrom(FIRST_RECORDED_POOL, cycle)

export const quarterLabel = ({ quarter, year }: Quarter) => `Q${quarter} ${year}`

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)

/** The quarter in the page's address. Whatever is missing or wrong comes from `fallback`. */
export function readQuarter(query: Query, fallback: Quarter): Quarter {
  const quarter = Number(first(query.quarter))
  const year = Number(first(query.year))
  return {
    quarter: [1, 2, 3, 4].includes(quarter) ? quarter : fallback.quarter,
    year: Number.isInteger(year) && year >= 2020 ? year : fallback.year,
  }
}

/** Every quarter with an audit, newest first. A linked quarter outside that range is added. */
export function auditQuarters(oldest: Quarter, newest: Quarter, linked: Quarter): Quarter[] {
  const quarters: Quarter[] = []
  for (let n = order(newest); n >= order(oldest); n--) {
    quarters.push({ quarter: ((n - 1) % 4) + 1, year: Math.floor((n - 1) / 4) })
  }
  if (!quarters.some((cycle) => order(cycle) === order(linked))) quarters.push(linked)
  return quarters.sort((a, b) => order(b) - order(a))
}
