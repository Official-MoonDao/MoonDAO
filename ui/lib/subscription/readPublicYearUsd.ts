import { DEFAULT_CHAIN_V5 } from 'const/config'
import { getETHPrice } from '@/lib/etherscan'
import { readPublicYearPrice, resolveCitizenCheckout } from '@/lib/subscription/citizenCheckout'
import {
  FALLBACK_CITIZEN_YEAR_ETH,
  FALLBACK_CITIZEN_YEAR_USD,
  FALLBACK_TEAM_YEAR_ETH,
  FALLBACK_TEAM_YEAR_USD,
  yearlyUsd,
} from '@/lib/subscription/publicYearPrice'
import { serverClient } from '@/lib/thirdweb/serverClient'

const READ_TIMEOUT_MS = 8_000

export type PublicYearlyUsd = {
  citizenYearUsd: number
  teamYearUsd: number
  citizenYearEth: number | null
  teamYearEth: number | null
  /** How much of `citizenYearEth` buys MOONEY for the new citizen. */
  citizenMooneyEth: number | null
  /** What a nonprofit or school pays for a Team year after a refund. Null while there is no such price. */
  teamNonprofitUsd: number | null
  /** Null when no live quote was available, in which case the USD figures are placeholders. */
  ethUsd: number | null
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      }
    )
  })
}

async function readYear(kind: 'citizen' | 'team') {
  const { eth, nonprofitUsd } = await readPublicYearPrice(kind, serverClient)
  if (!eth) return null
  const checkout =
    kind === 'citizen' ? await resolveCitizenCheckout(DEFAULT_CHAIN_V5, serverClient) : null
  return { eth, nonprofitUsd, mooneyEth: checkout ? Number(checkout.mooneyWei) / 1e18 : 0 }
}

async function readEthUsd(): Promise<number | null> {
  try {
    const price = await getETHPrice()
    if (Number.isFinite(price) && price > 0) return price
  } catch (error) {
    console.error('ETH/USD quote failed for public yearly price', error)
  }
  return null
}

async function readPublicYearlyUsdInner(): Promise<PublicYearlyUsd> {
  const [ethUsd, citizen, team] = await Promise.all([
    readEthUsd(),
    readYear('citizen').catch((error) => {
      console.error('Citizen year price unavailable', error)
      return null
    }),
    readYear('team').catch((error) => {
      console.error('Team year price unavailable', error)
      return null
    }),
  ])

  const citizenEth = citizen?.eth ?? null
  const teamEth = team?.eth ?? null

  return {
    citizenYearUsd: yearlyUsd({
      yearEth: citizenEth,
      ethUsd,
      fallbackEth: FALLBACK_CITIZEN_YEAR_ETH,
      fallbackUsd: FALLBACK_CITIZEN_YEAR_USD,
    }),
    teamYearUsd: yearlyUsd({
      yearEth: teamEth,
      ethUsd,
      fallbackEth: FALLBACK_TEAM_YEAR_ETH,
      fallbackUsd: FALLBACK_TEAM_YEAR_USD,
    }),
    citizenYearEth: citizenEth,
    teamYearEth: teamEth,
    citizenMooneyEth: citizen?.mooneyEth ?? null,
    teamNonprofitUsd: team?.nonprofitUsd ?? null,
    ethUsd,
  }
}

/** On-chain yearly dues in USD for the first HTML of /join. Always a positive number. */
export async function readPublicYearlyUsd(): Promise<PublicYearlyUsd> {
  try {
    return await withTimeout(readPublicYearlyUsdInner(), READ_TIMEOUT_MS)
  } catch (error) {
    console.error('Public yearly USD unavailable, using fallback', error)
    return {
      citizenYearUsd: FALLBACK_CITIZEN_YEAR_USD,
      teamYearUsd: FALLBACK_TEAM_YEAR_USD,
      citizenYearEth: null,
      teamYearEth: null,
      citizenMooneyEth: null,
      teamNonprofitUsd: null,
      ethUsd: null,
    }
  }
}
