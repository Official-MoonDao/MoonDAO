import { useContext, useEffect, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import { useCitizenCheckoutLive, usePublicYearEth } from '@/lib/subscription/citizenCheckout'
import {
  displayedYearUsd,
  FALLBACK_CITIZEN_YEAR_USD,
  formatYearlyUsd,
} from '@/lib/subscription/publicYearPrice'

/** The server's reading of the contract price and the ETH quote. Null where a read failed. */
export type CitizenYearQuote = {
  yearEth: number | null
  yearUsd: number | null
  /** The part of the price that buys MOONEY for the new citizen, from 0 to 1. */
  mooneyShare: number | null
}

/**
 * Everything the page's CTAs need: one yearly price (server quote first, live
 * quote once it lands) and a destination that sends existing citizens to their
 * dashboard instead of the checkout.
 */
export default function useCitizenOffer(serverYearUsd: number, serverQuote?: CitizenYearQuote) {
  const { citizen } = useContext(CitizenContext)
  const priceEth = usePublicYearEth('citizen')
  const cardCheckoutLive = useCitizenCheckoutLive()
  // useETHPrice can start from a price cached in the browser, so the server's ETH
  // amount waits for mount to keep the first render identical to the HTML.
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const liveEth = priceEth != null && priceEth > 0 ? priceEth : null
  const yearEth = liveEth ?? serverQuote?.yearEth ?? null
  const { data: liveUsd } = useETHPrice(liveEth ?? (mounted ? yearEth ?? 0 : 0), 'ETH_TO_USD')
  const yearUsd = displayedYearUsd(liveUsd, serverYearUsd, FALLBACK_CITIZEN_YEAR_USD)
  const quotedUsd = liveUsd > 0 ? Math.round(liveUsd) : serverQuote?.yearUsd ?? null
  const isCitizen = !!citizen

  return {
    isCitizen,
    ctaHref: isCitizen ? '/dashboard' : '/citizen',
    ctaLabel: isCitizen ? 'Go to Your Dashboard' : 'Become a Citizen',
    yearUsd,
    /** Citizenship is priced in ETH, so this is the fixed figure. */
    yearEthLabel: yearEth ? `${Number(yearEth.toFixed(4))} ETH` : null,
    /** Today's dollar value, or null when nothing real is available to quote. */
    quotedUsd,
    /** How much of `quotedUsd` comes back as MOONEY, or null when it can't be worked out. */
    mooneyUsd: Math.round((quotedUsd ?? 0) * (serverQuote?.mooneyShare ?? 0)) || null,
    yearLabel: formatYearlyUsd(yearUsd, FALLBACK_CITIZEN_YEAR_USD),
    perMonthUsd: Math.max(1, Math.round(yearUsd / 12)),
    cardCheckoutLive,
  }
}

export type CitizenOffer = ReturnType<typeof useCitizenOffer>
