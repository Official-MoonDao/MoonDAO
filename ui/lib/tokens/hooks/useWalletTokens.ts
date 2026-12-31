import { useMemo } from 'react'
import useSWR from 'swr'

// Custom hook to fetch wallet tokens from our API
export function useWalletTokens(address: string | undefined, chain: string) {
  const apiKey = address
    ? `/api/etherscan/wallet-tokens?address=${address}&chain=${chain}&offset=50`
    : null

  const {
    data,
    error: swrError,
    isLoading,
    mutate,
  } = useSWR(
    apiKey,
    async (url: string) => {
      const response = await fetch(url)
      const data = await response.json()

      if (data.error) {
        throw new Error(data.error)
      }

      return data
    },
    {
      refreshInterval: 60000,
      revalidateOnFocus: false,
    }
  )

  const tokens = useMemo(() => {
    if (!data?.result) return []

    return data.result
      .filter((token: any) => token.TokenBalance && parseFloat(token.TokenBalance) > 0)
      .map((token: any) => ({
        symbol: token.TokenSymbol || 'Unknown',
        name: token.TokenName || 'Unknown Token',
        balance: token.TokenBalance,
        decimals: parseInt(token.TokenDivisor) || 18,
        contractAddress: token.TokenAddress,
        // Format balance to human readable number
        formattedBalance:
          parseFloat(token.TokenBalance) / Math.pow(10, parseInt(token.TokenDivisor) || 18),
      }))
  }, [data])

  const error = useMemo(() => {
    if (swrError) {
      return swrError instanceof Error ? swrError.message : 'Failed to fetch tokens'
    }
    if (data?.error) {
      return data.error
    }
    return null
  }, [swrError, data])

  return { tokens, loading: isLoading, error, refetch: mutate }
}
