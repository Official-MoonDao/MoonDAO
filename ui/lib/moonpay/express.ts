import { estimateOnrampFiatUsd, type OnrampAsset } from '@/lib/onramp/assets'

/** MoonPay advertises Express Checkout limits of up to $750 a week. */
export const MOONPAY_EXPRESS_MAX_USD = 750
/** Just above MoonPay's smallest orders, 0.0035 ETH and 5.01 USDC. */
export const MOONPAY_EXPRESS_MIN_AMOUNT: Record<OnrampAsset, number> = { ETH: 0.004, USDC: 6 }

/** Countries where MoonPay offers Express Checkout. */
export function isMoonPayExpressCountry(country?: string | null): boolean {
  return country === 'US' || country === 'CA'
}

export interface MoonPayExpressContext {
  /** MoonPay's own widget can serve this chain and asset (see canUseMoonPayWidget). */
  widgetAvailable: boolean
  country?: string | null
  /** Two-letter US state. */
  state?: string | null
  asset: OnrampAsset
  cryptoAmount: number
  ethPriceUsd?: number | null
}

/**
 * True when MoonPay's published rules put this purchase in Express Checkout:
 * name, date of birth, address and nationality, with no SSN or ID upload.
 * Outside these rules MoonPay asks for more or refuses the order, so an
 * unknown US state or ETH price counts as not eligible.
 */
export function isMoonPayExpressEligible({
  widgetAvailable,
  country,
  state,
  asset,
  cryptoAmount,
  ethPriceUsd,
}: MoonPayExpressContext): boolean {
  if (!widgetAvailable || !isMoonPayExpressCountry(country)) return false
  // New York residents need full KYC from the first purchase.
  if (country === 'US' && (!state || state.toUpperCase() === 'NY')) return false
  // MoonPay does not sell USDC to customers in Canada.
  if (country === 'CA' && asset === 'USDC') return false
  if (!(cryptoAmount >= MOONPAY_EXPRESS_MIN_AMOUNT[asset])) return false

  const usd = estimateOnrampFiatUsd(cryptoAmount, asset, ethPriceUsd ?? undefined)
  return usd !== undefined && usd <= MOONPAY_EXPRESS_MAX_USD
}
