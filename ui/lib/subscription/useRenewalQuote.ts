import { useEffect, useState } from 'react'

/** What a renewal costs for one number of years. */
export type RenewalQuote = {
  /** Goes to the treasury. */
  treasury: bigint
  /** Leaves the wallet. For Citizens, what is not for the treasury buys MOONEY. */
  total: bigint
  /** Set when one of these years is at the price from before it went up: what the others cost. */
  laterYear?: bigint
}

/**
 * Reads the price for `key`, which names the wallet and the number of years.
 * Until that read has answered there is no price, not the one for the years
 * chosen before: the contract keeps whatever is overpaid.
 */
export function useRenewalQuote(key: string | null, read: () => Promise<RenewalQuote>) {
  const [attempt, setAttempt] = useState(0)
  const [answer, setAnswer] = useState<{ key: string; quote: RenewalQuote | null } | null>(null)

  useEffect(() => {
    if (key === null) return
    let cancelled = false
    setAnswer(null)
    read()
      .then((quote) => {
        if (!cancelled) setAnswer({ key, quote })
      })
      .catch((err) => {
        console.error('Could not read the renewal price', err)
        if (!cancelled) setAnswer({ key, quote: null })
      })
    return () => {
      cancelled = true
    }
    // `read` is a new function on every render. `key` says when its answer changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt])

  // State set by the effect lags one render behind `key`, so compare them here.
  const current = key !== null && answer?.key === key ? answer : null
  return {
    quote: current?.quote ?? null,
    isLoading: key !== null && current === null,
    failed: current !== null && current.quote === null,
    retry: () => setAttempt((n) => n + 1),
    /** Shows a price that was read again for the same key. */
    replace: (quote: RenewalQuote) => {
      if (key !== null) setAnswer({ key, quote })
    },
  }
}
