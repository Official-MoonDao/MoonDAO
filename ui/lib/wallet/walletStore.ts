import type { ConnectedWallet, PrivyInterface } from '@privy-io/react-auth'
import type { Chain } from 'thirdweb/chains'
import type { Account, Wallet } from 'thirdweb/wallets'

/** What the wallet code reports once it is running. Published by `WalletBridge`. */
export type LiveWallet = {
  privy: PrivyInterface
  wallets: { wallets: ConnectedWallet[]; ready: boolean }
  account: Account | undefined
  activeWallet: Wallet | undefined
  activeChain: Chain | undefined
  disconnect: (wallet: Wallet) => void
  getAccessToken: () => Promise<string | null>
}

export type WalletPhase =
  /** Not known yet, or a saved sign-in is being restored. Nothing is ready. */
  | 'checking'
  /** No saved sign-in, so the visitor is signed out without asking Privy. */
  | 'signed-out'

type Store = { phase: WalletPhase; live: LiveWallet | undefined }

let store: Store = { phase: 'checking', live: undefined }
const listeners = new Set<() => void>()

/** Has everyone waiting on the wallet look again. */
export function notifyWallet() {
  listeners.forEach((listener) => listener())
}

function update(next: Store) {
  store = next
  notifyWallet()
}

export function getWalletStore(): Store {
  return store
}

export function subscribeToWallet(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function publishWallet(live: LiveWallet | undefined) {
  update({ ...store, live })
}

export function setWalletPhase(phase: WalletPhase) {
  if (store.phase !== phase) update({ ...store, phase })
}

/**
 * The live wallet, once pages may see it. A visitor already shown as signed out stays
 * that way until Privy is ready, so starting it doesn't flash the page back to loading.
 */
export function visibleWallet({ phase, live }: Store): LiveWallet | undefined {
  if (!live) return undefined
  return phase === 'signed-out' && !live.privy.ready ? undefined : live
}

/** Resolves with the live wallet as soon as it satisfies `test`. */
export function waitForWallet(test: (live: LiveWallet) => boolean): {
  promise: Promise<LiveWallet>
  cancel: (reason: unknown) => void
} {
  let cancel: (reason: unknown) => void = () => {}
  const promise = new Promise<LiveWallet>((resolve, reject) => {
    const check = () => {
      if (!store.live || !test(store.live)) return false
      unsubscribe()
      resolve(store.live)
      return true
    }
    const unsubscribe = subscribeToWallet(check)
    cancel = (reason) => {
      unsubscribe()
      reject(reason)
    }
    check()
  })
  return { promise, cancel }
}
