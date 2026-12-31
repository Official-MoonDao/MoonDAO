type WalletAdapter = typeof import('./walletAdapter')

let adapter: Promise<WalletAdapter> | undefined

/**
 * The ethers side of a connected wallet, downloaded once. Visitors who never sign in
 * don't need ethers, and it was a sixth of the script on every page.
 */
export function loadWalletAdapter(): Promise<WalletAdapter> {
  if (!adapter) {
    // One more try before giving up: without this the wallet looks connected but can't send.
    const attempt = import('./walletAdapter').catch(() => import('./walletAdapter'))
    adapter = attempt
    attempt.catch(() => {
      adapter = undefined
    })
  }
  return adapter
}
