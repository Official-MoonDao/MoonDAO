export type OnrampProvider = 'card' | 'moonpay' | 'coinbase'

export interface OnrampRoutingContext {
  defaultProvider?: OnrampProvider
  isUS: boolean
  hasNativeApplePay: boolean
  isAndroid: boolean
  isInAppBrowser: boolean
  /** True when the Privy Card onramp (Stripe US/EU + Meld global) is available. */
  cardOnrampEnabled?: boolean
  /** True when this purchase qualifies for MoonPay Express Checkout (no SSN or ID upload). */
  moonPayExpress?: boolean
}

/**
 * Pick the lowest-friction default fiat provider for the visitor's region and
 * browser capabilities:
 *
 * - Explicit caller override always wins (e.g. DePrize pins MoonPay).
 * - US + native Apple Pay (iOS/macOS Safari) -> Coinbase Headless Apple Pay
 *   when not inside a social in-app browser. Guest checkout there needs no SSN
 *   to start, and iCloud Private Relay breaks MoonPay's IP matching in Safari.
 * - Purchases that qualify for MoonPay Express Checkout -> MoonPay, because the
 *   Privy Card onramp can ask the same buyer for an SSN and ID.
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
  moonPayExpress = false,
}: OnrampRoutingContext): OnrampProvider {
  if (defaultProvider) return defaultProvider
  if (isUS && hasNativeApplePay && !isAndroid && !isInAppBrowser) {
    return 'coinbase'
  }
  if (moonPayExpress) return 'moonpay'
  return cardOnrampEnabled ? 'card' : 'moonpay'
}

/**
 * Order provider tabs with the recommended option first so every user —
 * including US desktop and Android visitors — can switch with one click.
 */
export function orderedOnrampProviders(ctx: OnrampRoutingContext): OnrampProvider[] {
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

export interface MobileDeviceNavigator {
  userAgent?: string
  platform?: string
  maxTouchPoints?: number
}

/** True for phones and tablets, which can't scan a QR code on their own screen. */
export function detectMobileDevice(nav?: MobileDeviceNavigator): boolean {
  const target = nav ?? (typeof navigator !== 'undefined' ? navigator : undefined)
  if (!target) return false
  const ua = target.userAgent || ''
  const platform = target.platform || ''
  if (/Android|iPhone|iPad|iPod|CriOS|FxiOS|EdgiOS/i.test(ua)) return true
  if (/iPhone|iPad|iPod/i.test(platform)) return true
  const isDesktopClassApple = /Macintosh/i.test(ua) || platform === 'MacIntel'
  return isDesktopClassApple && (target.maxTouchPoints ?? 0) > 1
}

/**
 * True when Coinbase guest checkout shows a QR code to scan with an iPhone:
 * US buyers on a computer whose browser has no Apple Pay sheet. It needs no
 * Coinbase account, and no SSN to start.
 */
export function canPayWithApplePayQr({
  isUS,
  hasNativeApplePay,
  isMobile,
  isInAppBrowser,
}: {
  isUS: boolean
  hasNativeApplePay: boolean
  isMobile: boolean
  isInAppBrowser: boolean
}): boolean {
  return isUS && !hasNativeApplePay && !isMobile && !isInAppBrowser
}
