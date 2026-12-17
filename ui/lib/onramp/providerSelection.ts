export type OnrampProvider = 'card' | 'moonpay' | 'coinbase'

export interface OnrampRoutingContext {
  defaultProvider?: OnrampProvider
  isUS: boolean
  hasNativeApplePay: boolean
  isAndroid: boolean
  isInAppBrowser: boolean
  /** True when the Privy Card onramp (Stripe US/EU + Meld global) is available. */
  cardOnrampEnabled?: boolean
}

/**
 * Pick the lowest-friction default fiat provider for the visitor's region and
 * browser capabilities:
 *
 * - Explicit caller override always wins (e.g. DePrize pins MoonPay).
 * - US + native Apple Pay (iOS/macOS Safari) -> Coinbase Headless Apple Pay
 *   when not inside a social in-app browser.
 * - Everyone else (US desktop Chrome/Firefox/Windows, US Android web, US
 *   in-app browsers, EU, UK, Canada, Rest of World) -> Privy Card onramp
 *   (Stripe in US/EU, Meld globally) when enabled, otherwise MoonPay.
 *
 * This avoids trapping US Windows/Chrome users in an iPhone-only QR code and
 * avoids sending Android web browsers to Coinbase's WebView-only Google Pay.
 */
export function chooseDefaultOnrampProvider({
  defaultProvider,
  isUS,
  hasNativeApplePay,
  isAndroid,
  isInAppBrowser,
  cardOnrampEnabled = true,
}: OnrampRoutingContext): OnrampProvider {
  if (defaultProvider) return defaultProvider
  if (isUS && hasNativeApplePay && !isAndroid && !isInAppBrowser) {
    return 'coinbase'
  }
  return cardOnrampEnabled ? 'card' : 'moonpay'
}

/**
 * Order provider tabs with the recommended option first so every user —
 * including US desktop and Android visitors — can switch with one click.
 */
export function orderedOnrampProviders(
  ctx: Omit<OnrampRoutingContext, 'defaultProvider'>
): OnrampProvider[] {
  const preferred = chooseDefaultOnrampProvider(ctx)
  const base: OnrampProvider[] =
    ctx.cardOnrampEnabled === false ? ['moonpay', 'coinbase'] : ['card', 'moonpay', 'coinbase']
  return [preferred, ...base.filter((p) => p !== preferred)]
}

/** True only in Safari/WebKit where the native Apple Pay payment sheet works. */
export function detectNativeApplePay(): boolean {
  return typeof window !== 'undefined' && !!(window as any).ApplePaySession
}

/** True for Android devices (where Coinbase Headless Google Pay is WebView-only). */
export function detectAndroidDevice(): boolean {
  return typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent || '')
}
