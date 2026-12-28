import type SafeApiKit from '@safe-global/api-kit'
import { useMemo } from 'react'
import { Chain } from 'thirdweb'

export type LazySafeApiKit = Pick<
  SafeApiKit,
  'getPendingTransactions' | 'getTransaction' | 'proposeTransaction' | 'confirmTransaction'
>

/**
 * Safe Transaction Service client. The SDK bundles its own viem and the full Safe
 * deployment tables, so it is downloaded on the first request instead of with the page.
 */
export default function useSafeApiKit(selectedChain: Chain): LazySafeApiKit {
  const chainId = selectedChain?.id
  return useMemo(() => {
    let kit: Promise<SafeApiKit> | undefined
    const load = () => {
      kit ??= import('@safe-global/api-kit')
        .then(
          ({ default: ApiKit }) =>
            new ApiKit({
              chainId: BigInt(chainId),
              // api-kit builds some URLs with `new URL()`, so the base must be absolute.
              txServiceUrl: `${window.location.origin}/api/safe/${chainId}`,
            })
        )
        .catch((err) => {
          // Let the next call retry after a dropped chunk request.
          kit = undefined
          throw err
        })
      return kit
    }
    return {
      getPendingTransactions: async (...args) => (await load()).getPendingTransactions(...args),
      getTransaction: async (...args) => (await load()).getTransaction(...args),
      proposeTransaction: async (...args) => (await load()).proposeTransaction(...args),
      confirmTransaction: async (...args) => (await load()).confirmTransaction(...args),
    }
  }, [chainId])
}
