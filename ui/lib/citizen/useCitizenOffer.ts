import { useContext } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { useCitizenMooneyShare } from '@/lib/subscription/citizenCheckout'
import type { YearQuote } from '@/lib/subscription/publicYearPrice'
import useYearQuote from '@/lib/subscription/useYearQuote'

/** The server's reading of the contract price and the ETH quote. Null where a read failed. */
export type CitizenYearQuote = YearQuote & {
  /** The part of the price that buys MOONEY for the new citizen, from 0 to 1. */
  mooneyShare?: number | null
}

/**
 * Everything the page's CTAs need: one yearly price (server quote first, live
 * quote once it lands) and a destination that sends existing citizens to their
 * dashboard instead of the checkout.
 */
export default function useCitizenOffer(serverQuote?: CitizenYearQuote) {
  const { citizen } = useContext(CitizenContext)
  const quote = useYearQuote('citizen', serverQuote)
  const liveMooneyShare = useCitizenMooneyShare()
  const mooneyShare = liveMooneyShare ?? serverQuote?.mooneyShare ?? null
  const isCitizen = !!citizen

  return {
    isCitizen,
    ctaHref: isCitizen ? '/dashboard' : '/citizen',
    ctaLabel: isCitizen ? 'Go to Your Dashboard' : 'Become a Citizen',
    /** Citizenship is priced in ETH, so this is the fixed figure. */
    yearEthLabel: quote.yearEth ? `${Number(quote.yearEth.toFixed(4))} ETH` : null,
    /** Today's dollar value, or null when nothing real is available to quote. */
    quotedUsd: quote.yearUsd,
    /** How much of the price buys MOONEY, from 0 to 1, or null when it can't be worked out. */
    mooneyShare,
    /** The same in dollars. */
    mooneyUsd: Math.round((quote.yearUsd ?? 0) * (mooneyShare ?? 0)) || null,
    yearLabel: quote.label,
    perMonthUsd: quote.yearUsd ? Math.max(1, Math.round(quote.yearUsd / 12)) : null,
    cardCheckoutLive: liveMooneyShare !== null,
  }
}

export type CitizenOffer = ReturnType<typeof useCitizenOffer>
