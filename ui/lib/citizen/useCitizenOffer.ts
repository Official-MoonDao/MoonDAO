import { useContext, useEffect, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { useCitizenCheckoutLive } from '@/lib/subscription/citizenCheckout'
import {
  displayedYearUsd,
  FALLBACK_CITIZEN_YEAR_USD,
  type YearQuote,
} from '@/lib/subscription/publicYearPrice'
import useYearQuote from '@/lib/subscription/useYearQuote'

/** The server's reading of the contract price and the ETH quote. Null where a read failed. */
export type CitizenYearQuote = { yearEth: number | null; yearUsd: number | null }

/**
 * Everything the page's CTAs need: one yearly price (server quote first, live
 * quote once it lands) and a destination that sends existing citizens to their
 * dashboard instead of the checkout.
 */
export default function useCitizenOffer(serverYearUsd: number, serverQuote?: YearQuote) {
  const { citizen } = useContext(CitizenContext)
  const quote = useYearQuote('citizen', serverQuote)
  const cardCheckoutLive = useCitizenCheckoutLive()
  const isCitizen = !!citizen

  return {
    isCitizen,
    ctaHref: isCitizen ? '/dashboard' : '/citizen',
    ctaLabel: isCitizen ? 'Go to Your Dashboard' : 'Become a Citizen',
    /** Can be a placeholder when nothing was quoted. Show `quotedUsd` instead. */
    yearUsd: displayedYearUsd(quote.yearUsd, serverYearUsd, FALLBACK_CITIZEN_YEAR_USD),
    /** Citizenship is priced in ETH, so this is the fixed figure. */
    yearEthLabel: quote.yearEth ? `${Number(quote.yearEth.toFixed(4))} ETH` : null,
    /** Today's dollar value, or null when nothing real is available to quote. */
    quotedUsd: quote.yearUsd,
    yearLabel: quote.label,
    perMonthUsd: quote.yearUsd ? Math.max(1, Math.round(quote.yearUsd / 12)) : null,
    cardCheckoutLive,
  }
}

export type CitizenOffer = ReturnType<typeof useCitizenOffer>
