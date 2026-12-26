import { useEffect, useState } from 'react'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import { usePublicYearEth } from '@/lib/subscription/citizenCheckout'
import { yearPriceLabel, type YearQuote } from '@/lib/subscription/publicYearPrice'

/**
 * The yearly price to show: the contract's ETH amount and its dollar value now.
 * Starts from the server's reading and moves to the live one. Either part is null
 * when it could not be read, so a page never states a price nobody quoted.
 */
export default function useYearQuote(kind: 'citizen' | 'team', serverQuote?: YearQuote) {
  const livePriceEth = usePublicYearEth(kind)
  // useETHPrice can start from a price cached in the browser, so the server's ETH
  // amount waits for mount to keep the first render identical to the HTML.
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const liveEth = livePriceEth != null && livePriceEth > 0 ? livePriceEth : null
  const yearEth = liveEth ?? serverQuote?.yearEth ?? null
  const { data: liveUsd } = useETHPrice(liveEth ?? (mounted ? yearEth ?? 0 : 0), 'ETH_TO_USD')
  const yearUsd = Math.round(liveUsd) > 0 ? Math.round(liveUsd) : serverQuote?.yearUsd ?? null

  return { yearEth, yearUsd, label: yearPriceLabel({ yearEth, yearUsd }) }
}
