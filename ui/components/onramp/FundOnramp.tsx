import { useEffect, useMemo, useRef, useState } from 'react'
import { isMoonPayExpressCountry, isMoonPayExpressEligible } from '@/lib/moonpay/express'
import { canUseMoonPayWidget } from '@/lib/moonpay/widget'
import { estimateOnrampFiatUsd, OnrampAsset } from '@/lib/onramp/assets'
import { matchesOnrampReturnIntent, readOnrampReturnIntent } from '@/lib/onramp/onrampReturn'
import {
  canPayWithApplePayQr,
  chooseDefaultOnrampProvider,
  detectAndroidDevice,
  detectMobileDevice,
  detectNativeApplePay,
  orderedOnrampProviders,
  type OnrampProvider,
} from '@/lib/onramp/providerSelection'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { detectInAppBrowser } from '@/lib/utils/inAppBrowser'
import { CBOnramp } from '../coinbase/CBOnramp'
import { MoonPayOnramp } from '../moonpay/MoonPayOnramp'
import { PrivyCardOnramp } from './PrivyCardOnramp'

export type { OnrampProvider, OnrampAsset }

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
  /** Forces a provider. When omitted, auto-selects by region and browser. */
  defaultProvider?: OnrampProvider
  /** Optional flow context (e.g. 'citizen', 'team', 'mission') for redirect recovery. */
  context?: string

  // Card / MoonPay (in-app modal & balance polling)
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
  /** In-app Coinbase (Apple Pay) success handler. When provided, a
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

interface OnrampRegion {
  isUS: boolean
  country: string | null
  state: string | null
}

/** A stalled price lookup must not leave the buyer without a default. */
const ETH_PRICE_TIMEOUT_MS = 5000

async function fetchJson(url: string, timeoutMs?: number): Promise<any> {
  const controller = new AbortController()
  const timer = timeoutMs ? setTimeout(() => controller.abort(), timeoutMs) : undefined
  try {
    const res = await fetch(url, { signal: controller.signal })
    return res.ok ? await res.json() : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Combined fiat onramp across Privy Card (Stripe US/EU + Meld global), MoonPay,
 * and Coinbase (Apple Pay / Coinbase account). Defaults by region and browser
 * capabilities while always letting the visitor switch with one click.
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
  context,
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
  const browserCaps = useMemo(() => {
    const hasNativeApplePay = detectNativeApplePay()
    const isAndroid = detectAndroidDevice()
    const isInAppBrowser =
      typeof navigator !== 'undefined' && Boolean(detectInAppBrowser(navigator.userAgent))
    return { hasNativeApplePay, isAndroid, isInAppBrowser, isMobile: detectMobileDevice() }
  }, [])

  const [provider, setProvider] = useState<OnrampProvider>(defaultProvider ?? 'card')
  const [providerReady, setProviderReady] = useState(Boolean(defaultProvider))
  const userSwitchedRef = useRef(false)
  const defaultChosenRef = useRef(false)
  const [region, setRegion] = useState<OnrampRegion | null>(null)
  /** Undefined while loading, null when the price is unavailable. */
  const [ethPriceUsd, setEthPriceUsd] = useState<number | null>()
  const [moonPayExpress, setMoonPayExpress] = useState(false)
  const [applePayQr, setApplePayQr] = useState(false)
  const [resumingCardSwap, setResumingCardSwap] = useState(false)
  const isUS = region ? region.isUS : null
  const country = region?.country ?? null

  // MoonPay's widget needs a fixed amount, so open-ended top-ups can't use it.
  const moonPayWidgetAvailable = !allowAmountInput && canUseMoonPayWidget(selectedChain?.id, asset)
  const needsEthPrice = !allowAmountInput && asset === 'ETH'

  useEffect(() => {
    let cancelled = false
    async function load() {
      const data = await fetchJson('/api/coinbase/region')
      if (cancelled) return
      const resolvedIsUS = Boolean(data?.isUS)
      setRegion({
        isUS: resolvedIsUS,
        country: typeof data?.country === 'string' ? data.country : resolvedIsUS ? 'US' : null,
        state: typeof data?.state === 'string' ? data.state : null,
      })
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!needsEthPrice) return
    let cancelled = false
    void fetchJson('/api/coinbase/eth-price', ETH_PRICE_TIMEOUT_MS).then((data) => {
      if (!cancelled) setEthPriceUsd(Number(data?.price) > 0 ? Number(data.price) : null)
    })
    return () => {
      cancelled = true
    }
  }, [needsEthPrice])

  // A Card payment that left the page may still owe a USDC -> ETH swap, and only
  // the Card flow can finish it.
  useEffect(() => {
    if (!address || !selectedChain) return
    const intent = readOnrampReturnIntent()
    if (!intent?.autoSwap) return
    const chainSlug = getChainSlug(selectedChain)
    if (!matchesOnrampReturnIntent(intent, { address, chainSlug, context })) return
    userSwitchedRef.current = true
    setResumingCardSwap(true)
    setProvider('card')
    setProviderReady(true)
  }, [address, selectedChain, context])

  // Choose once. The amount shrinks as funds arrive, and switching provider
  // then would unmount the one that is waiting for them.
  useEffect(() => {
    if (!region || defaultChosenRef.current) return
    const express = isMoonPayExpressEligible({
      widgetAvailable: moonPayWidgetAvailable,
      country: region.country,
      state: region.state,
      asset,
      cryptoAmount: ethAmount,
      ethPriceUsd,
    })
    const qrContext = { isUS: region.isUS, ...browserCaps }
    const qr = canPayWithApplePayQr({
      ...qrContext,
      usdAmount: estimateOnrampFiatUsd(ethAmount, asset, ethPriceUsd ?? undefined),
      openAmount: allowAmountInput,
    })
    const choice = chooseDefaultOnrampProvider({
      isUS: region.isUS,
      ...browserCaps,
      applePayQr: qr,
      moonPayExpress: express,
    })
    const amountPending =
      isWaitingForGasEstimate || ethAmount <= 0 || (needsEthPrice && ethPriceUsd === undefined)
    const amountDecides =
      (!allowAmountInput && canPayWithApplePayQr({ ...qrContext, openAmount: true })) ||
      (moonPayWidgetAvailable && isMoonPayExpressCountry(region.country) && choice !== 'coinbase')
    if (amountDecides && amountPending) return

    defaultChosenRef.current = true
    setApplePayQr(qr)
    setMoonPayExpress(express)
    if (!defaultProvider && !userSwitchedRef.current) setProvider(choice)
    setProviderReady(true)
  }, [
    region,
    ethPriceUsd,
    needsEthPrice,
    moonPayWidgetAvailable,
    allowAmountInput,
    asset,
    ethAmount,
    isWaitingForGasEstimate,
    browserCaps,
    defaultProvider,
  ])

  useEffect(() => {
    if (!providerReady) return
    onProviderChange?.(provider)
  }, [provider, providerReady, onProviderChange])

  const handleSetProvider = (p: OnrampProvider) => {
    userSwitchedRef.current = true
    setProvider(p)
    setProviderReady(true)
  }

  // Opening a payment window commits to that provider, even if the region or
  // amount is still loading. Commit before the callback runs: if opening fails,
  // a late default would replace the provider and hide its error.
  const handleBeforeOpen = async () => {
    userSwitchedRef.current = true
    await onMoonPayBeforeOpen?.()
  }

  const shellWidthClass = fullWidth ? 'w-full' : 'w-full max-w-md mx-auto'

  const orderedProviders = useMemo(
    () =>
      orderedOnrampProviders({
        defaultProvider: resumingCardSwap ? 'card' : undefined,
        isUS: Boolean(isUS),
        ...browserCaps,
        applePayQr,
        moonPayExpress,
      }),
    [isUS, browserCaps, applePayQr, moonPayExpress, resumingCardSwap]
  )
  const recommendedProvider = orderedProviders[0]

  const renderProviderButton = (p: OnrampProvider) => {
    const isRecommended = p === recommendedProvider
    const selected = provider === p

    if (p === 'card') {
      return (
        <button
          key="card"
          type="button"
          data-testid="onramp-select-card"
          onClick={() => handleSetProvider('card')}
          aria-pressed={selected}
          className={`relative flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition-all duration-200 ${
            selected
              ? 'border-blue-400/60 bg-blue-500/15 ring-2 ring-blue-500/40'
              : 'border-white/10 bg-white/5 hover:bg-white/10'
          }`}
        >
          <span className="text-sm font-semibold text-white">Card / Pay</span>
          <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
            {isRecommended ? 'Recommended' : 'Credit / Debit'}
          </span>
        </button>
      )
    }

    if (p === 'moonpay') {
      return (
        <button
          key="moonpay"
          type="button"
          data-testid="onramp-select-moonpay"
          onClick={() => handleSetProvider('moonpay')}
          aria-pressed={selected}
          className={`relative flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition-all duration-200 ${
            selected
              ? 'border-indigo-400/60 bg-indigo-500/15 ring-2 ring-indigo-500/40'
              : 'border-white/10 bg-white/5 hover:bg-white/10'
          }`}
        >
          <span className="text-sm font-semibold text-white">MoonPay</span>
          <span className="text-[10px] font-semibold uppercase tracking-wide text-indigo-200">
            {isRecommended ? 'Recommended' : 'Card / Bank'}
          </span>
        </button>
      )
    }

    return (
      <button
        key="coinbase"
        type="button"
        data-testid="onramp-select-coinbase"
        onClick={() => handleSetProvider('coinbase')}
        aria-pressed={selected}
        className={`relative flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition-all duration-200 ${
          selected
            ? 'border-blue-400/60 bg-blue-500/15 ring-2 ring-blue-500/40'
            : 'border-white/10 bg-white/5 hover:bg-white/10'
        }`}
      >
        <span className="text-sm font-semibold text-white">Coinbase</span>
        <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
          {applePayQr || (isUS && browserCaps.hasNativeApplePay) ? 'Apple Pay' : 'Account'}
        </span>
      </button>
    )
  }

  const providerSelector = (
    <div data-testid="onramp-provider-select" className="p-4 space-y-3 border-b border-white/10">
      <p className="text-gray-400 font-semibold text-xs uppercase tracking-wider">
        Choose how to pay
      </p>
      <div className="grid grid-cols-3 gap-2">{orderedProviders.map(renderProviderButton)}</div>

      {provider === 'card' ? (
        <p className="text-gray-300/80 text-xs leading-relaxed">
          Pay with credit or debit card, Apple Pay, or Google Pay — no exchange account needed.
          {applePayQr && (
            <>
              {' '}
              You may be asked for an SSN and ID. Have an iPhone?{' '}
              <button
                type="button"
                data-testid="onramp-apple-pay-qr"
                onClick={() => handleSetProvider('coinbase')}
                className="underline font-semibold text-emerald-300 hover:text-emerald-200"
              >
                Scan a code to use Apple Pay
              </button>{' '}
              with no SSN to start, for up to $500 a week.
            </>
          )}
        </p>
      ) : provider === 'coinbase' ? (
        isUS && browserCaps.hasNativeApplePay && !browserCaps.isInAppBrowser ? (
          <p className="text-gray-300/80 text-xs leading-relaxed">
            Pay with Apple Pay — no Coinbase account needed. Want to use a card directly? Switch to{' '}
            <button
              type="button"
              onClick={() => handleSetProvider('card')}
              className="underline font-semibold text-emerald-300 hover:text-emerald-200"
            >
              Card / Pay
            </button>{' '}
            above.
          </p>
        ) : (
          <p className="text-gray-300/80 text-xs leading-relaxed">
            {applePayQr
              ? 'Scan a code with your iPhone to use Apple Pay. No Coinbase account needed and no SSN to start, for up to $500 a week. No iPhone?'
              : 'Best if you already have a Coinbase account. No account?'}{' '}
            <button
              type="button"
              onClick={() => handleSetProvider('card')}
              className="underline font-semibold text-emerald-300 hover:text-emerald-200"
            >
              Card / Pay
            </button>{' '}
            or{' '}
            <button
              type="button"
              onClick={() => handleSetProvider('moonpay')}
              className="underline font-semibold text-indigo-300 hover:text-indigo-200"
            >
              MoonPay
            </button>{' '}
            {applePayQr ? 'also takes cards.' : 'needs none.'}
          </p>
        )
      ) : moonPayExpress ? (
        <p className="text-gray-300/80 text-xs leading-relaxed">
          Use a debit card, Apple Pay, or Google Pay. MoonPay usually needs only your name, date of
          birth, address, and nationality, with no SSN or ID upload. Credit cards need more
          verification.
        </p>
      ) : (
        <p className="text-gray-300/80 text-xs leading-relaxed">
          Pay with a debit/credit card, Apple Pay, Google Pay, or bank transfer — no Coinbase
          account needed.
        </p>
      )}
    </div>
  )

  return (
    <div
      className={`${shellWidthClass} bg-gray-900 bg-gradient-to-br from-gray-900 via-blue-900/30 to-purple-900/20 border border-white/10 rounded-2xl shadow-2xl text-white overflow-hidden`}
    >
      {provider === 'card' ? (
        <PrivyCardOnramp
          embedded
          fullWidth
          headerSlot={providerSelector}
          address={address}
          selectedChain={selectedChain}
          ethAmount={ethAmount}
          asset={asset}
          country={country}
          context={context}
          allowAmountInput={allowAmountInput}
          isWaitingForGasEstimate={isWaitingForGasEstimate}
          onExit={onExit}
          returnPath={moonPayReturnPath}
          onBeforeOpen={handleBeforeOpen}
          onPurchaseSubmitted={onMoonPayPurchaseSubmitted}
          checkBalanceSufficient={checkBalanceSufficient}
          onBalanceSufficient={onBalanceSufficient}
          refetchBalance={refetchBalance}
          pollIntervalMs={pollIntervalMs}
          pollMaxMinutes={pollMaxMinutes}
          onSwitchProvider={(next) => handleSetProvider(next)}
        />
      ) : provider === 'moonpay' ? (
        <MoonPayOnramp
          embedded
          fullWidth
          headerSlot={providerSelector}
          address={address}
          selectedChain={selectedChain}
          ethAmount={ethAmount}
          asset={asset}
          country={country}
          context={context}
          isWaitingForGasEstimate={isWaitingForGasEstimate}
          onExit={onExit}
          returnPath={moonPayReturnPath}
          onBeforeOpen={handleBeforeOpen}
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
          onUnsupported={() => handleSetProvider('card')}
        />
      )}
    </div>
  )
}
