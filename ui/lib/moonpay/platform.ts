import type { OnrampAsset } from '@/lib/onramp/assets'

/**
 * MoonPay's own checkout (Platform SDK) under MoonDAO's partner account. US and
 * Canadian customers outside New York get Express Checkout there: basic details
 * only, no SSN, phone number or ID upload. Requires MOONPAY_SECRET_KEY on the
 * server. When off, the onramp falls back to Privy's funding pop-up.
 */
export const MOONPAY_PLATFORM_ENABLED = process.env.NEXT_PUBLIC_MOONPAY_PLATFORM_ENABLED === 'true'

const MOONPAY_ASSET_CODES: Record<number, Record<OnrampAsset, string>> = {
  1: { ETH: 'ETH', USDC: 'USDC' },
  42161: { ETH: 'ETH_ARBITRUM', USDC: 'USDC_ARBITRUM' },
  8453: { ETH: 'ETH_BASE', USDC: 'USDC_BASE' },
  // MoonPay test mode delivers Sepolia ETH for the `ETH` code.
  11155111: { ETH: 'ETH', USDC: 'USDC' },
}

/** MoonPay currency code for a chain and asset, or null when MoonPay can't deliver there. */
export function moonPayAssetCode(chainId: number | undefined, asset: OnrampAsset): string | null {
  if (!chainId) return null
  return MOONPAY_ASSET_CODES[chainId]?.[asset] ?? null
}

export function canUseMoonPayPlatform(chainId: number | undefined, asset: OnrampAsset): boolean {
  return MOONPAY_PLATFORM_ENABLED && moonPayAssetCode(chainId, asset) !== null
}
