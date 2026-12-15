import { useEffect, useRef, useState } from 'react'
import { OnrampAsset } from '@/lib/onramp/assets'
import { CBOnramp } from '../coinbase/CBOnramp'
import { MoonPayOnramp } from '../moonpay/MoonPayOnramp'

export type OnrampProvider = 'moonpay' | 'coinbase'
export type { OnrampAsset }

interface FundOnrampProps {
  address: string
  selectedChain: any
  /**
   * Crypto amount to purchase. Interpreted as the selected `asset` (ETH by
   * default, or USDC when `asset="USDC"`). Kept as `ethAmount` for backward
   * compatibility with existing callers.
   */
  ethAmount: number
  /** Crypto to purchase. Defaults to ETH (native). Pass 'USDC' for marketplace. */
  asset?: OnrampAsset
  fullWidth?: boolean
  isWaitingForGasEstimate?: boolean
  onExit?: () => void
  /** Forces a provider. When omitted, auto-selects by region: Coinbase for US
   *  users, MoonPay for everyone else. */
  defaultProvider?: OnrampProvider

  // MoonPay-specific
  moonPayReturnPath?: string
  onMoonPayBeforeOpen?: () => Promise<void>
  onMoonPayPurchaseSubmitted?: () => void
  checkBalanceSufficient?: () => Promise<boolean>
  onBalanceSufficient?: () => void
  refetchBalance?: () => Promise<void>
  pollIntervalMs?: number
  pollMaxMinutes?: number

  // Coinbase-specific
  coinbaseRedirectUrl?: string
  onCoinbaseBeforeNavigate?: () => Promise<void>
  /** In-app Coinbase (Apple/Google Pay) success handler. When provided, a
   *  successful purchase stays on the same screen and calls this instead of
   *  reloading — the caller polls for funds and reveals its own action. */
  onCoinbaseSuccessInApp?: () => void
  onCoinbaseQuoteCalculated?: (
    ethAmount: number,
    paymentSubtotal: number,
    paymentTotal: number,
    totalFees: number
  ) => void
  allowAmountInput?: boolean
  /** Fires once the region default is known, and again if the visitor switches. */
  onProviderChange?: (provider: OnrampProvider) => void
}

/**
 * Combined fiat onramp. Defaults to Coinbase (Apple/Google Pay) for US users
 * and MoonPay for everyone else. The user can always switch manually.
 */
export function FundOnramp({
  address,
  selectedChain,
  ethAmount,
  asset = 'ETH',
  fullWidth = false,
  isWaitingForGasEstimate = false,
  onExit,
  defaultProvider,
  moonPayReturnPath,
  onMoonPayBeforeOpen,
  onMoonPayPurchaseSubmitted,
  checkBalanceSufficient,
  onBalanceSufficient,
  refetchBalance,
  pollIntervalMs,
  pollMaxMinutes,
  coinbaseRedirectUrl,
  onCoinbaseBeforeNavigate,
  onCoinbaseSuccessInApp,
  onCoinbaseQuoteCalculated,
  allowAmountInput = false,
  onProviderChange,
}: FundOnrampProps) {
  // Start with the caller's override (if any), otherwise 'moonpay' until
  // region detection resolves.
  const [provider, setProvider] = useState<OnrampProvider>(defaultProvider ?? 'moonpay')
  // The initial provider is a placeholder until region detection settles, so
  // analytics must not treat that placeholder as the opened provider.
  const [providerReady, setProviderReady] = useState(Boolean(defaultProvider))
  // Track whether the user has manually switched so we don't override them.
  const userSwitchedRef = useRef(false)
  const [isUS, setIsUS] = useState<boolean | null>(null)

  useEffect(() => {
    // Only auto-select when the caller hasn't forced a defaultProvider.
    if (defaultProvider) {
      setProviderReady(true)
      return
    }
    let cancelled = false
    fetch('/api/coinbase/region')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || userSwitchedRef.current) return
        // US → Coinbase (Apple/Google Pay); everyone else → MoonPay
        setIsUS(data ? !!data.isUS : false)
        setProvider(data?.isUS ? 'coinbase' : 'moonpay')
      })
      .catch(() => {
        if (!cancelled) setIsUS(false)
      })
      .finally(() => {
        if (!cancelled) setProviderReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [defaultProvider])

  useEffect(() => {
    if (!providerReady) return
    onProviderChange?.(provider)
  }, [provider, providerReady, onProviderChange])

  const handleSetProvider = (p: OnrampProvider) => {
    userSwitchedRef.current = true
    setProvider(p)
  }

  const shellWidthClass = fullWidth ? 'w-full' : 'w-full max-w-md mx-auto'

  const moonPayButton = (
    <button
      key="moonpay"
      type="button"
      data-testid="onramp-select-moonpay"
      onClick={() => handleSetProvider('moonpay')}
      aria-pressed={provider === 'moonpay'}
      className={`relative flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-all duration-200 ${
        provider === 'moonpay'
          ? 'border-indigo-400/60 bg-indigo-500/15 ring-2 ring-indigo-500/40'
          : 'border-white/10 bg-white/5 hover:bg-white/10'
      }`}
    >
      <span className="text-sm font-semibold text-white">MoonPay</span>
      <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
        Recommended
      </span>
    </button>
  )
  const coinbaseButton = (
    <button
      key="coinbase"
      type="button"
      data-testid="onramp-select-coinbase"
      onClick={() => handleSetProvider('coinbase')}
      aria-pressed={provider === 'coinbase'}
      className={`relative flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-all duration-200 ${
        provider === 'coinbase'
          ? 'border-blue-400/60 bg-blue-500/15 ring-2 ring-blue-500/40'
          : 'border-white/10 bg-white/5 hover:bg-white/10'
      }`}
    >
      <span className="text-sm font-semibold text-white">Coinbase</span>
      <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
        Have an account?
      </span>
    </button>
  )
  // The recommended provider (the region default) is shown first / on the left.
  const orderedProviderButtons = [moonPayButton, coinbaseButton]

  // Rendered just beneath the embedded provider's "Fund Wallet" header so the
  // user picks how to pay after they see what they're funding. US users only
  // get Coinbase (Apple/Google Pay) by default — no upfront provider toggle,
  // just an informational line. Coinbase's guest/debit-card checkout was
  // deprecated, so anyone who can't use Apple/Google Pay is offered two ways
  // out inside CBHeadlessOnramp itself: sign into an existing Coinbase
  // account, or switch to MoonPay (below) for a card without an account.
  const providerSelector = isUS ? (
    <div data-testid="onramp-provider-select" className="p-4 space-y-3 border-b border-white/10">
      <p className="text-gray-300/80 text-xs leading-relaxed">
        Pay with Apple Pay or Google Pay — no account needed.
      </p>
    </div>
  ) : (
    <div data-testid="onramp-provider-select" className="p-4 space-y-3 border-b border-white/10">
      <p className="text-gray-400 font-semibold text-xs uppercase tracking-wider">
        Choose how to pay
      </p>
      <div className="grid grid-cols-2 gap-2">{orderedProviderButtons}</div>

      {provider === 'coinbase' ? (
        <p className="text-gray-300/80 text-xs leading-relaxed">
          Outside the US, you&apos;ll be redirected to Coinbase to pay — best if you already have a
          Coinbase account. No account?{' '}
          <button
            type="button"
            onClick={() => handleSetProvider('moonpay')}
            className="underline font-semibold text-emerald-300 hover:text-emerald-200"
          >
            MoonPay
          </button>{' '}
          needs none and is recommended for your region.
        </p>
      ) : (
        <p className="text-gray-300/80 text-xs leading-relaxed">
          Recommended for your region. Pay with a debit/credit card, Apple Pay, Google Pay, or bank
          transfer — no account needed.
        </p>
      )}
    </div>
  )

  return (
    <div
      className={`${shellWidthClass} bg-gray-900 bg-gradient-to-br from-gray-900 via-blue-900/30 to-purple-900/20 border border-white/10 rounded-2xl shadow-2xl text-white overflow-hidden`}
    >
      {/* Selected provider (embedded so it shares this single card). The
          provider selector renders inside, just below the "Add Funds" header. */}
      {provider === 'moonpay' ? (
        <MoonPayOnramp
          embedded
          fullWidth
          headerSlot={providerSelector}
          address={address}
          selectedChain={selectedChain}
          ethAmount={ethAmount}
          asset={asset}
          isWaitingForGasEstimate={isWaitingForGasEstimate}
          onExit={onExit}
          returnPath={moonPayReturnPath}
          onBeforeOpen={onMoonPayBeforeOpen}
          onPurchaseSubmitted={onMoonPayPurchaseSubmitted}
          checkBalanceSufficient={checkBalanceSufficient}
          onBalanceSufficient={onBalanceSufficient}
          refetchBalance={refetchBalance}
          pollIntervalMs={pollIntervalMs}
          pollMaxMinutes={pollMaxMinutes}
        />
      ) : (
        <CBOnramp
          embedded
          fullWidth
          headerSlot={providerSelector}
          initialIsUS={isUS}
          address={address}
          selectedChain={selectedChain}
          ethAmount={ethAmount}
          asset={asset}
          isWaitingForGasEstimate={isWaitingForGasEstimate}
          onExit={onExit}
          allowAmountInput={allowAmountInput}
          onQuoteCalculated={onCoinbaseQuoteCalculated}
          onBeforeNavigate={onCoinbaseBeforeNavigate}
          onHeadlessSuccessInApp={onCoinbaseSuccessInApp}
          redirectUrl={coinbaseRedirectUrl}
          onUnsupported={() => handleSetProvider('moonpay')}
        />
      )}
    </div>
  )
}
