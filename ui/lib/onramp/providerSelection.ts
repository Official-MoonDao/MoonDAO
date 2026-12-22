export type OnrampProvider = 'card' | 'moonpay' | 'coinbase'

export interface OnrampRoutingContext {
  defaultProvider?: OnrampProvider
  isUS: boolean
  hasNativeApplePay: boolean
  isAndroid: boolean
  isInAppBrowser: boolean
  /** True when the Privy Card onramp (Stripe US/EU + Meld global) is available. */
  cardOnrampEnabled?: boolean
  /** True when Coinbase can show an iPhone QR code for this purchase (see canPayWithApplePayQr). */
  applePayQr?: boolean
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
 * - US buyers on a computer without Apple Pay -> Coinbase Apple Pay by QR code,
 *   for the same reason. It needs an iPhone, so the panel offers Card up front.
 * - Purchases that qualify for MoonPay Express Checkout -> MoonPay, because the
 *   Privy Card onramp can ask the same buyer for an SSN and ID.
 * - Everyone else (US desktop above the guest limit, US Android web, US in-app
 *   browsers, EU, UK, Canada, Rest of World) -> Privy Card onramp (Stripe in
 *   US/EU, Meld globally) when enabled, otherwise MoonPay.
 *
 * This avoids sending Android web browsers to Coinbase's WebView-only Google Pay.
 */
export function chooseDefaultOnrampProvider({
  defaultProvider,
  isUS,
  hasNativeApplePay,
  isAndroid,
  isInAppBrowser,
  cardOnrampEnabled = true,
  applePayQr = false,
  moonPayExpress = false,
}: OnrampRoutingContext): OnrampProvider {
  if (defaultProvider) return defaultProvider
  if (isUS && hasNativeApplePay && !isAndroid && !isInAppBrowser) {
    return 'coinbase'
  }
  if (applePayQr) return 'coinbase'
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

/** Coinbase's weekly limit for a new guest checkout buyer. */
export const COINBASE_GUEST_MAX_USD = 500

/**
 * True when Coinbase guest checkout can show a QR code to scan with an iPhone:
 * US buyers on a computer whose browser has no Apple Pay sheet. It needs no
 * Coinbase account, and no SSN to start. A fixed purchase with an unknown price
 * counts as over the limit. Set `openAmount` when the buyer types the amount.
 */
export function canPayWithApplePayQr({
  isUS,
  hasNativeApplePay,
  isMobile,
  isInAppBrowser,
  usdAmount,
  openAmount = false,
}: {
  isUS: boolean
  hasNativeApplePay: boolean
  isMobile: boolean
  isInAppBrowser: boolean
  usdAmount?: number
  openAmount?: boolean
}): boolean {
  if (!openAmount && !(usdAmount !== undefined && usdAmount <= COINBASE_GUEST_MAX_USD)) return false
  return isUS && !hasNativeApplePay && !isMobile && !isInAppBrowser
}
