import { useCallback, useEffect, useState } from 'react'
import { toEther } from 'thirdweb'
import { fetchReferralOverview, type ReferralOverview } from '@/lib/citizen/referralClient'
import useETHPrice from '@/lib/etherscan/useETHPrice'

/** What the signed-in citizen's link has done, with amounts in US dollars. */
export default function useReferralOverview() {
  const [overview, setOverview] = useState<ReferralOverview | null>(null)
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  const { data: ethPrice } = useETHPrice(1, 'ETH_TO_USD')

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    fetchReferralOverview()
      .then((next) => {
        if (!cancelled) setOverview(next)
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  function toUsd(wei: string | null | undefined): string | null {
    if (!wei || !ethPrice) return null
    return `$${Math.round(Number(toEther(BigInt(wei))) * ethPrice).toLocaleString('en-US')}`
  }

  return { overview, loading, reload, toUsd, reward: toUsd(overview?.rewardWei) }
}
