import {
  ArrowDownOnSquareIcon,
  ArrowUpRightIcon,
  ArrowsRightLeftIcon,
  ChevronDownIcon,
  ClipboardDocumentIcon,
  PlusIcon,
  WalletIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline'
import { OVERVIEW_TOKEN_ADDRESS } from 'const/config'
import dynamic from 'next/dynamic'
import Image from 'next/image'
import { useRouter } from 'next/router'
import { useContext, useEffect, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'
import toast from 'react-hot-toast'
import { clearAllCitizenCache } from '../../lib/citizen/CitizenProvider'
import PrivyWalletContext from '../../lib/privy/privy-wallet-context'
import { useNativeBalance } from '../../lib/thirdweb/hooks/useNativeBalance'
import { selectedNativeToken } from '../../lib/tokens/nativeTokenSymbols'
import { useENS } from '../../lib/utils/hooks/useENS'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import {
  ethereum,
  arbitrum,
  base,
  polygon,
  sepolia,
  arbitrumSepolia,
  optimismSepolia,
} from '@/lib/rpc/chains'
import { addNetworkToWallet } from '@/lib/thirdweb/addNetworkToWallet'
import { getChainById, getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import { useWalletTokens } from '@/lib/tokens/hooks/useWalletTokens'
import useWatchTokenBalance from '@/lib/tokens/hooks/useWatchTokenBalance'
import {
  useActiveAccount,
  useActiveWallet,
  useDisconnect,
  useLogin,
  useWallets,
} from '@/lib/wallet/hooks'
import { warmUpWallet } from '@/lib/wallet/loadWalletRuntime'
import CitizenProfileLink from '../subscription/CitizenProfileLink'
import { LinkAccounts } from './LinkAccounts'
import WalletAction from './WalletAction'

// This button is on every page. The modals load when the wallet menu opens.
const SendModal = dynamic(() => import('./SendModal'), { ssr: false })
const SwapModal = dynamic(() => import('../swap/SwapModal'), { ssr: false })
const FundOnrampModal = dynamic(
  () => import('../onramp/FundOnrampModal').then((mod) => mod.FundOnrampModal),
  { ssr: false }
)

type PrivyConnectWalletProps = {
  citizenContract?: any
  type?: 'mobile' | 'desktop'
}

// Create a Portal component
function Portal({ children }: { children: React.ReactNode }) {
  if (typeof document === 'undefined') return null // SSR check
  return createPortal(children, document.body)
}

export function PrivyConnectWallet({ citizenContract, type }: PrivyConnectWalletProps) {
  const router = useRouter()

  const { selectedWallet, setSelectedWallet } = useContext(PrivyWalletContext)
  const { selectedChain, setSelectedChain }: any = useContext(ChainContextV5)
  const chainSlug = getChainSlug(selectedChain)
  const [networkMistmatch, setNetworkMismatch] = useState(false)
  const [networkDropdownOpen, setNetworkDropdownOpen] = useState(false)

  const account = useActiveAccount()
  const address = account?.address
  const activeWallet = useActiveWallet()
  const { disconnect: disconnectThirdwebWallet } = useDisconnect()
  const { logout, user, authenticated, isGuest, ready, connectWallet, exportWallet }: any =
    usePrivyAccount()
  const { login } = useLogin()
  const { wallets } = useWallets()
  const [loginQueued, setLoginQueued] = useState(false)

  // The header used to require `user && wallets[0]`. A Privy embedded wallet
  // is often missing from useWallets() for a moment after the modal closes,
  // so the button stayed on "Sign in" and the next click logged the session out.
  const linkedPrivyAddress = user?.linkedAccounts?.find(
    (linked: any) =>
      linked?.type === 'wallet' &&
      linked?.chainType === 'ethereum' &&
      linked?.walletClientType === 'privy' &&
      typeof linked?.address === 'string'
  )?.address
  const displayAddress: string | undefined =
    address ||
    wallets?.[selectedWallet]?.address ||
    wallets?.[0]?.address ||
    linkedPrivyAddress ||
    user?.wallet?.address
  const isSignedIn = Boolean(authenticated)

  const { data: _ensData } = useENS(displayAddress)
  const ens = _ensData?.name
  const [walletChainId, setWalletChainId] = useState(1)

  // Available chains for the network selector
  const availableChains = [
    arbitrum,
    ethereum,
    base,
    polygon,
    sepolia,
    arbitrumSepolia,
    optimismSepolia,
  ]

  const openLogin = useCallback(async () => {
    // Privy's first getAuthenticatedUser() can return null after a fast wallet
    // login and overwrite the session. Wait until `ready` so that request has
    // finished before the modal opens.
    if (!ready) {
      setLoginQueued(true)
      return
    }
    setLoginQueued(false)
    // login() upgrades a guest and keeps its forecasts. Logging out first would discard them.
    if (user && !authenticated && !isGuest) {
      try {
        if (activeWallet) disconnectThirdwebWallet(activeWallet)
      } catch (err) {
        console.warn('Failed to disconnect thirdweb wallet:', err)
      }
      try {
        wallets.forEach((wallet) => wallet.disconnect())
      } catch (err) {
        console.warn('Failed to disconnect Privy wallets:', err)
      }
      try {
        clearAllCitizenCache()
      } catch (err) {
        console.warn('Failed to clear citizen cache:', err)
      }
      try {
        await logout()
      } catch (err) {
        console.warn('Privy logout failed:', err)
      }
    }
    login()
  }, [
    ready,
    user,
    authenticated,
    isGuest,
    activeWallet,
    wallets,
    logout,
    login,
    disconnectThirdwebWallet,
  ])

  useEffect(() => {
    if (!loginQueued || !ready) return
    void openLogin()
  }, [loginQueued, ready, openLogin])

  const [enabled, setEnabled] = useState(false)
  const [sendModalEnabled, setSendModalEnabled] = useState(false)
  const [fundModalOpen, setFundModalOpen] = useState(false)
  const [swapModalOpen, setSwapModalOpen] = useState(false)

  const { nativeBalance } = useNativeBalance()

  const {
    tokens: walletTokens,
    loading: tokensLoading,
    error: tokensError,
  } = useWalletTokens(displayAddress, chainSlug)

  const overviewBalance = useWatchTokenBalance(arbitrum, OVERVIEW_TOKEN_ADDRESS)

  // Open the combined fund modal (MoonPay primary, Coinbase secondary)
  const openFundModal = () => {
    if (!displayAddress) {
      return toast.error('Please sign in.')
    }
    setFundModalOpen(true)
  }

  // Helper function to get token icon
  const getTokenIcon = (symbol: string, contractAddress: string) => {
    const symbolLower = symbol.toLowerCase()

    // Check for known tokens first
    if (symbolLower === 'mooney') {
      return (
        <Image
          src="/coins/MOONEY.png"
          width={24}
          height={24}
          alt={symbol}
          className="rounded-full"
        />
      )
    }
    if (symbolLower === 'dai') {
      return <Image src="/coins/DAI.svg" width={24} height={24} alt={symbol} />
    }
    if (symbolLower === 'usdc') {
      return <Image src="/coins/USDC.svg" width={24} height={24} alt={symbol} />
    }
    if (symbolLower === 'usdt') {
      return <Image src="/coins/USDT.svg" width={24} height={24} alt={symbol} />
    }
    if (symbolLower === 'overview' || symbolLower === '$overview') {
      return (
        <div className="w-6 h-6 bg-gradient-to-r from-indigo-500 to-cyan-500 rounded-full flex items-center justify-center text-white text-xs font-bold">
          O
        </div>
      )
    }

    // Fallback to a generic token icon or first letter
    return (
      <div className="w-6 h-6 bg-gradient-to-r from-blue-500 to-purple-600 rounded-full flex items-center justify-center text-white text-xs font-bold">
        {symbol.charAt(0).toUpperCase()}
      </div>
    )
  }

  function NetworkIcon() {
    return (
      <div className="w-6 h-6 flex items-center justify-center">
        <Image
          src={`/icons/networks/${chainSlug}.svg`}
          width={20}
          height={20}
          alt="Network Icon"
          className="object-contain"
        />
      </div>
    )
  }

  function NativeTokenIcon() {
    return (
      <div className="w-6 h-6 flex items-center justify-center">
        <Image
          src={`/icons/networks/${chainSlug === 'polygon' ? 'polygon' : 'ethereum'}.svg`}
          width={20}
          height={20}
          alt="Native Token Icon"
          className="object-contain"
        />
      </div>
    )
  }

  useEffect(() => {
    if (wallets?.[0]) {
      setWalletChainId(+wallets?.[selectedWallet]?.chainId.split(':')[1])
    }
  }, [wallets, selectedWallet])

  useEffect(() => {
    const wallet = wallets[selectedWallet]
    const isAutoSwitchWallet =
      wallet?.walletClientType === 'coinbase_wallet' || wallet?.walletClientType === 'privy'

    if (walletChainId !== selectedChain.id) {
      if (isAutoSwitchWallet) {
        // Add delay for auto-switching wallets to prevent flashing
        const timeout = setTimeout(() => {
          const currentWalletChainId = +wallets?.[selectedWallet]?.chainId?.split(':')[1]
          if (currentWalletChainId !== selectedChain.id) {
            setNetworkMismatch(true)
          }
        }, 1000)
        return () => clearTimeout(timeout)
      } else {
        setNetworkMismatch(true)
      }
    } else {
      setNetworkMismatch(false)
    }
  }, [walletChainId, selectedChain, selectedWallet, wallets])

  const walletChainKnown = getChainById(walletChainId)
  const walletNetworkLabel = (walletChainKnown?.name ?? `Chain ${walletChainId}`).replace(
    ' One',
    ''
  )
  const appNetworkLabel = (selectedChain.name ?? 'network').replace(' One', '')

  const alignAppToWalletChain = useCallback(() => {
    const c = getChainById(walletChainId)
    if (!c) return
    setSelectedChain(c)
    setNetworkMismatch(false)
  }, [walletChainId, setSelectedChain])

  const switchWalletToAppChain = useCallback(async () => {
    const w = wallets[selectedWallet]
    if (!w || typeof w.switchChain !== 'function') {
      toast.error('Could not switch network in your wallet.')
      return
    }
    try {
      await w.switchChain(selectedChain.id)
      setNetworkMismatch(false)
    } catch (err: any) {
      if (err?.code === 4902 || err?.message?.includes('Unrecognized chain')) {
        const ok = await addNetworkToWallet(selectedChain)
        if (ok) {
          try {
            await w.switchChain(selectedChain.id)
            setNetworkMismatch(false)
          } catch {
            /* user rejected */
          }
        }
      } else if (err?.code !== 4001) {
        toast.error('Failed to switch network. Please try again.')
      }
    }
  }, [wallets, selectedWallet, selectedChain])

  //detect outside click
  function handleClickOutside({ target }: any) {
    if (
      target.closest('#privy-connect-wallet-dropdown') ||
      target.closest('#privy-connect-wallet') ||
      target.closest('#privy-modal-content') ||
      target.closest('#headlessui-dialog-panel') ||
      target.closest('#send-modal-backdrop') ||
      target.closest('.network-dropdown-container')
    )
      return
    setEnabled(false)
    setNetworkDropdownOpen(false)
  }
  useEffect(() => {
    if (enabled) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [enabled])

  return (
    <>
      {isSignedIn ? (
        <div className="w-full">
          <div
            id="privy-connect-wallet"
            className="relative z-[10] flex cursor-pointer flex-col flex-wrap items-right justify-center rounded-full border border-white/[0.12] bg-white/[0.06] px-4 py-2 font-lato text-white transition-colors duration-200 hover:bg-white/[0.1] md:w-[175px] md:full"
            onClick={(e: any) => {
              setEnabled(!enabled)
            }}
          >
            {/*Address and Toggle open/close button*/}
            <div className="flex items-center w-full h-full justify-between">
              <p className="text-xs">
                {ens
                  ? ens
                  : displayAddress
                  ? `${displayAddress.slice(0, 6)}...${displayAddress.slice(-4)}`
                  : 'Connecting…'}
              </p>
              <ChevronDownIcon
                className={`w-4 h-4 text-black dark:text-white cursor-pointer transition-all duration-150 ${
                  enabled ? 'rotate-180' : ''
                }`}
              />
            </div>
          </div>

          {/* Portal dropdown to avoid clipping */}
          {enabled &&
            createPortal(
              <div
                id="privy-connect-wallet-dropdown"
                className="fixed top-20 left-4 right-4 z-[9999] flex max-h-[80vh] w-auto animate-fadeIn flex-col overflow-y-auto rounded-md border border-white/[0.08] bg-[#0b1020] p-6 text-sm text-white shadow-[0_16px_40px_rgba(0,0,0,0.45)] scrollbar-hide sm:left-auto sm:w-[360px]"
              >
                {sendModalEnabled && (
                  <SendModal
                    account={account}
                    selectedChain={selectedChain}
                    setEnabled={setSendModalEnabled}
                    networkIcon={<NetworkIcon />}
                    nativeBalance={nativeBalance}
                    tokens={walletTokens}
                  />
                )}

                {displayAddress && (
                  <FundOnrampModal
                    enabled={fundModalOpen}
                    setEnabled={setFundModalOpen}
                    address={displayAddress}
                    selectedChain={selectedChain}
                    ethAmount={0}
                    context="wallet-fund"
                    allowAmountInput
                  />
                )}

                {displayAddress && (
                  <SwapModal enabled={swapModalOpen} setEnabled={setSwapModalOpen} />
                )}

                {/* Header Section */}
                <div className="flex items-center justify-between mb-5">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center shadow-lg">
                      <WalletIcon className="w-5 h-5 text-white" />
                    </div>
                    <div className="flex-1">
                      <h3 className="text-lg font-semibold text-white">Wallet</h3>
                      {displayAddress && (
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(displayAddress)
                            toast.success('Address copied to clipboard.')
                          }}
                          className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-white transition-colors group"
                        >
                          <span className="font-mono">
                            {ens || `${displayAddress.slice(0, 6)}...${displayAddress.slice(-4)}`}
                          </span>
                          <ClipboardDocumentIcon className="w-3.5 h-3.5 group-hover:text-blue-400" />
                        </button>
                      )}
                    </div>
                  </div>
                  <button
                    className="p-2 hover:bg-white/10 rounded-lg transition-all duration-200 flex-shrink-0"
                    onClick={() => setEnabled(false)}
                  >
                    <XMarkIcon className="w-5 h-5 text-gray-400 hover:text-white transition-colors" />
                  </button>
                </div>

                {/* Network Selection */}
                <div className="network-dropdown-container relative">
                  <div
                    className="bg-white/5 rounded-lg p-4 mb-5 border border-white/10 hover:bg-white/10 hover:border-white/20 transition-all duration-200 cursor-pointer group"
                    onClick={() => setNetworkDropdownOpen(!networkDropdownOpen)}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 rounded-lg overflow-hidden bg-white/10 p-1.5 flex items-center justify-center group-hover:scale-105 transition-transform duration-200">
                          <Image
                            src={`/icons/networks/${chainSlug}.svg`}
                            width={20}
                            height={20}
                            alt="Network Icon"
                            className="object-contain"
                          />
                        </div>
                        <div>
                          <p className="text-gray-400 text-xs font-medium uppercase tracking-wider">
                            Network
                          </p>
                          <span className="text-white font-semibold group-hover:text-blue-300 transition-colors">
                            {selectedChain.name}
                          </span>
                        </div>
                      </div>
                      <ChevronDownIcon
                        className={`w-5 h-5 text-gray-400 group-hover:text-white transition-all duration-200 ${
                          networkDropdownOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                  </div>

                  {/* Custom Network Dropdown */}
                  {networkDropdownOpen && (
                    <div className="absolute top-full -mt-6 w-full bg-gray-900 border border-white/30 rounded-lg shadow-2xl z-[10000] max-h-48 overflow-y-auto py-1">
                      {availableChains.map((chain) => (
                        <button
                          key={chain.id}
                          type="button"
                          className="w-full flex items-center space-x-3 px-3 py-2.5 mx-1 hover:bg-purple-500/30 transition-all duration-200 text-left rounded-lg min-h-[48px]"
                          onClick={() => {
                            setSelectedChain(chain)
                            setNetworkDropdownOpen(false)
                          }}
                        >
                          <div className="w-5 h-5 flex items-center justify-center flex-shrink-0">
                            <Image
                              src={`/icons/networks/${getChainSlug(chain)}.svg`}
                              width={20}
                              height={20}
                              alt={chain.name || 'Chain'}
                              className="object-contain w-full h-full"
                            />
                          </div>
                          <span className="font-medium text-white flex-1 transition-colors">
                            {chain.name || 'Unknown Network'}
                            {chain === arbitrum && (
                              <span className="ml-2 text-gray-400 text-xs font-medium uppercase tracking-wider">
                                (Recommended)
                              </span>
                            )}
                          </span>
                          {chain.id === selectedChain.id && (
                            <div className="w-2 h-2 bg-blue-400 rounded-full flex-shrink-0 shadow-lg"></div>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {networkMistmatch ? (
                  <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 mb-6">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center space-x-3">
                        <div className="w-2 h-2 bg-red-400 rounded-full animate-pulse shadow-lg"></div>
                        <p className="text-red-300 font-semibold">Network Mismatch</p>
                      </div>
                      <button
                        type="button"
                        className="p-1.5 hover:bg-red-500/20 rounded-lg transition-all duration-200 group"
                        onClick={() => setNetworkMismatch(false)}
                        aria-label="Dismiss"
                      >
                        <XMarkIcon className="w-4 h-4 text-red-400 group-hover:text-red-300 transition-colors" />
                      </button>
                    </div>
                    <p className="text-gray-300 text-sm mb-4">
                      Your wallet is on{' '}
                      <span className="font-medium text-white">{walletNetworkLabel}</span>, but the
                      app is set to{' '}
                      <span className="font-medium text-white">{appNetworkLabel}</span>. Match the
                      app to your wallet, or switch your wallet to the app network.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-3">
                      {walletChainKnown ? (
                        <button
                          type="button"
                          className="flex-1 bg-gradient-to-r from-emerald-600 to-teal-600 text-white py-2.5 px-4 rounded-lg font-medium hover:from-emerald-500 hover:to-teal-500 transition-all duration-200 shadow-lg"
                          onClick={() => alignAppToWalletChain()}
                        >
                          Use {walletNetworkLabel}
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="flex-1 bg-gradient-to-r from-red-500 to-pink-500 text-white py-2.5 px-4 rounded-lg font-medium hover:from-red-600 hover:to-pink-600 transition-all duration-200 shadow-lg"
                        onClick={() => void switchWalletToAppChain()}
                      >
                        Switch wallet to {appNetworkLabel}
                      </button>
                    </div>
                    {!walletChainKnown ? (
                      <p className="text-gray-500 text-xs mt-3">
                        This wallet network is not in the MoonDAO network list. Switch your wallet
                        to {appNetworkLabel} to continue.
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <div className="space-y-4 mb-6">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-gray-400 font-semibold text-xs uppercase tracking-wider">
                        Balances
                      </h4>
                      {type === 'mobile' && (
                        <div>
                          <CitizenProfileLink />
                        </div>
                      )}
                    </div>

                    <div className="space-y-2 max-h-60 overflow-y-auto scrollbar-hide pr-1">
                      {/* Native Token Balance - Always show first */}
                      <div className="bg-white/5 rounded-lg p-3 border border-white/10 transition-all duration-200 cursor-default">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-3">
                            <div className="w-8 h-8 rounded-full overflow-hidden bg-white/5 p-1 flex items-center justify-center">
                              <NativeTokenIcon />
                            </div>
                            <div>
                              <p className="font-medium text-white">
                                {selectedNativeToken[chainSlug]}
                              </p>
                              <p className="text-gray-400 text-xs">Native Token</p>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="font-semibold text-white">
                              {Number(nativeBalance).toFixed(4)}
                            </p>
                            <p className="text-gray-400 text-xs">
                              {selectedNativeToken[chainSlug]}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* $OVERVIEW Balance - Always show on Arbitrum */}
                      <div className="bg-white/5 rounded-lg p-3 border border-white/10 transition-all duration-200 cursor-default">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-3">
                            <div className="w-8 h-8 rounded-full overflow-hidden bg-white/5 p-1 flex items-center justify-center">
                              <div className="w-6 h-6 bg-gradient-to-r from-indigo-500 to-cyan-500 rounded-full flex items-center justify-center text-white text-xs font-bold">
                                O
                              </div>
                            </div>
                            <div>
                              <p className="font-medium text-white">OVERVIEW</p>
                              <p className="text-gray-400 text-xs">Arbitrum</p>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="font-semibold text-white">
                              {overviewBalance != null && Number.isFinite(overviewBalance)
                                ? overviewBalance.toLocaleString(undefined, {
                                    maximumFractionDigits: 2,
                                  })
                                : '...'}
                            </p>
                            <p className="text-gray-400 text-xs">OVERVIEW</p>
                          </div>
                        </div>
                      </div>

                      {/* Loading State */}
                      {tokensLoading && (
                        <div className="bg-white/5 rounded-lg p-3 border border-white/10">
                          <div className="flex items-center justify-center space-x-2 text-gray-400">
                            <div className="w-4 h-4 border-2 border-gray-400/30 border-t-gray-400 rounded-full animate-spin"></div>
                            <span className="text-sm">Loading tokens...</span>
                          </div>
                        </div>
                      )}

                      {/* Error State */}
                      {tokensError && (
                        <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3">
                          <p className="text-red-400 text-sm">{tokensError}</p>
                        </div>
                      )}

                      {/* Dynamic Token Balances */}
                      {walletTokens.map((token: any, index: number) => (
                        <div
                          key={`${token.contractAddress}-${index}`}
                          className="bg-white/5 rounded-lg p-3 border border-white/10 transition-all duration-200 cursor-default"
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-3">
                              <div className="w-8 h-8 rounded-full overflow-hidden bg-white/5 p-1 flex items-center justify-center">
                                {getTokenIcon(token.symbol, token.contractAddress)}
                              </div>
                              <div>
                                <p className="font-medium text-white">{token.symbol}</p>
                                <p className="text-gray-400 text-xs">{token.name}</p>
                              </div>
                            </div>
                            <div className="text-right">
                              <p className="font-semibold text-white">
                                {token.formattedBalance < 0.01
                                  ? token.formattedBalance.toExponential(2)
                                  : token.formattedBalance.toLocaleString(undefined, {
                                      minimumFractionDigits: 0,
                                      maximumFractionDigits: 6,
                                    })}
                              </p>
                              <p className="text-gray-400 text-xs">{token.symbol}</p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Wallet Actions */}
                <div className="mb-6">
                  <h4 className="text-gray-400 font-semibold text-xs uppercase tracking-wider mb-3">
                    Quick Actions
                  </h4>
                  <div
                    className={`grid ${
                      wallets[selectedWallet]?.walletClientType === 'privy'
                        ? 'grid-cols-5'
                        : 'grid-cols-4'
                    } gap-2 md:gap-3`}
                  >
                    <WalletAction
                      id="wallet-fund-action"
                      label="Fund"
                      icon={<PlusIcon width={20} height={20} />}
                      onClick={openFundModal}
                    />
                    <WalletAction
                      id="wallet-send-action"
                      label="Send"
                      icon={<ArrowUpRightIcon width={20} height={20} />}
                      onClick={() => {
                        setSendModalEnabled(true)
                      }}
                    />
                    {wallets[selectedWallet]?.walletClientType === 'privy' && (
                      <WalletAction
                        id="wallet-swap-action"
                        label="Swap"
                        icon={<ArrowsRightLeftIcon width={20} height={20} />}
                        onClick={() => setSwapModalOpen(true)}
                      />
                    )}
                    <WalletAction
                      id="wallet-add-wallet-action"
                      label="Add"
                      icon={<WalletIcon width={20} height={20} />}
                      onClick={() => {
                        connectWallet()
                      }}
                    />
                    {wallets[selectedWallet]?.walletClientType === 'privy' && (
                      <WalletAction
                        id="wallet-export-action"
                        label="Export"
                        icon={<ArrowDownOnSquareIcon width={20} height={20} />}
                        onClick={() => {
                          exportWallet().catch(() => {
                            toast.error('Please select a privy wallet to export.')
                          })
                        }}
                      />
                    )}
                  </div>
                </div>

                {/* Connected Wallets */}
                <div className="mb-6">
                  <h4 className="text-gray-400 font-semibold text-xs uppercase tracking-wider mb-3">
                    Connected Wallets
                  </h4>
                  <div className="space-y-2">
                    {wallets?.map((wallet, i) => (
                      <div
                        key={`wallet-${i}`}
                        className={`p-3 rounded-lg border transition-all duration-200 cursor-pointer ${
                          selectedWallet === i
                            ? 'bg-gradient-to-r from-blue-500/20 to-purple-500/20 border-blue-500/40 shadow-lg'
                            : 'bg-white/5 border-white/10 hover:bg-white/10'
                        }`}
                        onClick={() => setSelectedWallet(i)}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-3">
                            <div
                              className={`w-3 h-3 rounded-full ${
                                selectedWallet === i ? 'bg-blue-500' : 'bg-gray-500'
                              }`}
                            ></div>
                            <div>
                              <p className="font-medium text-white capitalize">
                                {wallet?.walletClientType}
                              </p>
                              <p className="text-gray-400 text-xs font-mono">
                                {wallet?.address.slice(0, 6)}...
                                {wallet?.address.slice(-4)}
                              </p>
                            </div>
                          </div>
                          {wallet.walletClientType !== 'metamask' &&
                            wallet.walletClientType !== 'privy' && (
                              <button
                                className="p-1 hover:bg-red-500/20 rounded text-red-400 hover:text-red-300 transition-colors"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  wallet.disconnect()
                                }}
                              >
                                <XMarkIcon className="w-4 h-4" />
                              </button>
                            )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                {/* Account Management */}
                <div className="border-t border-white/10 pt-4">
                  <LinkAccounts user={user} />
                  <button
                    className="w-full mt-4 bg-gradient-to-r from-red-500 to-pink-500 hover:from-red-600 hover:to-pink-600 text-white py-2.5 px-4 rounded-lg font-semibold transition-all duration-200 transform hover:scale-105 shadow-lg"
                    onClick={async () => {
                      // Disconnect the thirdweb-side wallet first so hooks like
                      // useActiveAccount() immediately stop returning the old
                      // address. Without this, the previously connected wallet
                      // can leak into pages (e.g. CitizenTier) and make the app
                      // think the signed-out user is still a citizen.
                      if (activeWallet) {
                        try {
                          disconnectThirdwebWallet(activeWallet)
                        } catch (err) {
                          console.warn('Failed to disconnect thirdweb wallet:', err)
                        }
                      }
                      wallets.forEach((wallet) => wallet.disconnect())
                      clearAllCitizenCache()
                      await logout()
                    }}
                  >
                    Log Out
                  </button>
                </div>
              </div>,
              document.body
            )}
        </div>
      ) : (
        <div className="w-full">
          <button
            type="button"
            id={type === 'mobile' ? 'sign-in-button-mobile' : 'sign-in-button'}
            onPointerEnter={warmUpWallet}
            onFocus={warmUpWallet}
            onClick={() => {
              void openLogin()
            }}
            className={`inline-flex items-center justify-center whitespace-nowrap rounded-full border border-white/25 text-white/90 transition-colors duration-150 hover:border-white/50 hover:text-white ${
              type === 'mobile'
                ? 'h-11 px-4 text-sm font-semibold'
                : 'h-9 px-4 text-[13px] font-semibold'
            }`}
          >
            Sign in
          </button>
        </div>
      )}
    </>
  )
}
