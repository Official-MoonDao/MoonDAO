import { useCallback, useEffect, useState } from 'react'

// MoonDAO Multsig Wallet address.
const MULTISIG_ADDRESS = '0xce4a1E86a5c47CD677338f53DA22A91d85cab2c9'
const ETHERSCAN_API_BASE = 'https://api.etherscan.io/v2/api'

/** One page of the wallet's token transfers. The last page that loaded stays up meanwhile. */
export function useTransactions(page: number) {
  const [transactions, setTransactions] = useState<any>()
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [error, setError] = useState<any>()
  const [tries, setTries] = useState(0)

  useEffect(() => {
    const url =
      ETHERSCAN_API_BASE +
      `?module=account&action=tokentx&address=${MULTISIG_ADDRESS}` +
      `&page=${page}` +
      `&offset=10` +
      `&sort=desc` +
      `&chainId=1` +
      `&apikey=${process.env.NEXT_PUBLIC_ETHERSCAN_API_KEY}`
    let stale = false
    setIsLoading(true)
    setError(undefined)
    fetch(url)
      .then((res) => res.json())
      .then((result) => {
        if (stale) return
        if (result.status === '0' && result.message !== 'No transactions found') {
          throw Error(result.result)
        }
        setTransactions(result.result)
      })
      .catch((err) => !stale && setError(err))
      .finally(() => !stale && setIsLoading(false))
    return () => {
      stale = true
    }
  }, [page, tries])

  const retry = useCallback(() => setTries((n) => n + 1), [])
  return { transactions, isLoading, error, retry }
}
