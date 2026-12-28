import { useWallets } from '@privy-io/react-auth'
import { useContext, useMemo } from 'react'
import toast from 'react-hot-toast'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import type { FundingChainBalanceEntry } from '@/lib/mission/useMissionDefaultFundingChain'
import PrivyWalletContext from '@/lib/privy/privy-wallet-context'
import type { Chain } from '@/lib/rpc/chains'
import { addNetworkToWallet } from '@/lib/thirdweb/addNetworkToWallet'
import { getChainById } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import styles from './Mission.module.css'

type MissionFundingChainBannerProps = {
  enabled: boolean
  chains: Chain[]
  fundingPickReady: boolean
  recommendedChain: Chain | null
  /** Per-chain wei from the same fetch as `recommendedChain`; used to avoid nudging when all balances are zero. */
  fundingChainBalances: FundingChainBalanceEntry[] | null
  /** When set, shows a “Close” control that calls this (e.g. hide the tip for the rest of the session). */
  onDismiss?: () => void
}

/**
 * Two separate ideas (keep them straight):
 * - **App “selected” network** (`selectedChain`): what the header network dropdown says; used for
 *   contracts, URLs, and what we *intend* to use after the wallet matches.
 * - **Wallet network** (`wallet.chainId`): where the signer actually is; `useNativeBalance` reads this.
 *
 * We suggest switching when the wallet is not on the chain where you hold the most mission funding
 * ETH (per RPC), or when the wallet does not match the app’s selected chain (after that check).
 */
export default function MissionFundingChainBanner({
  enabled,
  chains,
  fundingPickReady,
  recommendedChain,
  fundingChainBalances,
  onDismiss,
}: MissionFundingChainBannerProps) {
  const { selectedChain } = useContext(ChainContextV5)
  const { selectedWallet } = useContext(PrivyWalletContext)
  const { wallets } = useWallets()

  const walletChainId = useMemo(() => {
    const w = wallets?.[selectedWallet]
    if (!w?.chainId) return null
    const id = +w.chainId.split(':')[1]
    return Number.isFinite(id) ? id : null
  }, [wallets, selectedWallet])

  const isKnownFundingChain = chains.some((c) => c.id === selectedChain.id)

  if (process.env.NEXT_PUBLIC_TEST_ENV === 'true') {
    return null
  }

  if (!enabled || !fundingPickReady) {
    return null
  }

  if (!isKnownFundingChain) {
    return null
  }

  const wallet = wallets?.[selectedWallet]

  const walletOnFundingList = walletChainId !== null && chains.some((c) => c.id === walletChainId)

  const walletBalanceWei =
    fundingPickReady && fundingChainBalances && walletChainId !== null && walletOnFundingList
      ? fundingChainBalances.find((e) => e.chain.id === walletChainId)?.wei ?? BigInt(0)
      : null

  const recommendedWei =
    fundingPickReady && fundingChainBalances && recommendedChain
      ? fundingChainBalances.find((e) => e.chain.id === recommendedChain.id)?.wei ?? BigInt(0)
      : null

  const strictlyMoreOnRecommended =
    recommendedWei != null &&
    recommendedWei > BigInt(0) &&
    (walletBalanceWei == null ? true : recommendedWei > walletBalanceWei)

  const suggestSwitchToRichestChain =
    recommendedChain != null &&
    walletChainId !== null &&
    recommendedChain.id !== walletChainId &&
    chains.some((c) => c.id === recommendedChain.id) &&
    strictlyMoreOnRecommended

  const suggestWalletMatchAppSelection =
    walletChainId !== null && walletChainId !== selectedChain.id && !suggestSwitchToRichestChain

  if (!suggestSwitchToRichestChain && !suggestWalletMatchAppSelection) {
    return null
  }

  const walletChainMeta = walletChainId != null ? getChainById(walletChainId) : undefined
  const walletNetworkLabel = (
    walletChainMeta?.name ?? (walletChainId != null ? `Chain ${walletChainId}` : 'your wallet')
  ).replace(' One', '')

  const targetChain = suggestSwitchToRichestChain ? recommendedChain! : selectedChain
  const targetName = (targetChain.name ?? 'the network').replace(' One', '')

  async function switchWalletTo(chain: Chain) {
    if (!wallet || typeof wallet.switchChain !== 'function') return
    try {
      await wallet.switchChain(chain.id)
    } catch (err: any) {
      if (err?.code === 4902 || err?.message?.includes('Unrecognized chain')) {
        const ok = await addNetworkToWallet(chain)
        if (ok) {
          try {
            await wallet.switchChain(chain.id)
          } catch {
            /* user rejected */
          }
        }
      } else if (err?.code !== 4001) {
        toast.error('Failed to switch network. Please try again.', {
          style: toastStyle,
        })
      }
    }
  }

  const selectedName = (selectedChain.name ?? 'network').replace(' One', '')

  return (
    <div className={styles.notice} role="status">
      {suggestSwitchToRichestChain ? (
        <p>
          Most of your ETH is on <strong>{targetName}</strong>. Switch your wallet to pay from
          there.
        </p>
      ) : (
        <p>
          The app is set to <strong>{selectedName}</strong>, but your wallet is on{' '}
          <strong>{walletNetworkLabel}</strong>. Switch your wallet, or pick another network below.
        </p>
      )}
      <div className={styles.more}>
        <button
          type="button"
          className={styles.small}
          onClick={() => void switchWalletTo(targetChain)}
        >
          {suggestSwitchToRichestChain
            ? `Pay from ${targetName}`
            : `Switch wallet to ${selectedName}`}
        </button>
        {onDismiss != null && (
          <button type="button" className={styles.small} onClick={onDismiss}>
            Close
          </button>
        )}
      </div>
    </div>
  )
}
