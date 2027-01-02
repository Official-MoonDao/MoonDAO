import { DEFAULT_CHAIN_V5 } from 'const/config'
import { fetchTrialReferrer } from '@/lib/citizen/referralClient'
import {
  citizenCheckoutRenewParams,
  quoteMinMooneyOut,
  renewalPaysReferrer,
  type ResolvedCitizenCheckout,
} from '@/lib/subscription/citizenCheckout'
import { renewalDurationSeconds } from '@/lib/subscription/renewSubscription'
import type { RenewalQuote } from '@/lib/subscription/useRenewalQuote'

/**
 * Whoever's link started this citizenship, when the checkout would pay them for
 * this renewal. Never throws: the server settles the reward if this misses it.
 */
async function renewalReferrer(
  checkout: ResolvedCitizenCheckout,
  tokenId: string
): Promise<string | null> {
  try {
    return (await renewalPaysReferrer(checkout, tokenId)) ? await fetchTrialReferrer(tokenId) : null
  } catch (err) {
    console.error('Could not look up who referred this citizen', err)
    return null
  }
}

/** The renewal to send to the open checkout, for the price that was shown. */
export async function citizenRenewalCall(
  checkout: ResolvedCitizenCheckout,
  { tokenId, years, quote }: { tokenId: string | number; years: number; quote: RenewalQuote }
) {
  const [minMooneyOut, referrer] = await Promise.all([
    quoteMinMooneyOut(DEFAULT_CHAIN_V5, checkout, quote.total - quote.treasury),
    renewalReferrer(checkout, String(tokenId)),
  ])
  return {
    contract: checkout.contract,
    method: 'renew' as string,
    params: citizenCheckoutRenewParams(
      checkout,
      tokenId,
      renewalDurationSeconds(years),
      minMooneyOut,
      referrer
    ),
    value: quote.total,
  }
}
