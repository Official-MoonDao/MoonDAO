import {
  ArrowsRightLeftIcon,
  ArrowUpRightIcon,
  ChevronDownIcon,
  ClipboardDocumentIcon,
  PlusIcon,
  WalletIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline'
import { CHAIN_TOKEN_NAMES, OVERVIEW_TOKEN_ADDRESS } from 'const/config'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useContext, useEffect, useRef, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'
import toast from 'react-hot-toast'
import { clearAllCitizenCache } from '../../lib/citizen/CitizenProvider'
import PrivyWalletContext from '../../lib/privy/privy-wallet-context'
import { useNativeBalance } from '../../lib/thirdweb/hooks/useNativeBalance'
import { selectedNativeToken } from '../../lib/tokens/nativeTokenSymbols'
import { useENS } from '../../lib/utils/hooks/useENS'
import CitizenContext from '@/lib/citizen/citizen-context'
import { citizenProfileHref } from '@/lib/citizen/profile'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { arbitrum } from '@/lib/rpc/chains'
import { addNetworkToWallet } from '@/lib/thirdweb/addNetworkToWallet'
import { getChainById, getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import client from '@/lib/thirdweb/client'
import { useWalletBalance } from '@/lib/tokens/hooks/useWalletBalance'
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
import { formatBalance, networkName, shortAddress, walletName } from '@/lib/wallet/walletDisplay'
import { LinkAccounts } from './LinkAccounts'
import NetworkSelect from './NetworkSelect'
import TokenIcon from './TokenIcon'
import WalletAction from './WalletAction'
import home from '../home/citizen/CitizenHome.module.css'
import form from '../layout/Form.module.css'
import styles from './Wallet.module.css'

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

/** Past this many, the rest wait behind a button. */
const TOKENS_SHOWN = 5

/** These open over the menu. Their clicks and keys are not for it. */
const ON_TOP =
  '[data-site-dialog], #send-modal-backdrop, #swap-modal, [data-onramp-dialog], #privy-dialog, #privy-modal-content, #headlessui-dialog-panel'

type BalanceLineProps = {
  symbol: string
  /** Tells apart two tokens that use the same symbol. */
  name?: string
  note?: string
  /** Leave out while it isn't known. */
  value?: number
  loading?: boolean
  main?: boolean
}

function BalanceLine({ symbol, name, note, value, loading, main }: BalanceLineProps) {
  return (
    <li className={main ? styles.main : undefined}>
      <TokenIcon symbol={symbol} />
      <span className={styles.lineName}>
        {symbol}
        {note && <span className="sr-only"> on {note}</span>}
        {name && name !== symbol && <small>{name}</small>}
      </span>
      {value !== undefined ? (
        <span className={styles.amount}>{formatBalance(value)}</span>
      ) : (
        <span className={styles.lineNote}>{loading ? 'Loading…' : 'Could not load'}</span>
      )}
    </li>
  )
}

export function PrivyConnectWallet({ citizenContract, type }: PrivyConnectWalletProps) {
  const { selectedWallet, setSelectedWallet } = useContext(PrivyWalletContext)
  const { selectedChain, setSelectedChain }: any = useContext(ChainContextV5)
  const chainSlug = getChainSlug(selectedChain)
  const [networkMistmatch, setNetworkMismatch] = useState(false)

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
  const { citizen } = useContext(CitizenContext)
  const profileHref = citizenProfileHref(citizen)
  const [walletChainId, setWalletChainId] = useState<number | undefined>()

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

  const [allTokens, setAllTokens] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  const { nativeBalance, walletChain } = useNativeBalance()

  const {
    tokens: walletTokens,
    loading: tokensLoading,
    error: tokensError,
    refetch: refetchTokens,
  } = useWalletTokens(displayAddress, chainSlug)

  // The wallet answers for the network it is on. For any other, or when it doesn't answer,
  // the network itself is asked.
  const walletAnswers = nativeBalance !== undefined && walletChain?.id === selectedChain.id
  const networkBalance = useWalletBalance({
    client,
    address: enabled && !walletAnswers ? displayAddress : undefined,
    chain: selectedChain,
  })
  const nativeShown = walletAnswers
    ? nativeBalance
    : networkBalance.data && Number(networkBalance.data.displayValue)
  const nativeSymbol = selectedNativeToken[chainSlug] ?? CHAIN_TOKEN_NAMES[chainSlug] ?? 'ETH'

  // The first keeps the figure fresh. The second is the same read, and knows if it failed.
  const overviewWatched = useWatchTokenBalance(arbitrum, OVERVIEW_TOKEN_ADDRESS)
  const overviewRead = useWalletBalance({
    client,
    address: enabled ? displayAddress : undefined,
    chain: arbitrum,
    tokenAddress: OVERVIEW_TOKEN_ADDRESS,
  })
  const overviewBalance =
    overviewWatched ?? (overviewRead.data && Number(overviewRead.data.displayValue))

  // OVERVIEW has its own line.
  const otherTokens = walletTokens.filter(
    (token: any) => token.contractAddress?.toLowerCase() !== OVERVIEW_TOKEN_ADDRESS.toLowerCase()
  )
  const tokensShown = allTokens ? otherTokens : otherTokens.slice(0, TOKENS_SHOWN)

  const openFundModal = () => {
    if (!displayAddress) {
      return toast.error('Please sign in.')
    }
    setFundModalOpen(true)
  }

  const copyAddress = async () => {
    if (!displayAddress) return
    try {
      await navigator.clipboard.writeText(displayAddress)
      toast.success('Address copied.')
    } catch {
      toast.error(`Could not copy it. Your address is ${displayAddress}`)
    }
  }

  const closeMenu = useCallback(() => {
    setEnabled(false)
    toggle.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    const id = Number(wallets?.[selectedWallet]?.chainId?.split(':')[1])
    setWalletChainId(Number.isFinite(id) && id > 0 ? id : undefined)
  }, [wallets, selectedWallet])

  useEffect(() => {
    const wallet = wallets[selectedWallet]
    const isAutoSwitchWallet =
      wallet?.walletClientType === 'coinbase_wallet' || wallet?.walletClientType === 'privy'

    // No wallet has connected yet, so there is nothing to compare.
    if (walletChainId === undefined) {
      setNetworkMismatch(false)
    } else if (walletChainId !== selectedChain.id) {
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

  const walletChainKnown = walletChainId === undefined ? undefined : getChainById(walletChainId)
  const walletNetworkLabel = networkName(walletChainKnown ?? { id: walletChainId })
  const appNetworkLabel = networkName(selectedChain)

  const alignAppToWalletChain = useCallback(() => {
    const c = walletChainId === undefined ? undefined : getChainById(walletChainId)
    if (!c) return
    setSelectedChain(c)
    setNetworkMismatch(false)
  }, [walletChainId, setSelectedChain])

  const switchWalletToAppChain = useCallback(async () => {
    const w = wallets[selectedWallet]
    if (!w || typeof w.switchChain !== 'function') {
      toast.error('Could not switch your wallet. Change the network in your wallet instead.')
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
        toast.error('Your wallet did not switch network. Try again.')
      }
    }
  }, [wallets, selectedWallet, selectedChain])

  useEffect(() => {
    if (!enabled) return
    menu.current?.focus({ preventScroll: true })

    const onPress = ({ target }: MouseEvent) => {
      const pressed = target as Element
      if (!pressed.closest(`#privy-connect-wallet-dropdown, #privy-connect-wallet, ${ON_TOP}`)) {
        setEnabled(false)
      }
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector(ON_TOP)) closeMenu()
    }
    document.addEventListener('mousedown', onPress)
    // Ahead of a pop-up's own handler, which would have closed it by the time this looked.
    window.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onPress)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [enabled, closeMenu])

  const logOut = async () => {
    setLoggingOut(true)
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
    // One wallet that won't disconnect must not keep the person signed in.
    wallets.forEach((wallet) => {
      try {
        wallet.disconnect()
      } catch (err) {
        console.warn('Failed to disconnect wallet:', err)
      }
    })
    clearAllCitizenCache()
    try {
      await logout()
      setEnabled(false)
    } catch (err) {
      console.error('Logout failed:', err)
      toast.error('Could not log you out. Check your connection and try again.')
    } finally {
      setLoggingOut(false)
    }
  }

  if (!isSignedIn) {
    return (
      <button
        type="button"
        id={type === 'mobile' ? 'sign-in-button-mobile' : 'sign-in-button'}
        onPointerEnter={warmUpWallet}
        onFocus={warmUpWallet}
        onClick={() => {
          void openLogin()
        }}
        className={`${home.ghost} ${styles.signIn}`}
      >
        Sign in
      </button>
    )
  }

  const usesMoonDaoWallet = wallets[selectedWallet]?.walletClientType === 'privy'
  // With an empty slot selected, the site falls back to the MoonDAO wallet, then the first one.
  const privyIndex = wallets.findIndex((wallet) => wallet.walletClientType === 'privy')
  const walletInUse = wallets[selectedWallet] ? selectedWallet : Math.max(privyIndex, 0)

  return (
    <>
      <button
        ref={toggle}
        type="button"
        id="privy-connect-wallet"
        className={styles.toggle}
        aria-expanded={enabled}
        aria-controls="privy-connect-wallet-dropdown"
        onClick={() => setEnabled(!enabled)}
        aria-label={`Wallet ${ens || (displayAddress ? shortAddress(displayAddress) : '')}`.trim()}
      >
        <WalletIcon className={styles.icon} width={22} height={22} strokeWidth={1.8} aria-hidden />
        <span>{ens || (displayAddress ? shortAddress(displayAddress) : 'Connecting…')}</span>
        <ChevronDownIcon width={16} height={16} strokeWidth={2.2} aria-hidden />
      </button>

      {/* Outside the header, which would cut it off. */}
      {enabled &&
        createPortal(
          <div
            ref={menu}
            id="privy-connect-wallet-dropdown"
            role="dialog"
            aria-labelledby="wallet-menu-title"
            tabIndex={-1}
            className={`${home.root} ${styles.menu}`}
          >
            {sendModalEnabled && (
              <SendModal
                account={account}
                selectedChain={selectedChain}
                setEnabled={setSendModalEnabled}
                nativeBalance={nativeBalance}
                walletChain={walletChain}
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

            {displayAddress && <SwapModal enabled={swapModalOpen} setEnabled={setSwapModalOpen} />}

            <div className={styles.head}>
              <div>
                <h2 id="wallet-menu-title" className={home.title}>
                  Wallet
                </h2>
                {ens && <p className={styles.name}>{ens}</p>}
                {displayAddress && (
                  <button
                    type="button"
                    className={styles.copy}
                    aria-label={`Copy your address, ${shortAddress(displayAddress)}`}
                    onClick={() => void copyAddress()}
                  >
                    {shortAddress(displayAddress)}
                    <ClipboardDocumentIcon width={20} height={20} aria-hidden />
                  </button>
                )}
              </div>
              <button
                type="button"
                className={styles.close}
                onClick={closeMenu}
                aria-label="Close wallet"
              >
                <XMarkIcon width={20} height={20} strokeWidth={2.2} aria-hidden />
              </button>
            </div>

            {networkMistmatch && (
              <div className={form.notice} data-tone="warn" role="status">
                <div className={styles.noticeHead}>
                  <p>
                    Your wallet is on <strong>{walletNetworkLabel}</strong>, but the site is set to{' '}
                    <strong>{appNetworkLabel}</strong>.
                    {!walletChainKnown &&
                      ` MoonDAO doesn’t use ${walletNetworkLabel}, so switch your wallet to continue.`}
                  </p>
                  <button
                    type="button"
                    className={styles.close}
                    onClick={() => setNetworkMismatch(false)}
                    aria-label="Dismiss"
                  >
                    <XMarkIcon width={18} height={18} strokeWidth={2.2} aria-hidden />
                  </button>
                </div>
                <div className={styles.noticeActions}>
                  <button
                    type="button"
                    className={form.small}
                    onClick={() => void switchWalletToAppChain()}
                  >
                    Switch wallet to {appNetworkLabel}
                  </button>
                  {walletChainKnown && (
                    <button
                      type="button"
                      className={form.small}
                      onClick={() => alignAppToWalletChain()}
                    >
                      Use {walletNetworkLabel}
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className={styles.doing}>
              <WalletAction
                id="wallet-fund-action"
                label="Add funds"
                icon={<PlusIcon strokeWidth={2} />}
                onClick={openFundModal}
              />
              <WalletAction
                id="wallet-send-action"
                label="Send"
                icon={<ArrowUpRightIcon strokeWidth={2} />}
                onClick={() => {
                  setSendModalEnabled(true)
                }}
              />
              {usesMoonDaoWallet && (
                <WalletAction
                  id="wallet-swap-action"
                  label="Swap"
                  icon={<ArrowsRightLeftIcon strokeWidth={2} />}
                  onClick={() => setSwapModalOpen(true)}
                />
              )}
            </div>

            <section className={styles.section} aria-label="Balances">
              <NetworkSelect
                id="wallet-network"
                label="Network"
                value={selectedChain}
                onChange={setSelectedChain}
              />
              <ul className={`${styles.lines} ${styles.balances}`}>
                <BalanceLine
                  main
                  symbol={nativeSymbol}
                  value={nativeShown}
                  loading={networkBalance.isLoading || !displayAddress}
                />
                <BalanceLine
                  symbol="OVERVIEW"
                  note={chainSlug === 'arbitrum' ? undefined : 'Arbitrum'}
                  value={overviewBalance}
                  loading={overviewRead.isLoading || !displayAddress}
                />
                {tokensShown.map((token: any) => (
                  <BalanceLine
                    key={token.contractAddress}
                    symbol={token.symbol}
                    name={token.name}
                    value={token.formattedBalance}
                  />
                ))}
              </ul>
              {tokensLoading && <p className={styles.message}>Loading your other tokens…</p>}
              {tokensError && (
                <p className={styles.message} role="status">
                  Could not load your other tokens on {appNetworkLabel}.
                  <button
                    type="button"
                    className={form.quiet}
                    onClick={() => void refetchTokens().catch(() => {})}
                  >
                    Try again
                  </button>
                </p>
              )}
              {otherTokens.length > TOKENS_SHOWN && !allTokens && (
                <button type="button" className={form.quiet} onClick={() => setAllTokens(true)}>
                  Show all {otherTokens.length} tokens
                </button>
              )}
            </section>

            <section className={styles.section}>
              <h3>{wallets.length > 1 ? 'Your wallets' : 'Your wallet'}</h3>
              {wallets.length === 0 && (
                <p className={styles.message}>No wallet is connected on this device yet.</p>
              )}
              <ul className={styles.lines}>
                {wallets.map((wallet, i) => {
                  const name = walletName(wallet.walletClientType, wallet.meta?.name)
                  const label = (
                    <span>
                      {name}
                      <small>{shortAddress(wallet.address)}</small>
                    </span>
                  )
                  return (
                    <li key={`${wallet.walletClientType}-${wallet.address}`}>
                      {wallets.length > 1 ? (
                        <label className={styles.pick}>
                          <input
                            type="radio"
                            name="wallet-in-use"
                            checked={walletInUse === i}
                            onChange={() => setSelectedWallet(i)}
                          />
                          {label}
                        </label>
                      ) : (
                        <div className={styles.pick}>{label}</div>
                      )}
                      {wallet.walletClientType !== 'metamask' &&
                        wallet.walletClientType !== 'privy' && (
                          <button
                            type="button"
                            className={form.small}
                            aria-label={`Disconnect ${name}`}
                            onClick={() => wallet.disconnect()}
                          >
                            Disconnect
                          </button>
                        )}
                    </li>
                  )
                })}
              </ul>
              <div className={styles.more}>
                <button
                  id="wallet-add-wallet-action"
                  type="button"
                  className={form.quiet}
                  onClick={() => {
                    connectWallet()
                  }}
                >
                  Connect another wallet
                </button>
                {usesMoonDaoWallet && (
                  <button
                    id="wallet-export-action"
                    type="button"
                    className={form.quiet}
                    onClick={() => {
                      exportWallet().catch(() => {
                        toast.error('Could not export your MoonDAO wallet. Try again.')
                      })
                    }}
                  >
                    Export wallet
                  </button>
                )}
              </div>
            </section>

            <LinkAccounts user={user} />

            <div className={form.actions}>
              {type === 'mobile' && profileHref && (
                <Link href={profileHref} className={home.ghost} onClick={() => setEnabled(false)}>
                  Your profile
                </Link>
              )}
              <button
                type="button"
                className={`${home.ghost} ${styles.logout}`}
                disabled={loggingOut}
                onClick={() => void logOut()}
              >
                {loggingOut ? 'Logging out…' : 'Log out'}
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  )
}
