import { useWallets } from '@privy-io/react-auth'
import { useContext, useEffect, useState, useCallback } from 'react'
import { loadWalletAdapter } from '@/lib/privy/loadWalletAdapter'
import PrivyWalletContext from '@/lib/privy/privy-wallet-context'
import { getChainById } from '@/lib/thirdweb/chain'
import { Chain } from '@/lib/rpc/chains'

export type NativeBalanceSnapshot = {
  wei: bigint
  eth: number
  chain: Chain | undefined
}

export function useNativeBalance() {
  const { selectedWallet } = useContext(PrivyWalletContext)
  const { wallets } = useWallets()
  const [nativeBalance, setNativeBalance] = useState<number | undefined>()
  /** Exact on-chain wei; prefer for comparisons. `nativeBalance` may lose precision as number ETH. */
  const [nativeBalanceWei, setNativeBalanceWei] = useState<bigint | undefined>()
  const [walletChain, setWalletChain] = useState<Chain | undefined>()

  const fetchNativeBalance = useCallback(async (): Promise<NativeBalanceSnapshot | undefined> => {
    const wallet = wallets[selectedWallet]
    if (!wallet) {
      // Clear stale data when wallet is disconnected
      setWalletChain(undefined)
      setNativeBalance(undefined)
      setNativeBalanceWei(undefined)
      return undefined
    }

    // IMPORTANT: Do NOT auto-switch chains here!
    // This hook runs in the background (every 5 seconds) and is used across the app.
    // Auto-switching chains in a background hook causes race conditions:
    // 1. Single-tab: The wallets array updates trigger repeated effect runs
    // 2. Multi-tab: Different tabs with different selectedChain values fight over the wallet's chain
    // 
    // Chain switching should ONLY happen in response to explicit user actions
    // (e.g., clicking a "Switch Network" button), not automatically.
    //
    // This hook simply fetches the balance from whatever chain the wallet is currently on.

    try {
      // Extract the wallet's current chain ID
      const walletChainId = wallet.chainId ? +wallet.chainId.split(':')[1] : null
      const chain = walletChainId ? getChainById(walletChainId) : undefined

      // Fetch balance - do all async operations before updating state
      const { getWalletEthersProvider } = await loadWalletAdapter()
      const provider = await getWalletEthersProvider(wallet)
      const balance = await provider.getBalance(wallet.address)
      const wei = BigInt(balance.toString())
      const balanceEth = Number(wei) / 10 ** 18
      const balanceNumber = Number(balanceEth.toFixed(7))

      // Only update state after all operations succeed to ensure atomicity
      // This prevents mismatches where walletChain shows "MATIC" but nativeBalance
      // contains a stale ETH value from a previous fetch
      setWalletChain(chain)
      setNativeBalanceWei(wei)
      setNativeBalance(balanceNumber)
      return { wei, eth: balanceNumber, chain }
    } catch (error: any) {
      console.warn('Failed to fetch native balance:', error.message)
      // Don't update state on error - keep previous consistent values
      return undefined
    }
  }, [wallets, selectedWallet])

  const getNativeBalance = useCallback(async () => {
    await fetchNativeBalance()
  }, [fetchNativeBalance])

  useEffect(() => {
    // Poll at a relaxed cadence and skip entirely while the tab is hidden.
    // Anything that needs an immediate value after a transaction should call
    // the returned `refetch` instead of relying on the poll.
    const interval = setInterval(() => {
      if (document.hidden) return
      getNativeBalance()
    }, 20000)

    // Refresh as soon as the user returns to the tab
    const handleVisibility = () => {
      if (!document.hidden) getNativeBalance()
    }
    document.addEventListener('visibilitychange', handleVisibility)

    getNativeBalance()
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [getNativeBalance])

  return {
    nativeBalance,
    nativeBalanceWei,
    walletChain,
    refetch: getNativeBalance,
    fetchFreshBalance: fetchNativeBalance,
  }
}
