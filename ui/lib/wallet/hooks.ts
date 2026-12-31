/**
 * Privy's and thirdweb's hooks, for use anywhere in the site. Import them from here and
 * not from `@privy-io/react-auth` or `thirdweb/react`: those add about 350 KB to every
 * page, and most visitors never sign in. Only `WalletBridge` and the wallet runtime use
 * the packages directly.
 */
import type * as Privy from '@privy-io/react-auth'
import type { Wallet } from 'thirdweb/wallets'
import {
  useAccountState,
  useActiveChainState,
  useActiveWalletState,
  usePrivyState,
  useWalletsState,
} from './walletView'
import { usePrivyActions } from './privyActions'
import { getWalletStore } from './walletStore'

export { getAccessToken } from './signedOutPrivy'

type Callbacks<H extends keyof typeof Privy> = Parameters<
  Extract<(typeof Privy)[H], (...args: any) => any>
>[0]

export function usePrivy() {
  return usePrivyState()
}

export function useWallets() {
  return useWalletsState()
}

export function useActiveAccount() {
  return useAccountState()
}

export function useActiveWallet() {
  return useActiveWalletState()
}

export function useActiveWalletChain() {
  return useActiveChainState()
}

const disconnect = (wallet: Wallet) => getWalletStore().live?.disconnect(wallet)
const disconnectResult = { disconnect }

export function useDisconnect() {
  return disconnectResult
}

export function useLogin(callbacks?: Callbacks<'useLogin'>) {
  return usePrivyActions('useLogin', callbacks)
}

export function useLogout(callbacks?: Callbacks<'useLogout'>) {
  return usePrivyActions('useLogout', callbacks)
}

export function useConnectWallet(callbacks?: Callbacks<'useConnectWallet'>) {
  return usePrivyActions('useConnectWallet', callbacks)
}

export function useCreateWallet(callbacks?: Callbacks<'useCreateWallet'>) {
  return usePrivyActions('useCreateWallet', callbacks)
}

export function useSendTransaction(callbacks?: Callbacks<'useSendTransaction'>) {
  return usePrivyActions('useSendTransaction', callbacks)
}

export function useFundWallet(callbacks?: Callbacks<'useFundWallet'>) {
  return usePrivyActions('useFundWallet', callbacks)
}

export function useGuestAccounts() {
  return usePrivyActions('useGuestAccounts')
}

export function useFiatOnramp() {
  return usePrivyActions('useFiatOnramp')
}

export function useAddFunds() {
  return usePrivyActions('useAddFunds')
}

export function useLinkEmail() {
  return usePrivyActions('useLinkEmail')
}

export function useLinkPhone() {
  return usePrivyActions('useLinkPhone')
}

export function useLoginWithSms(callbacks?: Callbacks<'useLoginWithSms'>) {
  return usePrivyActions('useLoginWithSms', callbacks)
}

// These two are for a page whose purpose is signing in, so Privy starts with the page.

export function useLoginWithEmail(callbacks?: Callbacks<'useLoginWithEmail'>) {
  return usePrivyActions('useLoginWithEmail', callbacks, { startOnMount: true })
}

export function useLoginWithOAuth(callbacks?: Callbacks<'useLoginWithOAuth'>) {
  return usePrivyActions('useLoginWithOAuth', callbacks, { startOnMount: true })
}
