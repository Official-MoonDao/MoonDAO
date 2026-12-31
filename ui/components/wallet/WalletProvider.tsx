import { useSession } from 'next-auth/react'
import {
  Component,
  startTransition,
  useEffect,
  useSyncExternalStore,
  type ErrorInfo,
  type ReactNode,
} from 'react'
import { WalletStateProvider } from '@/lib/wallet/WalletStateProvider'
import {
  getWalletRuntime,
  isWalletRuntimeStarted,
  startWalletRuntime,
  subscribeToWalletRuntime,
} from '@/lib/wallet/loadWalletRuntime'
import { hasSavedSession, watchForConnectedExtension } from '@/lib/wallet/savedSession'
import { setWalletPhase } from '@/lib/wallet/walletStore'

const noRuntime = () => undefined

/** Without it, an error in the wallet code would take the whole page down. */
class WalletErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[wallet] stopped', error, info.componentStack)
    // Without a wallet the visitor is signed out, not still loading.
    setWalletPhase('signed-out')
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

function start() {
  startWalletRuntime().catch((err) => {
    console.error('[wallet] could not load', err)
    // Show the page signed out instead of loading forever. Signing in tries again.
    setWalletPhase('signed-out')
  })
}

// Someone already signed in needs this code, so ask for it before the page has hydrated.
if (typeof window !== 'undefined' && hasSavedSession()) start()

/** Downloads the wallet code in the browser's spare time, unless data is short. */
function prefetchWhenIdle(): () => void {
  const connection = (navigator as any).connection
  if (connection?.saveData || /(^|-)[23]g$/.test(connection?.effectiveType ?? '')) return () => {}

  let idle: number | undefined
  const prefetch = () => {
    if (!isWalletRuntimeStarted()) void import('@/lib/wallet/prefetchWalletRuntime').catch(() => {})
  }
  const schedule = () => {
    // Safari has no requestIdleCallback.
    idle = window.requestIdleCallback
      ? window.requestIdleCallback(prefetch)
      : window.setTimeout(prefetch, 2000)
  }
  if (document.readyState === 'complete') schedule()
  else window.addEventListener('load', schedule, { once: true })

  return () => {
    window.removeEventListener('load', schedule)
    if (idle === undefined) return
    if (window.cancelIdleCallback) window.cancelIdleCallback(idle)
    else window.clearTimeout(idle)
  }
}

/**
 * Sign-in and wallets for the whole site. Privy and thirdweb only start for someone who
 * is signed in, has a wallet connected, or asks to sign in. They run beside the page,
 * never around it, so nothing on the page is rebuilt when they arrive.
 */
export default function WalletProvider({
  selectedChain,
  children,
}: {
  selectedChain: any
  children: ReactNode
}) {
  const Runtime = useSyncExternalStore(subscribeToWalletRuntime, getWalletRuntime, noRuntime)
  const { status } = useSession()

  useEffect(() => {
    if (hasSavedSession()) {
      start()
      return
    }
    // Parts of the page may still be hydrating. An urgent update now would make React
    // throw those away and render them again.
    startTransition(() => setWalletPhase('signed-out'))
    const stopWatching = watchForConnectedExtension(start)
    const stopPrefetch = prefetchWhenIdle()
    return () => {
      stopWatching()
      stopPrefetch()
    }
  }, [])

  // The site's own session can outlive Privy's. PrivyThirdwebV5Provider ends it.
  useEffect(() => {
    if (status === 'authenticated') start()
  }, [status])

  return (
    <WalletStateProvider>
      {Runtime ? (
        <WalletErrorBoundary>
          <Runtime selectedChain={selectedChain} />
        </WalletErrorBoundary>
      ) : null}
      {children}
    </WalletStateProvider>
  )
}
