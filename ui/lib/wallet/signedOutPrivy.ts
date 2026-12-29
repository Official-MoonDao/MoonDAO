import type { PrivyInterface } from '@privy-io/react-auth'
import { isWalletRuntimeStarted, whenWallet } from './loadWalletRuntime'
import { withLoadingToast } from './privyActions'
import { hasSavedSession } from './savedSession'
import { getWalletStore } from './walletStore'

/** These open a Privy window and return nothing. */
const OPENS_WINDOW = [
  'login',
  'connectWallet',
  'linkWallet',
  'linkEmail',
  'linkPhone',
  'linkGoogle',
  'linkDiscord',
  'linkGithub',
] as const

/** These return a promise. */
const RETURNS_PROMISE = [
  'unlinkWallet',
  'unlinkEmail',
  'unlinkPhone',
  'unlinkGoogle',
  'unlinkDiscord',
  'unlinkGithub',
  'exportWallet',
] as const

type Action = (typeof OPENS_WINDOW)[number] | (typeof RETURNS_PROMISE)[number]

/**
 * The parts of Privy the site uses. To use another one, add it to a list above so that it
 * also works before Privy has loaded.
 */
export type SitePrivy = Pick<
  PrivyInterface,
  'ready' | 'authenticated' | 'user' | 'logout' | 'getAccessToken' | Action
>

/**
 * The visitor's Privy token, or null when signed out. Someone with nothing saved is
 * signed out, so they get null without downloading Privy.
 */
export async function getAccessToken(): Promise<string | null> {
  if (typeof window === 'undefined') return null
  if (!isWalletRuntimeStarted() && !hasSavedSession()) return null
  try {
    const live = await whenWallet(() => true)
    return await live.getAccessToken()
  } catch (err) {
    console.warn('[wallet] no access token', err)
    return null
  }
}

async function logout() {
  if (!isWalletRuntimeStarted() && !hasSavedSession()) return
  const live = await whenWallet((next) => next.privy.ready)
  await live.privy.logout()
}

const run = (privy: PrivyInterface, name: Action, args: unknown[]) =>
  (privy[name] as (...args: unknown[]) => unknown)(...args)

function loadThenRun(name: Action, opensWindow: boolean) {
  return (...args: unknown[]) => {
    const { live } = getWalletStore()
    // A page can still hold this version for a moment after Privy is ready.
    if (live?.privy.ready) return run(live.privy, name, args)
    const loaded = whenWallet((next) => next.privy.ready)
    if (!opensWindow) return loaded.then((next) => run(next.privy, name, args))
    void withLoadingToast(loaded).then((next) => next && run(next.privy, name, args))
  }
}

/** Stands in for `usePrivy()` until Privy runs. Calling a function loads Privy first. */
export function signedOutPrivy(ready: boolean): SitePrivy {
  return {
    ready,
    authenticated: false,
    user: null,
    getAccessToken,
    logout,
    ...Object.fromEntries([
      ...OPENS_WINDOW.map((name) => [name, loadThenRun(name, true)]),
      ...RETURNS_PROMISE.map((name) => [name, loadThenRun(name, false)]),
    ]),
  } as SitePrivy
}
