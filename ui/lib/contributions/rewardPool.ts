// The Community Circle's reward pool for one contribution cycle: 10% of that
// quarter's project pot (USDC) and 10% of its MOONEY budget.
import { communityCircleUSD, HISTORICAL_PROJECT_POT_USD, cycleKey } from '@/lib/projectCycle/projectBudget'

// Same schedule as `getBudget()` in lib/utils/rewards.ts: 15M MOONEY for
// Q4 2022, 5% less each quarter after.
const MOONEY_INITIAL_BUDGET = 15_000_000
const MOONEY_DECAY_RATE = 0.95
const COMMUNITY_MOONEY_SHARE = 0.1

export type CommunityRewardPool = {
  /** Null when the quarter's pot isn't set yet. */
  usd: number | null
  /** The full project pot the USDC slice comes from. */
  potUSD: number | null
  mooney: number
}

export function mooneyBudgetForQuarter(year: number, quarter: number): number {
  const quartersPastQ4Y2022 = (year - 2023) * 4 + quarter
  return MOONEY_INITIAL_BUDGET * MOONEY_DECAY_RATE ** quartersPastQ4Y2022
}

/**
 * `cycleId` is a quarter code such as 20264. `live` is the cycle the app is
 * configured for (PROJECT_CYCLE), whose pot isn't in the historical table yet.
 */
export function communityRewardPool(
  cycleId: number,
  live: { quarter: number; year: number; budgetUSD: number }
): CommunityRewardPool | null {
  const quarter = cycleId % 10
  const year = Math.floor(cycleId / 10)
  if (!Number.isInteger(cycleId) || quarter < 1 || quarter > 4 || year < 2023) return null
  const potUSD =
    HISTORICAL_PROJECT_POT_USD[cycleKey(quarter, year)] ??
    (live.quarter === quarter && live.year === year ? live.budgetUSD : null)
  return {
    usd: potUSD == null ? null : communityCircleUSD(potUSD),
    potUSD,
    mooney: mooneyBudgetForQuarter(year, quarter) * COMMUNITY_MOONEY_SHARE,
  }
}
