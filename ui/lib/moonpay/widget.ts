import type { OnrampAsset } from '@/lib/onramp/assets'

/**
 * MoonPay's widget under MoonDAO's own MoonPay account. US and Canadian
 * customers outside New York get Express Checkout there: basic details only,
 * no SSN, phone number or ID upload. Requires MOONPAY_PUBLISHABLE_KEY and
 * MOONPAY_SECRET_KEY on the server. When off, the onramp uses Privy's pop-up.
 * Keep it off in production until MoonPay approves live keys for MoonDAO.
 */
export const MOONPAY_WIDGET_ENABLED = process.env.NEXT_PUBLIC_MOONPAY_WIDGET_ENABLED === 'true'

const MOONPAY_CURRENCY_CODES: Record<number, Record<OnrampAsset, string>> = {
  1: { ETH: 'eth', USDC: 'usdc' },
  42161: { ETH: 'eth_arbitrum', USDC: 'usdc_arbitrum' },
  8453: { ETH: 'eth_base', USDC: 'usdc_base' },
  // MoonPay's sandbox delivers Sepolia ETH for the `eth` code.
  11155111: { ETH: 'eth', USDC: 'usdc' },
}

/** MoonPay currency code for a chain and asset, or null when MoonPay can't deliver there. */
export function moonPayCurrencyCode(
  chainId: number | undefined,
  asset: OnrampAsset
): string | null {
  if (!chainId) return null
  return MOONPAY_CURRENCY_CODES[chainId]?.[asset] ?? null
}

export function canUseMoonPayWidget(chainId: number | undefined, asset: OnrampAsset): boolean {
  return MOONPAY_WIDGET_ENABLED && moonPayCurrencyCode(chainId, asset) !== null
}
