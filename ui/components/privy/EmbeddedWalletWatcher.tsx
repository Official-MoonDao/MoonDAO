import { useCreateWallet, useModalStatus, usePrivy } from '@privy-io/react-auth'
import { needsEmbeddedWallet } from '@/lib/privy/embeddedWallet'
import { useEnsureWallet } from '@/lib/privy/useEnsureWallet'

/**
 * Creates the wallet for anyone signed in without one. Privy's `createOnLogin`
 * only runs in Privy's own window, not for the `useLoginWithOAuth` and
 * `useLoginWithEmail` hooks our sign-in screen uses. Mounted for the whole site
 * so an account left without a wallet is repaired on its next visit.
 */
export default function EmbeddedWalletWatcher() {
  const { ready, authenticated, user } = usePrivy()
  const { isOpen } = useModalStatus()
  const { createWallet } = useCreateWallet()

  useEnsureWallet({
    // While Privy's window is open it creates the wallet itself.
    needed: ready && authenticated && !isOpen && needsEmbeddedWallet(user),
    userId: user?.id,
    createWallet: () => createWallet(),
  })

  return null
}
