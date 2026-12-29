import { useCallback } from 'react'
import useSWR from 'swr'
import type { ThirdwebClient } from 'thirdweb'
import type { Chain } from 'thirdweb/chains'
import { getWalletBalance } from 'thirdweb/wallets'

type UseWalletBalanceOptions = {
  client: ThirdwebClient
  chain: Chain | undefined
  address: string | undefined
  /** Leave out for the chain's native token. */
  tokenAddress?: string
}

/**
 * thirdweb's `useWalletBalance`, without its provider: that comes with Privy, and pages
 * can't rely on it having loaded.
 */
export function useWalletBalance({
  client,
  chain,
  address,
  tokenAddress,
}: UseWalletBalanceOptions) {
  const { data, isLoading, mutate } = useSWR(
    chain && address ? ['walletBalance', chain.id, address, tokenAddress] : null,
    () => getWalletBalance({ client, chain: chain!, address: address!, tokenAddress }),
    // A balance is good for a minute unless a caller asks again.
    { dedupingInterval: 60_000, errorRetryCount: 3 }
  )
  /** Asks the chain again and returns the new balance, or the last one if that fails. */
  const refetch = useCallback(async () => ({ data: await mutate() }), [mutate])

  return { data, isLoading, refetch }
}
