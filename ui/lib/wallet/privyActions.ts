import { useEffect, useRef } from 'react'
import type * as Privy from '@privy-io/react-auth'
import toast from 'react-hot-toast'
import { warmUpWallet, whenWallet } from './loadWalletRuntime'
import { getWalletStore, type LiveWallet } from './walletStore'

/**
 * The Privy hooks that only hand back functions, and which functions pages use. Pages
 * can't call these hooks themselves, because Privy may not have loaded. Each use on a
 * page gets a slot instead, and `WalletBridge` runs the real hook for it.
 */
export const PRIVY_ACTIONS = {
  useLogin: ['login'],
  useLogout: ['logout'],
  useConnectWallet: ['connectWallet'],
  useCreateWallet: ['createWallet'],
  useGuestAccounts: ['createGuestAccount'],
  useSendTransaction: ['sendTransaction'],
  useFundWallet: ['fundWallet'],
  useFiatOnramp: ['fund'],
  useAddFunds: ['addFunds'],
  useLinkEmail: ['sendCode', 'linkWithCode'],
  useLinkPhone: ['sendCode', 'linkWithCode'],
  useLoginWithSms: ['sendCode', 'loginWithCode'],
  useLoginWithEmail: ['sendCode', 'loginWithCode'],
  useLoginWithOAuth: ['initOAuth'],
} as const

export type ActionHook = keyof typeof PRIVY_ACTIONS
type Result<H extends ActionHook> = ReturnType<(typeof Privy)[H]>
type Actions<H extends ActionHook> = Pick<
  Result<H>,
  Extract<(typeof PRIVY_ACTIONS)[H][number], keyof Result<H>>
>
type Callbacks = Record<string, ((...args: any[]) => unknown) | undefined>
type AnyActions = Record<string, (...args: any[]) => any>

export type ActionSlot = {
  id: number
  hook: ActionHook
  /** The page's own callbacks, from its latest render. */
  callbacks: Callbacks | undefined
  mounted: boolean
  /** What the real hook returned. */
  actions: AnyActions | undefined
}

let slots: readonly ActionSlot[] = []
let lastId = 0
const slotListeners = new Set<() => void>()
const waiting = new Map<ActionSlot, number>()

export function getActionSlots() {
  return slots
}

export function subscribeToActionSlots(listener: () => void): () => void {
  slotListeners.add(listener)
  return () => {
    slotListeners.delete(listener)
  }
}

function setSlots(next: readonly ActionSlot[]) {
  slots = next
  slotListeners.forEach((listener) => listener())
}

function addSlot(slot: ActionSlot) {
  if (!slots.includes(slot)) setSlots([...slots, slot])
}

function removeSlotIfUnused(slot: ActionSlot) {
  if (!slot.mounted && !waiting.get(slot)) setSlots(slots.filter((other) => other !== slot))
}

const LOADING_TOAST = 'wallet-loading'
/** Shorter waits than this would only flash a message. */
const LOADING_TOAST_AFTER_MS = 300

/** For taps that open one of Privy's windows: say so while it is still downloading. */
export async function withLoadingToast<T>(work: Promise<T>): Promise<T | undefined> {
  const timer = setTimeout(
    () => toast.loading('Opening sign-in', { id: LOADING_TOAST }),
    LOADING_TOAST_AFTER_MS
  )
  try {
    const result = await work
    toast.dismiss(LOADING_TOAST)
    return result
  } catch (err) {
    console.error('[wallet] could not load', err)
    toast.error('Sign-in didn’t load. Check your connection and try again.', { id: LOADING_TOAST })
    return undefined
  } finally {
    clearTimeout(timer)
  }
}

/** Functions Privy returns nothing from. They open a window, so nobody awaits them. */
const OPENS_WINDOW = new Set(['login', 'connectWallet'])

/** These need someone signed in. Without one, Privy says so even before it is ready. */
const NEEDS_ACCOUNT = new Set<ActionHook>(['useLinkEmail', 'useLinkPhone'])

function createActions(slot: ActionSlot): AnyActions {
  const canCall = (live: LiveWallet | undefined) =>
    !!slot.actions && !!live && (live.privy.ready || NEEDS_ACCOUNT.has(slot.hook))

  const actions: AnyActions = {}
  for (const name of PRIVY_ACTIONS[slot.hook]) {
    actions[name] = (...args) => {
      // Straight through when it can be: some of these open a window, and browsers only
      // allow that in the same tick as the tap.
      if (canCall(getWalletStore().live)) return slot.actions?.[name](...args)

      // A window can close on the same tap that opens sign-in, so hold the slot until then.
      waiting.set(slot, (waiting.get(slot) ?? 0) + 1)
      addSlot(slot)
      const ready = whenWallet(canCall)
      const done = () => {
        const left = (waiting.get(slot) ?? 1) - 1
        if (left) waiting.set(slot, left)
        else waiting.delete(slot)
        removeSlotIfUnused(slot)
      }
      if (OPENS_WINDOW.has(name)) {
        void withLoadingToast(ready).then((live) => {
          if (live) slot.actions?.[name](...args)
          done()
        })
        return undefined
      }
      return ready.then(() => slot.actions?.[name](...args)).finally(done)
    }
  }
  return actions
}

/**
 * The functions `hook` would return, usable before Privy has loaded: calling one loads
 * it first. They keep the same identity for as long as the component is mounted.
 */
export function usePrivyActions<H extends ActionHook>(
  hook: H,
  callbacks?: object,
  { startOnMount = false }: { startOnMount?: boolean } = {}
): Actions<H> {
  const ref = useRef<{ slot: ActionSlot; actions: AnyActions }>()
  if (!ref.current) {
    const slot: ActionSlot = {
      id: ++lastId,
      hook,
      callbacks: undefined,
      mounted: false,
      actions: undefined,
    }
    ref.current = { slot, actions: createActions(slot) }
  }
  const { slot, actions } = ref.current
  slot.callbacks = callbacks as Callbacks | undefined

  useEffect(() => {
    slot.mounted = true
    addSlot(slot)
    if (startOnMount) warmUpWallet()
    return () => {
      slot.mounted = false
      removeSlotIfUnused(slot)
    }
  }, [slot, startOnMount])

  return actions as Actions<H>
}
