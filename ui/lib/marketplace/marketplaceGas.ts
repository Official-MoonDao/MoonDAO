import { forecastGasBudgetWei, forecastGasTopUpWei } from '@/lib/deprize/forecastGas'

// A marketplace USDC purchase is one ERC-20 transfer on Arbitrum, comfortably
// covered by the shared L2 gas budget.
export const marketplaceGasBudgetWei = forecastGasBudgetWei
export const marketplaceGasTopUpWei = forecastGasTopUpWei

export const MARKETPLACE_GAS_SPONSORSHIPS_PER_DAY = 3
export const MARKETPLACE_GAS_SPONSOR_TTL_SECONDS = 24 * 60 * 60

// Require at least 1 USDC (6 decimals) on Arbitrum so only real buyers who
// funded USDC via card/onramp receive gas top-ups.
export const MIN_USDC_FOR_GAS_SPONSORSHIP_UNITS = BigInt(1_000_000)

export function marketplaceGasSponsorKey(chainId: number, wallet: string): string {
  return `marketplace:gas:${chainId}:${wallet.toLowerCase()}`
}

export function isEligibleForMarketplaceGas(usdcBalanceUnits: bigint): boolean {
  return usdcBalanceUnits >= MIN_USDC_FOR_GAS_SPONSORSHIP_UNITS
}
