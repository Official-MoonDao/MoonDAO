/** Public subscription price math. No RPC and no thirdweb client. */

export const SECONDS_PER_YEAR = 365 * 24 * 60 * 60

/** Last-known public citizen year, including the MOONEY quarter (0.027 * 4/3). */
export const FALLBACK_CITIZEN_YEAR_ETH = 0.036
/** Last-known public team year. */
export const FALLBACK_TEAM_YEAR_ETH = 0.36
/** Spot used only when a live ETH/USD quote is unavailable. */
export const FALLBACK_ETH_USD = 3_500

export const FALLBACK_CITIZEN_YEAR_USD = Math.round(FALLBACK_CITIZEN_YEAR_ETH * FALLBACK_ETH_USD)
export const FALLBACK_TEAM_YEAR_USD = Math.round(FALLBACK_TEAM_YEAR_ETH * FALLBACK_ETH_USD)

/** Before V3, the wallet total is 4/3 of the treasury share, so one quarter buys MOONEY. */
export function withMooneyQuarter(treasuryWei: bigint): bigint {
  if (treasuryWei <= BigInt(0)) return BigInt(0)
  return (treasuryWei * BigInt(4)) / BigInt(3)
}

/** From the NFT contract's own price. CitizenCheckoutV3 sets its price itself. */
export function publicYearWei(input: {
  kind: 'citizen' | 'team'
  pricePerSecond: bigint
  citizenCheckoutLive: boolean
}): bigint {
  if (input.pricePerSecond <= BigInt(0)) return BigInt(0)
  const year = input.pricePerSecond * BigInt(SECONDS_PER_YEAR)
  return input.kind === 'citizen' && input.citizenCheckoutLive ? withMooneyQuarter(year) : year
}

/** A Team year from before it became $499, 0.36 ETH. */
const OLD_TEAM_PRICE_PER_SECOND = BigInt(11_415_525_114)
const NONPROFIT_TEAM_YEAR_USD = 199

/**
 * What a Team year costs a nonprofit or school once MoonDAO has refunded the
 * difference. Everyone pays the contract's full price: its own discount cannot
 * be kept to the wallets on its list. Null until the $499 price is live.
 */
export function nonprofitTeamYearUsd(pricePerSecond: bigint): number | null {
  if (pricePerSecond <= BigInt(0) || pricePerSecond === OLD_TEAM_PRICE_PER_SECOND) return null
  return NONPROFIT_TEAM_YEAR_USD
}

/** The part of a citizen year that buys MOONEY for the new citizen. Zero without the checkout. */
export function citizenMooneyWei(pricePerSecond: bigint, citizenCheckoutLive: boolean): bigint {
  const year = { kind: 'citizen' as const, pricePerSecond }
  return (
    publicYearWei({ ...year, citizenCheckoutLive }) -
    publicYearWei({ ...year, citizenCheckoutLive: false })
  )
}

/**
 * USD for a public year. Prefers the on-chain ETH amount and a live spot,
 * then the last-known ETH amount with that spot, then the frozen USD fallback.
 */
export function yearlyUsd(input: {
  yearEth?: number | null
  ethUsd?: number | null
  fallbackEth: number
  fallbackUsd: number
}): number {
  const yearEth =
    typeof input.yearEth === 'number' && Number.isFinite(input.yearEth) && input.yearEth > 0
      ? input.yearEth
      : input.fallbackEth
  const ethUsd =
    typeof input.ethUsd === 'number' && Number.isFinite(input.ethUsd) && input.ethUsd > 0
      ? input.ethUsd
      : FALLBACK_ETH_USD
  if (yearEth > 0 && ethUsd > 0) {
    const usd = Math.round(yearEth * ethUsd)
    if (usd > 0) return usd
  }
  return input.fallbackUsd
}

/** Live client quote, then the server-rendered quote, then the frozen fallback. Zero is never a price. */
export function displayedYearUsd(
  live: number | null | undefined,
  server: number | null | undefined,
  fallback: number
): number {
  for (const candidate of [live, server, fallback]) {
    if (typeof candidate !== 'number' || !Number.isFinite(candidate) || candidate <= 0) continue
    const rounded = Math.round(candidate)
    if (rounded > 0) return rounded
  }
  return fallback
}

/** USD from a real contract price and a real ETH quote, or null. Never a placeholder. */
export function quotedYearUsd(
  yearEth: number | null | undefined,
  ethUsd: number | null | undefined
): number | null {
  const usd = Math.round((yearEth ?? 0) * (ethUsd ?? 0))
  return Number.isFinite(usd) && usd > 0 ? usd : null
}

/** A year's price as actually read. Null where a read failed. */
export type YearQuote = { yearEth: number | null; yearUsd: number | null }

export function yearQuote(yearEth: number | null, ethUsd: number | null): YearQuote {
  return { yearEth, yearUsd: quotedYearUsd(yearEth, ethUsd) }
}

/** Dollars when they are known, the contract's ETH price when they are not. */
export function yearPriceLabel({ yearEth, yearUsd }: YearQuote): string {
  if (yearUsd) return `~$${yearUsd.toLocaleString('en-US')} / Year`
  if (yearEth) return `${Number(yearEth.toFixed(4))} ETH / Year`
  return 'Priced in ETH'
}

export function formatYearlyUsd(usd: number, fallback = FALLBACK_CITIZEN_YEAR_USD): string {
  const rounded = Math.round(usd)
  const safe = Number.isFinite(rounded) && rounded > 0 ? rounded : fallback
  return `~$${safe.toLocaleString('en-US')} / Year`
}
