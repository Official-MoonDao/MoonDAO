import { referralToken, referrerFromToken } from '@/lib/citizen/referralTrial'
import type { CitizenOffer } from '@/lib/citizen/useCitizenOffer'

/**
 * A free month needs a Citizen's invite. Set NEXT_PUBLIC_FREE_MONTH_REFERRER to a
 * Citizen's wallet and the homepage hands every visitor that invite. That wallet
 * then earns the referral reward when one of them pays for a year. Unset, the
 * homepage tells visitors to ask a Citizen instead.
 */
export function freeMonthHref(
  referrer: string | undefined = process.env.NEXT_PUBLIC_FREE_MONTH_REFERRER
): string | null {
  const token = referralToken(referrer?.trim() ?? '')
  return referrerFromToken(token) ? `/citizen?invite=${token}` : null
}

export type HomeOffer = CitizenOffer & {
  /** One line about the free month, or null for someone who is already a Citizen. */
  freeMonthNote: string | null
  /** True when the main button starts the free month without a separate invite. */
  freeMonthOpen: boolean
}

export function withFreeMonth(offer: CitizenOffer, href = freeMonthHref()): HomeOffer {
  if (offer.isCitizen) return { ...offer, freeMonthNote: null, freeMonthOpen: false }
  if (!href) {
    return {
      ...offer,
      freeMonthNote: "Your first month is free with a Citizen's invite.",
      freeMonthOpen: false,
    }
  }
  return {
    ...offer,
    ctaHref: href,
    ctaLabel: 'Start Your Free Month',
    freeMonthNote: '30 days free. Nothing to cancel.',
    freeMonthOpen: true,
  }
}
