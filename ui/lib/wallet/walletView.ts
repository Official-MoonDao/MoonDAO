import { createContext, useContext } from 'react'
import { signedOutPrivy, type SitePrivy } from './signedOutPrivy'
import { getWalletStore, visibleWallet, type LiveWallet } from './walletStore'

/** What pages see of the visitor's sign-in and wallet. */
export type WalletView = { privy: SitePrivy } & Pick<
  LiveWallet,
  'wallets' | 'account' | 'activeWallet' | 'activeChain'
>

export const CHECKING: WalletView = {
  privy: signedOutPrivy(false),
  wallets: { wallets: [], ready: false },
  account: undefined,
  activeWallet: undefined,
  activeChain: undefined,
}

const SIGNED_OUT: WalletView = {
  ...CHECKING,
  privy: signedOutPrivy(true),
  wallets: { wallets: [], ready: true },
}

export function currentWalletView(): WalletView {
  const store = getWalletStore()
  return visibleWallet(store) ?? (store.phase === 'signed-out' ? SIGNED_OUT : CHECKING)
}

// One context each, so a component re-renders only for the part it reads.
export const PrivyState = createContext<SitePrivy>(CHECKING.privy)
export const WalletsState = createContext<WalletView['wallets']>(CHECKING.wallets)
export const AccountState = createContext<WalletView['account']>(undefined)
export const ActiveWalletState = createContext<WalletView['activeWallet']>(undefined)
export const ActiveChainState = createContext<WalletView['activeChain']>(undefined)

export const usePrivyState = () => useContext(PrivyState)
export const useWalletsState = () => useContext(WalletsState)
export const useAccountState = () => useContext(AccountState)
export const useActiveWalletState = () => useContext(ActiveWalletState)
export const useActiveChainState = () => useContext(ActiveChainState)
