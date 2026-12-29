import { ChevronDownIcon } from '@heroicons/react/24/outline'
import { useWallets } from '@privy-io/react-auth'
import Image from 'next/image'
import { useContext, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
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
import PrivyWalletContext from '@/lib/privy/privy-wallet-context'
import { addNetworkToWallet } from '@/lib/thirdweb/addNetworkToWallet'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'

type NetworkOptionProps = {
  chain: any
  selectChain: (chain: any) => void
  recommended?: boolean
  plain?: boolean
}

function NetworkOption({
  chain,
  selectChain,
  recommended,
  plain,
}: NetworkOptionProps) {
  const name = chain.name.replace('Testnet', '').replace('Mainnet', '')
  return (
    <button
      type="button"
      className={
        plain
          ? 'w-full flex items-center gap-3 p-3 rounded-[0.7rem] bg-white/10 hover:bg-white/15 transition-colors duration-200'
          : 'w-full flex items-center gap-3 bg-black/20 hover:bg-black/30 p-3 rounded-2xl border border-white/5 hover:border-white/10 transition-all duration-200'
      }
      onClick={() => selectChain(chain)}
    >
      <Image
        src={`/icons/networks/${getChainSlug(chain)}.svg`}
        width={16}
        height={16}
        alt={chain.name}
        className="w-4 h-4"
        onError={(e) => {
          console.log(
            `NetworkSelector: Failed to load icon for chain: ${
              chain.name
            }, slug: ${getChainSlug(chain)}`
          )
          const target = e.target as HTMLImageElement
          const parent = target.parentElement
          if (parent) {
            target.style.display = 'none'
            const fallback = document.createElement('div')
            fallback.className =
              'w-4 h-4 bg-white/10 rounded-full flex items-center justify-center text-white text-xs font-bold'
            fallback.textContent = chain.name?.charAt(0) || '?'
            parent.insertBefore(fallback, target)
          }
        }}
      />
      <span
        className={`text-white font-medium text-left flex flex-col ${
          plain ? 'text-base' : 'text-sm'
        }`}
      >
        {name}
        {chain === arbitrum && (
          <span
            className={
              plain ? 'text-white/75' : 'text-gray-400 text-xs font-medium uppercase tracking-wide'
            }
          >
            {plain ? 'Recommended' : '(Recommended)'}
          </span>
        )}
      </span>
    </button>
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
  /** Directory pages use the homepage tiles instead of the glass card. */
  tone?: 'default' | 'plain'
}

export default function NetworkSelector({
  iconsOnly,
  compact = false,
  chains,
  align = 'right',
  displayChain = null,
  onUserSelectChain,
  tone = 'default',
}: NetworkSelectorProps) {
  const plain = tone === 'plain'
  const { selectedChain, setSelectedChain } = useContext(ChainContextV5)
  const shownChain = displayChain ?? selectedChain
  const { selectedWallet } = useContext(PrivyWalletContext)
  const { wallets } = useWallets()
  const [dropdown, setDropdown] = useState(false)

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

  function handleClickOutside({ target }: any) {
    if (
      target.closest('#network-selector') ||
      target.closest('#network-selector-dropdown')
    )
      return
    setDropdown(false)
  }

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => event.key === 'Escape' && setDropdown(false)
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [])

  const dropdownContent = dropdown && (
    <div
      id="network-selector-dropdown"
      className={`${
        plain
          ? 'absolute top-full mt-2 flex flex-col gap-2 rounded-[0.8rem] p-3 z-[9999] min-w-[250px] md:w-auto max-w-[calc(100vw-2rem)] bg-[#070b34] shadow-[inset_0_0_0_1px_rgb(255_255_255_/_0.24),0_0.8rem_1.6rem_rgb(0_0_0_/_0.35)]'
          : 'absolute top-full mt-2 flex flex-col gap-2 bg-gradient-to-br from-gray-900 via-blue-900/30 to-purple-900/20 backdrop-blur-xl border border-white/10 rounded-2xl p-3 shadow-2xl z-[9999] animate-fadeIn min-w-[250px] md:w-auto max-w-[calc(100vw-2rem)]'
      } ${align === 'right' ? 'right-0' : 'left-0'}`}
    >
      <div className={`px-1 pb-2 mb-1 ${plain ? 'border-b border-white/20' : 'border-b border-white/10'}`}>
        <span
          className={
            plain
              ? 'text-white/80 text-base font-semibold'
              : 'text-white/80 text-xs font-medium uppercase tracking-wide'
          }
        >
          {plain ? 'Choose a network' : 'Choose Your Network'}
        </span>
      </div>
      {chains && chains.length > 0 ? (
        chains.map((chain) => (
          <NetworkOption
            key={chain.id}
            chain={chain}
            selectChain={selectChain}
            plain={plain}
          />
        ))
      ) : (
        <>
          <NetworkOption chain={arbitrum} selectChain={selectChain} plain={plain} />
          <NetworkOption chain={ethereum} selectChain={selectChain} plain={plain} />
          <NetworkOption chain={base} selectChain={selectChain} plain={plain} />
          <NetworkOption chain={polygon} selectChain={selectChain} plain={plain} />
          {process.env.NEXT_PUBLIC_CHAIN === 'testnet' && (
            <>
              <NetworkOption chain={sepolia} selectChain={selectChain} plain={plain} />
              <NetworkOption chain={baseSepolia} selectChain={selectChain} plain={plain} />
              <NetworkOption
                chain={arbitrumSepolia}
                selectChain={selectChain}
                plain={plain}
              />
              <NetworkOption
                chain={optimismSepolia}
                selectChain={selectChain}
                plain={plain}
              />
            </>
          )}
        </>
      )}
    </div>
  )

  return (
    <div
      id="network-selector"
      className={`${!compact && 'w-full sm:w-[250px]'} flex flex-col relative`}
    >
      <button
        type="button"
        id="network-selector-dropdown-button"
        aria-label={`Network: ${shownChain.name || 'choose one'}`}
        aria-expanded={dropdown}
        aria-controls="network-selector-dropdown"
        className={
          plain
            ? 'flex items-center gap-2 min-h-11 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffce5c] px-3 py-1.5 rounded-[0.7rem] bg-white/10 hover:bg-white/15 transition-colors duration-200 cursor-pointer'
            : 'flex items-center gap-3 text-left p-3 bg-black/20 rounded-2xl border border-white/5 hover:bg-black/30 hover:border-white/10 transition-all duration-200 cursor-pointer'
        }
        onClick={() => {
          setDropdown((prev) => !prev)
        }}
      >
        <Image
          className={plain ? 'h-5 w-5' : 'h-6 w-6'}
          src={`/icons/networks/${getChainSlug(shownChain)}.svg`}
          width={plain ? 20 : 24}
          height={plain ? 20 : 24}
          alt=""
        />
        {!iconsOnly && (
          <span
            className={`text-white font-medium flex-1 ${
              plain ? 'text-base whitespace-nowrap' : 'text-sm'
            }`}
          >
            {shownChain.name}
          </span>
        )}
        {!iconsOnly && (
          <ChevronDownIcon
            height={16}
            width={16}
            aria-hidden
            className={`text-white transition-transform duration-200 ${
              dropdown ? 'rotate-180' : ''
            }`}
          />
        )}
      </button>
      {dropdownContent}
    </div>
  )
}
