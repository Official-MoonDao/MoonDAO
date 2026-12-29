// The only file that turns Privy's and thirdweb's React hooks into the site's own. It is
// part of the wallet runtime: importing it from a page puts both back in every page.
import * as Privy from '@privy-io/react-auth'
import { useEffect, useMemo, useSyncExternalStore } from 'react'
import {
  useActiveAccount,
  useActiveWallet,
  useActiveWalletChain,
  useDisconnect,
} from 'thirdweb/react'
import {
  getActionSlots,
  subscribeToActionSlots,
  type ActionHook,
  type ActionSlot,
} from './privyActions'
import { notifyWallet, publishWallet } from './walletStore'

const HOOKS: Record<ActionHook, (callbacks?: any) => any> = {
  useLogin: Privy.useLogin,
  useLogout: Privy.useLogout,
  useConnectWallet: Privy.useConnectWallet,
  useCreateWallet: Privy.useCreateWallet,
  useGuestAccounts: Privy.useGuestAccounts,
  useSendTransaction: Privy.useSendTransaction,
  useFundWallet: Privy.useFundWallet,
  useFiatOnramp: Privy.useFiatOnramp,
  useAddFunds: Privy.useAddFunds,
  useLinkEmail: Privy.useLinkEmail,
  useLinkPhone: Privy.useLinkPhone,
  useLoginWithSms: Privy.useLoginWithSms,
  useLoginWithEmail: Privy.useLoginWithEmail,
  useLoginWithOAuth: Privy.useLoginWithOAuth,
}

/** Runs one Privy hook on behalf of a component on the page. */
function Slot({ slot }: { slot: ActionSlot }) {
  // Privy only wants the events the page asked for. Each goes to the page's latest
  // callback, and to nothing once the page's component is gone.
  const callbacks = useMemo(() => {
    const events = Object.keys(slot.callbacks ?? {})
    if (events.length === 0) return undefined
    return Object.fromEntries(
      events.map((event) => [
        event,
        (...args: unknown[]) =>
          slot.mounted ? slot.callbacks?.[event]?.(...args) : undefined,
      ])
    )
  }, [slot])

  const usePrivyHook = HOOKS[slot.hook]
  const actions = usePrivyHook(callbacks)

  useEffect(() => {
    const first = !slot.actions
    slot.actions = actions
    // Whoever called one of these before now is waiting to hear that it exists.
    if (first) notifyWallet()
  }, [slot, actions])

  useEffect(
    () => () => {
      slot.actions = undefined
    },
    [slot]
  )

  return null
}

/** Publishes the real sign-in and wallet to `WalletStateProvider`. */
export default function WalletBridge() {
  const privy = Privy.usePrivy()
  const wallets = Privy.useWallets()
  const account = useActiveAccount()
  const activeWallet = useActiveWallet()
  const activeChain = useActiveWalletChain()
  const { disconnect } = useDisconnect()
  const slots = useSyncExternalStore(subscribeToActionSlots, getActionSlots, getActionSlots)

  useEffect(() => {
    publishWallet({
      privy,
      wallets,
      account,
      activeWallet,
      activeChain,
      disconnect,
      getAccessToken: Privy.getAccessToken,
    })
  }, [privy, wallets, account, activeWallet, activeChain, disconnect])

  useEffect(() => () => publishWallet(undefined), [])

  return (
    <>
      {slots.map((slot) => (
        <Slot key={slot.id} slot={slot} />
      ))}
    </>
  )
}
