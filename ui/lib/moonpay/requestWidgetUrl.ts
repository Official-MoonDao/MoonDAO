import { getAccessToken } from '@privy-io/react-auth'
import type { OnrampAsset } from '@/lib/onramp/assets'

export interface MoonPayWidgetRequest {
  address: string
  chainId: number
  asset: OnrampAsset
  /** Crypto amount to buy, in `asset` units. */
  cryptoAmount: number
  baseCurrencyCode?: string
}

/**
 * Get a signed MoonPay checkout URL. It only signs a link: no order exists and
 * nothing is charged until the buyer pays inside MoonPay, so it is safe to call
 * before the buyer clicks.
 */
export async function requestMoonPayWidgetUrl({
  address,
  chainId,
  asset,
  cryptoAmount,
  baseCurrencyCode,
}: MoonPayWidgetRequest): Promise<string> {
  const accessToken = await getAccessToken()
  const res = await fetch('/api/moonpay/widget-url', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify({
      walletAddress: address,
      chainId,
      asset,
      amount: cryptoAmount,
      ...(baseCurrencyCode ? { baseCurrencyCode } : {}),
    }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok || typeof body.url !== 'string') {
    throw new Error(body.error || 'MoonPay is unavailable right now.')
  }
  return body.url
}
