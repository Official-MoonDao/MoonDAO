import { startTransition, useEffect, useState, type ReactNode } from 'react'
import { subscribeToWallet } from './walletStore'
import {
  AccountState,
  ActiveChainState,
  ActiveWalletState,
  CHECKING,
  currentWalletView,
  PrivyState,
  WalletsState,
} from './walletView'

/**
 * Gives every page the visitor's sign-in and wallet, whether or not the wallet code is
 * running. It never wraps or replaces `children`, so a page keeps its state when that
 * code arrives.
 */
export function WalletStateProvider({ children }: { children: ReactNode }) {
  // Matches the server's HTML. The browser's answer follows once the page has hydrated.
  const [view, setView] = useState(CHECKING)

  useEffect(() => {
    const sync = () => setView(currentWalletView())
    // Not urgent, for the same reason as in WalletProvider: the page may be hydrating.
    startTransition(sync)
    return subscribeToWallet(sync)
  }, [])

  return (
    <PrivyState.Provider value={view.privy}>
      <WalletsState.Provider value={view.wallets}>
        <ActiveWalletState.Provider value={view.activeWallet}>
          <ActiveChainState.Provider value={view.activeChain}>
            <AccountState.Provider value={view.account}>{children}</AccountState.Provider>
          </ActiveChainState.Provider>
        </ActiveWalletState.Provider>
      </WalletsState.Provider>
    </PrivyState.Provider>
  )
}
