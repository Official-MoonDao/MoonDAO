import Image from 'next/image'
import { useContext, useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { moveMenuFocus } from '@/lib/layout/menuKeys'
import PrivyWalletContext from '@/lib/privy/privy-wallet-context'
import {
  arbitrum,
  base,
  baseSepolia,
  arbitrumSepolia,
  optimismSepolia,
  ethereum,
  polygon,
  sepolia,
} from '@/lib/rpc/chains'
import { addNetworkToWallet } from '@/lib/thirdweb/addNetworkToWallet'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import { useWallets } from '@/lib/wallet/hooks'
import Chevron from '../layout/Chevron'
import styles from './NetworkSelector.module.css'

const MAIN_CHAINS = [arbitrum, ethereum, base, polygon]
const TEST_CHAINS = [sepolia, baseSepolia, arbitrumSepolia, optimismSepolia]

/** The network's mark, or its first letter where there is no picture of it. */
function NetworkIcon({ chain }: { chain: any }) {
  const [failed, setFailed] = useState(false)
  if (failed)
    return (
      <span className={styles.initial} aria-hidden>
        {chain.name?.charAt(0) || '?'}
      </span>
    )
  return (
    <Image
      src={`/icons/networks/${getChainSlug(chain)}.svg`}
      width={20}
      height={20}
      alt=""
      className={styles.icon}
      onError={() => setFailed(true)}
    />
  )
}

type NetworkSelectorProps = {
  iconsOnly?: boolean
  compact?: boolean
  chains?: any[]
  align?: string
  /**
   * Closed trigger shows this chain (icon + name) instead of global `selectedChain`.
   * Context is still updated when the user picks a network from the dropdown.
   */
  displayChain?: any | null
  /** Called after the user picks a network from the dropdown (not for programmatic context updates). */
  onUserSelectChain?: (chain: any) => void
  /** There is one look now. Kept so the pages that ask for it still work. */
  tone?: 'default' | 'plain'
}

export default function NetworkSelector({
  iconsOnly,
  compact = false,
  chains,
  align = 'right',
  displayChain = null,
  onUserSelectChain,
}: NetworkSelectorProps) {
  const { selectedChain, setSelectedChain } = useContext(ChainContextV5)
  const shownChain = displayChain ?? selectedChain
  const { selectedWallet } = useContext(PrivyWalletContext)
  const { wallets } = useWallets()
  const [dropdown, setDropdown] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  const options = chains?.length
    ? chains
    : process.env.NEXT_PUBLIC_CHAIN === 'testnet'
    ? [...MAIN_CHAINS, ...TEST_CHAINS]
    : MAIN_CHAINS

  async function selectChain(chain: any) {
    setSelectedChain(chain)
    onUserSelectChain?.(chain)
    setDropdown(false)

    // Switch the wallet to the selected network when connected
    const wallet = wallets?.[selectedWallet]
    if (wallet && typeof wallet.switchChain === 'function') {
      try {
        await wallet.switchChain(chain.id)
      } catch (err: any) {
        // Fallback: try addNetworkToWallet for external wallets that may need the chain added first
        if (err?.code === 4902 || err?.message?.includes('Unrecognized chain')) {
          const success = await addNetworkToWallet(chain)
          if (success) {
            await wallet.switchChain(chain.id)
          }
        } else if (err?.code !== 4001) {
          toast.error('Network switch failed. Try again or switch manually.')
        }
      }
    }
  }

  useEffect(() => {
    if (!dropdown) return
    const onPointerDown = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setDropdown(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // Escape closes this menu first, and not the pop-up it sits in.
      event.stopPropagation()
      setDropdown(false)
      trigger.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [dropdown])

  return (
    <div
      ref={container}
      id="network-selector"
      className={styles.selector}
      data-compact={compact}
      onKeyDown={(event) => {
        if (dropdown && moveMenuFocus(menu.current, event.key)) event.preventDefault()
      }}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget as Node))
          setDropdown(false)
      }}
    >
      <button
        ref={trigger}
        type="button"
        id="network-selector-dropdown-button"
        aria-label={`Network: ${shownChain.name || 'choose one'}`}
        aria-expanded={dropdown}
        aria-controls="network-selector-dropdown"
        className={styles.trigger}
        onClick={() => setDropdown((prev) => !prev)}
      >
        <NetworkIcon key={shownChain.id} chain={shownChain} />
        {!iconsOnly && (
          <>
            <span className={styles.name}>{shownChain.name}</span>
            <Chevron size={16} />
          </>
        )}
      </button>

      {dropdown && (
        <div
          ref={menu}
          id="network-selector-dropdown"
          className={styles.menu}
          data-align={align === 'right' ? 'right' : 'left'}
          role="group"
          aria-label="Choose a network"
        >
          {options.map((chain) => (
            <button
              key={chain.id}
              type="button"
              className={styles.option}
              aria-current={chain.id === shownChain.id || undefined}
              onClick={() => {
                trigger.current?.focus()
                selectChain(chain)
              }}
            >
              <NetworkIcon chain={chain} />
              <span className={styles.name}>
                {chain.name?.replace('Testnet', '').replace('Mainnet', '')}
              </span>
              {chain.id === arbitrum.id && <span className={styles.tag}>Recommended</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
