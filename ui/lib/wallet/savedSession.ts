/** Privy saves these when someone signs in, and removes them when they sign out. */
const SESSION_KEYS = ['privy:token', 'privy:refresh_token', 'privy:pat']
const SESSION_COOKIE = 'privy-session'
/** Added to the address when Google, or a wallet's own app, sends someone back here. */
const RETURN_PARAMS = ['privy_oauth_code', 'privy_oauth_state', 'privy_connector']

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

/** Wallets linked to this browser earlier, other than the ones Privy makes itself. */
function hasLinkedWallet(): boolean {
  try {
    const connections = JSON.parse(read('privy:connections') ?? '[]')
    return (
      Array.isArray(connections) &&
      connections.some((connection) => connection?.connectorType !== 'embedded')
    )
  } catch {
    return false
  }
}

/**
 * Whether Privy has anything to restore in this browser. When it doesn't, the visitor is
 * signed out, and none of the wallet code is needed to know it.
 */
export function hasSavedSession(): boolean {
  if (typeof window === 'undefined') return false
  const params = new URLSearchParams(window.location.search)
  return (
    SESSION_KEYS.some((key) => !!read(key)) ||
    document.cookie.split('; ').some((cookie) => cookie.startsWith(`${SESSION_COOKIE}=`)) ||
    RETURN_PARAMS.some((param) => params.has(param)) ||
    hasLinkedWallet()
  )
}

type Provider = { request?: (args: { method: string }) => Promise<unknown> }

/**
 * Calls `onFound` if a wallet extension already lets this site see its account. Privy
 * lists such a wallet even for someone signed out. `eth_accounts` never opens a prompt.
 */
export function watchForConnectedExtension(onFound: () => void): () => void {
  const checked = new Set<Provider>()
  let stopped = false

  const check = async (provider?: Provider) => {
    if (!provider?.request || checked.has(provider)) return
    checked.add(provider)
    try {
      const accounts = await provider.request({ method: 'eth_accounts' })
      if (!stopped && Array.isArray(accounts) && accounts.length > 0) onFound()
    } catch {
      // A locked or broken extension has nothing to show.
    }
  }

  const onAnnounce = (event: Event) =>
    void check((event as CustomEvent<{ provider?: Provider }>).detail?.provider)
  window.addEventListener('eip6963:announceProvider', onAnnounce)
  window.dispatchEvent(new Event('eip6963:requestProvider'))
  void check((window as { ethereum?: Provider }).ethereum)

  return () => {
    stopped = true
    window.removeEventListener('eip6963:announceProvider', onAnnounce)
  }
}
