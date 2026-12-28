import { COINBASE_GUEST_MAX_USD, type OnrampProvider } from '@/lib/onramp/providerSelection'

export type PaymentOptionId = OnrampProvider | 'coinbase-account'

export interface PaymentOption {
  id: PaymentOptionId
  provider: OnrampProvider
  /** What the buyer recognises, for example "Apple Pay". */
  label: string
  /** The company behind it. */
  brand: string
  note?: string
}

export interface PaymentOptionsContext {
  /** Provider order from `orderedOnrampProviders`. */
  order: OnrampProvider[]
  isUS: boolean
  hasNativeApplePay: boolean
  isAndroid: boolean
  isMobile: boolean
  isInAppBrowser: boolean
  moonPayExpress: boolean
}

/**
 * Coinbase takes Apple Pay from US buyers only, either on this device or by a
 * code scanned with an iPhone. A phone can't scan its own screen.
 */
function canOfferApplePay(ctx: PaymentOptionsContext): boolean {
  if (!ctx.isUS || ctx.isAndroid || ctx.isInAppBrowser) return false
  return ctx.hasNativeApplePay || !ctx.isMobile
}

/** Turn the provider order into rows a buyer can read. */
export function paymentOptions(ctx: PaymentOptionsContext): PaymentOption[] {
  return ctx.order.flatMap((provider): PaymentOption[] => {
    if (provider === 'card') {
      return [
        {
          id: 'card',
          provider,
          label: ctx.isAndroid ? 'Google Pay or card' : 'Card',
          brand: 'Privy',
          note: ctx.isAndroid ? undefined : 'Credit or debit',
        },
      ]
    }
    if (provider === 'moonpay') {
      return [
        {
          id: 'moonpay',
          provider,
          label: 'Bank transfer or debit card',
          brand: 'MoonPay',
          note: ctx.moonPayExpress ? 'No SSN or ID upload for debit cards' : undefined,
        },
      ]
    }

    const account: PaymentOption = {
      id: 'coinbase-account',
      provider,
      label: 'Coinbase account',
      brand: 'Coinbase',
      note: 'If you already have one',
    }
    if (!canOfferApplePay(ctx)) return [account]
    return [
      {
        id: 'coinbase',
        provider,
        label: 'Apple Pay',
        brand: 'Coinbase',
        note: ctx.hasNativeApplePay
          ? undefined
          : `Scan a code with your iPhone. Up to $${COINBASE_GUEST_MAX_USD} a week for new buyers`,
      },
      account,
    ]
  })
}
