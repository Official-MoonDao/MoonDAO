// Approved budgets, not actual disbursements or assumed salary elections.
import { PROJECT_CYCLE } from './config'

export interface CostLine {
  label: string
  monthlyUSD: number
  // Why this number is what it is — a rate, a taper, a rounding.
  note?: string
}

const MDP_249 = {
  mdp: 249,
  title: 'MDP-249 · Executive Branch Q2–Q3 2026',
  termMonths: 5,
  projectId: 131,
  ipfsHash: 'QmRdCFFnXTYbYU4CvE8KjUBBE4ShdQAbsXVFm7QhrWnUoa',
  bonusCashCapUSD: 4800 * 5,
  bonusNonCashUSD: 0,
  gatedProgramsUSD: 0,
} as const

// MDP-249 monthly lines. Miguel is full-time for 3 months and half-time for 2,
// so his line is the 5-month average ($5.5k × 3 + $2.75k × 2) / 5.
const MDP_249_LINES: CostLine[] = [
  { label: 'Executive Lead (Pablo)', monthlyUSD: 12000 },
  { label: 'Ryan', monthlyUSD: 7500 },
  {
    label: 'Miguel',
    monthlyUSD: 4400,
    note: '5-month average — full-time 3 months, half-time 2',
  },
  { label: 'Operations (tools, infra, subscriptions)', monthlyUSD: 1500 },
  { label: 'Flexible / discretionary', monthlyUSD: 1000 },
]

const OCT_2026 = Date.UTC(2026, 9, 1)
const JAN_2027 = Date.UTC(2027, 0, 1)
const APR_2027 = Date.UTC(2027, 3, 1)

const STANDING_LINES: CostLine[] = [
  { label: 'Executive Lead (Pablo)', monthlyUSD: 12000 },
  { label: 'Communications & Partnerships (Ryan)', monthlyUSD: 7500 },
  { label: 'Engineering & Automation (Miguel)', monthlyUSD: 2750 },
  { label: 'Operations & AI agents', monthlyUSD: 2000 },
  { label: 'Flexible', monthlyUSD: 1000 },
]

const STANDING_QUARTER_USD = STANDING_LINES.reduce((sum, line) => sum + line.monthlyUSD * 3, 0)
const THIRD_LEAD_Q1_USD = 6500
const EB_TERM = {
  title: 'Executive Branch Q4 2026–Q1 2027',
  document: 'docs/EB_PROPOSAL_Q4_2026_Q1_2027.md',
  termMonths: 6,
  q4CoreUSD: STANDING_QUARTER_USD,
  q1CoreUSD: STANDING_QUARTER_USD + THIRD_LEAD_Q1_USD,
  bonusCashCapUSD: 4500,
  bonusNonCashUSD: 13500,
  gatedProgramsUSD: 39000,
} as const

function getEbBudget(asOfMs: number) {
  if (asOfMs >= Date.UTC(2026, 4, 1) && asOfMs < OCT_2026) {
    return { ebBudgetSource: MDP_249, ebCoreLines: MDP_249_LINES }
  }
  if (!(asOfMs >= OCT_2026 && asOfMs < APR_2027)) {
    throw new Error('No approved EB budget configured for this date.')
  }
  const ebCoreLines = [...STANDING_LINES]
  if (asOfMs >= JAN_2027) {
    ebCoreLines.push({
      label: 'Third Executive Lead',
      monthlyUSD: THIRD_LEAD_Q1_USD / 3,
      note: 'Q1 only — $6,500 allocation, averaged over three months',
    })
  }
  return { ebBudgetSource: EB_TERM, ebCoreLines }
}

// The revenue reward continues on its existing basis. Milestones require
// separate verification and are never inferred from portfolio appreciation.
export const EB_REVENUE_REWARD_RATE = 0.1

export function getEbGrowthReward(quarter: number, year: number, capitalGainsUSD: number) {
  const start = Date.UTC(year, (quarter - 1) * 3, 1)
  if (!(start < APR_2027)) throw new Error('No EB reward policy configured for this quarter.')
  const rate = start < OCT_2026 ? 0.02 : 0
  return {
    rate,
    rewardUSD: rate ? Math.max(0, capitalGainsUSD) * rate : 0,
    basis: rate
      ? 'treasuryReward = max(capitalGains, 0) * 2%'
      : 'No growth reward. Verified milestones are separate and excluded from this estimate.',
  }
}

/**
 * Monthly equivalent of the quarterly projects pot. The pot is 3% of
 * official liquid AUM per quarter (MDP-267), so it is a third of that per
 * month. Defaults to the configured cycle budget.
 */
export function getProjectsMonthlyUSD(
  quarterlyProjectBudgetUSD: number = PROJECT_CYCLE.budgetUSD
): number {
  return quarterlyProjectBudgetUSD / 3
}

export interface BurnModel {
  ebBudgetSource: typeof MDP_249 | typeof EB_TERM
  ebCoreLines: CostLine[]
  ebCoreMonthlyUSD: number
  ebBonusMonthlyUSD: number
  projectsMonthlyUSD: number
  grossMonthlyUSD: number
  /** Revenue credited against gross burn, monthly. */
  revenueMonthlyUSD: number
  netMonthlyUSD: number
  /** Within-term monthly equivalent only, not a recurring commitment. */
  netMonthlyWithBonusesUSD: number
  annual: {
    ebCoreUSD: number
    projectsUSD: number
    grossUSD: number
    revenueUSD: number
    netUSD: number
    netWithBonusesUSD: number
  }
}

/**
 * Constant run-rate sensitivity at the selected date, not a forecast of
 * subsequent budgets. Only measured trailing cash offsets costs.
 */
export function computeBurnModel(params: {
  quarterlyProjectBudgetUSD?: number
  annualRevenueUSD: number | null
  asOfMs?: number
}): BurnModel {
  const budget = getEbBudget(params.asOfMs ?? Date.now())
  const { bonusCashCapUSD, termMonths } = budget.ebBudgetSource
  const ebBonusMonthlyUSD = bonusCashCapUSD / termMonths
  const ebCoreMonthlyUSD = budget.ebCoreLines.reduce((sum, line) => sum + line.monthlyUSD, 0)
  const projectsMonthlyUSD = getProjectsMonthlyUSD(params.quarterlyProjectBudgetUSD)
  const grossMonthlyUSD = ebCoreMonthlyUSD + projectsMonthlyUSD
  const cash = params.annualRevenueUSD ?? 0
  const annualRevenueUSD = Number.isFinite(cash) ? Math.max(0, cash) : 0
  const revenueMonthlyUSD = annualRevenueUSD / 12
  const netMonthlyUSD = grossMonthlyUSD - revenueMonthlyUSD

  return {
    ...budget,
    ebCoreMonthlyUSD,
    ebBonusMonthlyUSD,
    projectsMonthlyUSD,
    grossMonthlyUSD,
    revenueMonthlyUSD,
    netMonthlyUSD,
    netMonthlyWithBonusesUSD: netMonthlyUSD + ebBonusMonthlyUSD,
    annual: {
      ebCoreUSD: ebCoreMonthlyUSD * 12,
      projectsUSD: projectsMonthlyUSD * 12,
      grossUSD: grossMonthlyUSD * 12,
      revenueUSD: annualRevenueUSD,
      netUSD: netMonthlyUSD * 12,
      netWithBonusesUSD: netMonthlyUSD * 12 + bonusCashCapUSD,
    },
  }
}

/**
 * Months of runway. Returns null when net burn is zero or negative (revenue
 * covers costs) — the caller should render that as "cash-flow positive"
 * rather than as an infinite number.
 */
export function runwayMonths(assetsUSD: number, netMonthlyBurnUSD: number): number | null {
  if (!(netMonthlyBurnUSD > 0)) return null
  if (!(assetsUSD > 0)) return 0
  return assetsUSD / netMonthlyBurnUSD
}

/** Date the runway is exhausted at a constant net burn. */
export function runwayExhaustionDate(
  assetsUSD: number,
  netMonthlyBurnUSD: number,
  from: Date = new Date()
): Date | null {
  const months = runwayMonths(assetsUSD, netMonthlyBurnUSD)
  if (months === null) return null
  const wholeMonths = Math.floor(months)
  const extraDays = Math.round((months - wholeMonths) * 30)
  const out = new Date(from.getTime())
  // Pin the day to 1 before adding months so month-end dates (31 Jan) cannot
  // overflow into the following month (Feb has no 31st → 3 Mar).
  const startDay = out.getUTCDate()
  out.setUTCDate(1)
  out.setUTCMonth(out.getUTCMonth() + wholeMonths)
  const lastDay = new Date(Date.UTC(out.getUTCFullYear(), out.getUTCMonth() + 1, 0)).getUTCDate()
  out.setUTCDate(Math.min(startDay, lastDay))
  if (extraDays) out.setUTCDate(out.getUTCDate() + extraDays)
  return out
}
