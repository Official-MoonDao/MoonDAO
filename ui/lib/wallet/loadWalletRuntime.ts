import type { ComponentType } from 'react'
import { getWalletStore, waitForWallet, type LiveWallet } from './walletStore'

export type WalletRuntimeProps = { selectedChain: any }

let component: ComponentType<WalletRuntimeProps> | undefined
let loading: Promise<void> | undefined
const listeners = new Set<() => void>()

export function getWalletRuntime() {
  return component
}

export function subscribeToWalletRuntime(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Downloads and starts Privy and thirdweb. Safe to call as often as you like. */
export function startWalletRuntime(): Promise<void> {
  if (getWalletStore().live) return Promise.resolve()
  if (!loading) {
    const load = () => import('@/components/wallet/WalletRuntime')
    loading = load()
      // One more try before giving up: a dropped request shouldn't block signing in.
      .catch(load)
      .then((mod) => {
        component = mod.default
        listeners.forEach((listener) => listener())
      })
    loading.catch(() => {
      loading = undefined
    })
  }
  return loading
}

/** For a sign-in button being pointed at or tapped: saves the wait after the click. */
export function warmUpWallet() {
  startWalletRuntime().catch(() => {})
}

export function isWalletRuntimeStarted(): boolean {
  return !!loading || !!getWalletStore().live
}

/** After this long, tell the visitor rather than leave a button spinning. */
const GIVE_UP_AFTER_MS = 20_000

/**
 * Starts the wallet code if needed and resolves once it satisfies `test`. Rejects if the
 * code can't be downloaded, or Privy can't be reached.
 */
export async function whenWallet(test: (live: LiveWallet) => boolean): Promise<LiveWallet> {
  const { promise, cancel } = waitForWallet(test)
  const timer = setTimeout(() => cancel(new Error('Privy did not respond')), GIVE_UP_AFTER_MS)
  startWalletRuntime().catch(cancel)
  return promise.finally(() => clearTimeout(timer))
}
