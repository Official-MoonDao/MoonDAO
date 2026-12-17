import { forecastGasBudgetWei, forecastGasTopUpWei } from '@/lib/deprize/forecastGas'
import { parseListingPrice } from '@/lib/marketplace/usdcListingPurchase'

// A marketplace USDC purchase is one ERC-20 transfer on Arbitrum, comfortably
// covered by the shared L2 gas budget.
export const marketplaceGasBudgetWei = forecastGasBudgetWei
export const marketplaceGasTopUpWei = forecastGasTopUpWei

export const MARKETPLACE_GAS_SPONSORSHIPS_PER_DAY = 3
// Bounds total HSM spend: USDC can be passed between wallets to dodge the
// per-wallet cap.
export const MARKETPLACE_GAS_GLOBAL_SPONSORSHIPS_PER_DAY = 50
export const MARKETPLACE_GAS_SPONSOR_TTL_SECONDS = 24 * 60 * 60

// Require at least 1 USDC (6 decimals) on Arbitrum so only real buyers who
// funded USDC via card/onramp receive gas top-ups.
export const MIN_USDC_FOR_GAS_SPONSORSHIP_UNITS = BigInt(1_000_000)

export type MarketplaceGasListing = {
  currency: string
  price: string | number
  startTime?: number | string | null
  endTime?: number | string | null
}

export function marketplaceGasSponsorKey(chainId: number, wallet: string): string {
  return `marketplace:gas:${chainId}:${wallet.toLowerCase()}`
}

export function marketplaceGasGlobalKey(chainId: number): string {
  return `marketplace:gas:${chainId}:all`
}

/**
 * USDC units the wallet must hold for the listing's gas to be sponsored, or
 * null when the listing is not an active, paid USDC listing. Citizens pay the
 * flat price, so that is the floor.
 */
export function marketplaceGasRequiredUsdcUnits(
  listing: MarketplaceGasListing | null | undefined,
  now = Math.floor(Date.now() / 1000)
): bigint | null {
  if (!listing || listing.currency !== 'USDC') return null
  const start = Number(listing.startTime || 0)
  const end = Number(listing.endTime || 0)
  if (start !== 0 && start > now) return null
  if (end !== 0 && end < now) return null
  const price = parseListingPrice(listing.price)
  if (!Number.isFinite(price) || price <= 0) return null
  const units = BigInt(Math.round(price * 1_000_000))
  return units > MIN_USDC_FOR_GAS_SPONSORSHIP_UNITS ? units : MIN_USDC_FOR_GAS_SPONSORSHIP_UNITS
}

export function isEligibleForMarketplaceGas(
  usdcBalanceUnits: bigint,
  requiredUnits: bigint | null
): boolean {
  return requiredUnits !== null && usdcBalanceUnits >= requiredUnits
}
