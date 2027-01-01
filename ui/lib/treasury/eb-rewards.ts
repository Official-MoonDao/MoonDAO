import { EB_REVENUE_REWARD_RATE, getEbGrowthReward } from 'const/executiveFinance'
import { getETHPrice } from '../etherscan'
import { getAUMHistoryOnchain } from './aum-onchain'
import { getCanonicalSubscriptionRevenue } from './canonicalRevenue'
import { getHistoricalRevenue } from './revenue'

export interface QuarterlyData {
  quarter: number
  year: number
  averageValueUSD: number
  startDate: Date
  endDate: Date
  dataPoints: number
}

export interface TreasuryGrowthReward {
  rate: number
  basis: string
  currentQuarterAvgUSD: number
  previousQuarterAvgUSD: number
  growthUSD: number
  rewardUSD: number
  rewardETH: number
}

export interface RevenueReward {
  annualRevenueUSD: number
  rewardUSD: number
  rewardETH: number
}

export interface EBRewardResult {
  quarter: number
  year: number
  treasuryGrowth: TreasuryGrowthReward
  revenue: RevenueReward
  totalRewardETH: number
  ethPrice: number
  calculatedAt: string
}

function getQuarterDateRange(quarter: number, year: number): { startDate: Date; endDate: Date } {
  if (quarter < 1 || quarter > 4) {
    throw new Error('Quarter must be between 1 and 4')
  }

  const startMonth = (quarter - 1) * 3
  const endMonth = startMonth + 3

  const startDate = new Date(Date.UTC(year, startMonth, 1, 0, 0, 0, 0))
  const endDate = new Date(Date.UTC(year, endMonth, 0, 23, 59, 59, 999))

  return { startDate, endDate }
}

function getPreviousQuarter(quarter: number, year: number): { quarter: number; year: number } {
  if (quarter === 1) {
    return { quarter: 4, year: year - 1 }
  }
  return { quarter: quarter - 1, year }
}

export async function getQuarterlyAverageValue(
  quarter: number,
  year: number
): Promise<QuarterlyData> {
  const { startDate, endDate } = getQuarterDateRange(quarter, year)

  const startTimestamp = startDate.getTime()
  const endTimestamp = endDate.getTime()
  const daysInRange = Math.ceil((endTimestamp - startTimestamp) / (1000 * 60 * 60 * 24))

  try {
    // Fetch AUM history for this specific quarter's date range
    const { aumHistory } = await getAUMHistoryOnchain(
      daysInRange + 30,
      startTimestamp - 7 * 24 * 60 * 60 * 1000, // start a week early for buffer
      endTimestamp
    )

    const relevantDataPoints = aumHistory.filter((point) => {
      const pointTimestamp = point.timestamp * 1000
      return pointTimestamp >= startTimestamp && pointTimestamp <= endTimestamp
    })

    if (relevantDataPoints.length === 0) {
      console.warn(`No data points found for Q${quarter} ${year}. Using closest available data.`)

      if (aumHistory.length === 0) {
        console.warn(`No AUM history available. Returning zero value.`)
        return {
          quarter,
          year,
          averageValueUSD: 0,
          startDate,
          endDate,
          dataPoints: 0,
        }
      }

      const closestPoint = aumHistory.reduce((prev, curr) => {
        const prevDiff = Math.abs(prev.timestamp * 1000 - startTimestamp)
        const currDiff = Math.abs(curr.timestamp * 1000 - startTimestamp)
        return currDiff < prevDiff ? curr : prev
      })

      return {
        quarter,
        year,
        averageValueUSD: closestPoint?.value || 0,
        startDate,
        endDate,
        dataPoints: 1,
      }
    }

    const totalValue = relevantDataPoints.reduce((sum, point) => sum + point.value, 0)
    const averageValueUSD = totalValue / relevantDataPoints.length

    return {
      quarter,
      year,
      averageValueUSD,
      startDate,
      endDate,
      dataPoints: relevantDataPoints.length,
    }
  } catch (error) {
    console.error(`Error fetching quarterly average for Q${quarter} ${year}:`, error)
    throw error
  }
}

async function getQuarterlyRevenue(quarter: number, year: number): Promise<number> {
  const { startDate, endDate } = getQuarterDateRange(quarter, year)
  const startTimestamp = startDate.getTime()
  const endTimestamp = endDate.getTime()
  const now = Date.now()

  try {
    // Canonical: pull subscription txs straight from Etherscan v2 (no cache).
    const ethPrice = await getETHPrice()
    const canonical = await getCanonicalSubscriptionRevenue(
      startTimestamp,
      Math.min(endTimestamp, now),
      ethPrice
    )
    return canonical.totalUSD
  } catch (error) {
    console.error(`Error fetching quarterly revenue for Q${quarter} ${year}:`, error)
    throw error
  }
}

export async function calculateTreasuryGrowthReward(
  currentQuarter: number,
  currentYear: number,
  ethPrice: number,
  quarterRevenue?: number
): Promise<TreasuryGrowthReward> {
  try {
    const previousQuarterInfo = getPreviousQuarter(currentQuarter, currentYear)

    const [currentQuarterData, previousQuarterData, calculatedQuarterRevenue] = await Promise.all([
      getQuarterlyAverageValue(currentQuarter, currentYear),
      getQuarterlyAverageValue(previousQuarterInfo.quarter, previousQuarterInfo.year),
      quarterRevenue !== undefined ? Promise.resolve(quarterRevenue) : getQuarterlyRevenue(currentQuarter, currentYear),
    ])

    const currentQuarterAvgUSD = currentQuarterData.averageValueUSD
    const previousQuarterAvgUSD = previousQuarterData.averageValueUSD

    // Raw treasury value change includes both revenue inflows and capital gains
    const rawGrowthUSD = currentQuarterAvgUSD - previousQuarterAvgUSD

    // Capital gains = treasury value change - revenue inflows
    // This isolates market appreciation from operational revenue
    const growthUSD = rawGrowthUSD - calculatedQuarterRevenue

    const { rate, basis, rewardUSD } = getEbGrowthReward(currentQuarter, currentYear, growthUSD)
    const rewardETH = ethPrice > 0 ? rewardUSD / ethPrice : 0

    return {
      rate,
      basis,
      currentQuarterAvgUSD,
      previousQuarterAvgUSD,
      growthUSD,
      rewardUSD,
      rewardETH,
    }
  } catch (error) {
    console.error('Error calculating treasury growth reward:', error)
    throw error
  }
}

export async function calculateRevenueReward(
  endMs: number,
  ethPrice: number
): Promise<RevenueReward> {
  try {
    const { defiData } = await getAUMHistoryOnchain(365)

    // Subscription revenue: pull canonical on-chain numbers (no cache) so
    // a transient Etherscan failure can never silently zero this out.
    // endMs is anchored to the quarter end (capped at now) so historical
    // calculations don't drift as time passes.
    const windowEnd = Math.min(endMs, Date.now())
    const yearAgo = windowEnd - 365 * 86400000
    const [annualSubs, revenueData] = await Promise.all([
      getCanonicalSubscriptionRevenue(yearAgo, windowEnd, ethPrice),
      // Still need defi fees + staking from the existing pipeline
      // (Uniswap subgraph + beacon chain — both deterministic).
      getHistoricalRevenue(defiData, 365),
    ])

    const annualRevenueUSD =
      annualSubs.citizen.totalUSD +
      annualSubs.team.totalUSD +
      revenueData.defiRevenue +
      revenueData.stakingRevenue

    const finalAnnualRevenueUSD = annualRevenueUSD

    const rewardUSD = finalAnnualRevenueUSD * EB_REVENUE_REWARD_RATE
    const rewardETH = ethPrice > 0 ? rewardUSD / ethPrice : 0

    return {
      annualRevenueUSD: finalAnnualRevenueUSD,
      rewardUSD,
      rewardETH,
    }
  } catch (error) {
    console.error('Error calculating revenue reward:', error)
    throw error
  }
}

export async function calculateEBRewards(quarter: number, year: number): Promise<EBRewardResult> {
  try {
    const ethPrice = await getETHPrice()

    if (ethPrice === 0) {
      throw new Error('Unable to fetch ETH price')
    }

    // Quarter revenue used only to strip out revenue inflows from AUM growth
    const quarterRevenueUSD = await getQuarterlyRevenue(quarter, year)

    const treasuryGrowth = await calculateTreasuryGrowthReward(
      quarter,
      year,
      ethPrice,
      quarterRevenueUSD
    )

    // Revenue reward = 10% of TRAILING 365-DAY annual revenue anchored to quarter end
    const { endDate } = getQuarterDateRange(quarter, year)
    const quarterEndMs = endDate.getTime()
    const revenueReward = await calculateRevenueReward(quarterEndMs, ethPrice)
    const revenueRewardUSD = revenueReward.rewardUSD
    const revenueRewardETH = revenueReward.rewardETH

    const revenue = {
      annualRevenueUSD: revenueReward.annualRevenueUSD,
      rewardUSD: revenueRewardUSD,
      rewardETH: revenueRewardETH,
    }

    // Milestones are verified separately, never inferred from price moves.
    const totalRewardETH = treasuryGrowth.rewardETH + revenueRewardETH

    return {
      quarter,
      year,
      treasuryGrowth,
      revenue,
      totalRewardETH,
      ethPrice,
      calculatedAt: new Date().toISOString(),
    }
  } catch (error) {
    console.error(`Error calculating EB rewards for Q${quarter} ${year}:`, error)
    throw error
  }
}
