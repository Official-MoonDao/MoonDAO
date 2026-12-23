import {
  forwardRef,
  type ReactNode,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react'
import { isMoonPayExpressCountry, isMoonPayExpressEligible } from '@/lib/moonpay/express'
import { canUseMoonPayWidget } from '@/lib/moonpay/widget'
import { estimateOnrampFiatUsd, OnrampAsset } from '@/lib/onramp/assets'
import {
  clearOnrampReturn,
  clearOnrampReturnIntent,
  matchesOnrampReturnIntent,
  readOnrampReturnIntent,
} from '@/lib/onramp/onrampReturn'
import { paymentOptions, type PaymentOption } from '@/lib/onramp/paymentOptions'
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
import {
  OnrampAlert,
  OnrampHeader,
  type OnrampPhase,
  OnrampSkeleton,
  primaryButtonClass,
  secondaryButtonClass,
} from './OnrampLayout'
import { OtherWaysToPay } from './OtherWaysToPay'
import { PrivyCardOnramp } from './PrivyCardOnramp'

export type { OnrampProvider, OnrampAsset }

export interface FundOnrampHandle {
  /** Esc or a click outside: warns first if a payment still needs this screen. */
  dismiss: () => void
}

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
  /** Heading. Defaults to "Complete your payment", or "Add funds" for top-ups. */
  title?: string
  /** What the buyer is paying for, for example "Citizenship, 1 year". */
  summary?: ReactNode
  /** False inside a dialog that draws its own border and background. */
  framed?: boolean
}

interface OnrampRegion {
  isUS: boolean
  country: string | null
  state: string | null
}

/** A stalled price lookup must not leave the buyer without a default. */
const ETH_PRICE_TIMEOUT_MS = 5000
/** How long the placeholder may stay before showing card payment regardless. */
const PLACEHOLDER_MAX_MS = 8000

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
 * and Coinbase (Apple Pay / Coinbase account). Shows one recommended way to pay,
 * chosen by region and browser, with the others one disclosure away.
 */
export const FundOnramp = forwardRef<FundOnrampHandle, FundOnrampProps>(function FundOnramp(
  {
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
    title,
    summary,
    framed = true,
  },
  ref
) {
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
  /** The buyer chose to sign in to Coinbase instead of using Apple Pay. */
  const [coinbaseAccount, setCoinbaseAccount] = useState(false)
  const [placeholderExpired, setPlaceholderExpired] = useState(false)
  const [phase, setPhase] = useState<OnrampPhase>('choosing')
  const [confirmingClose, setConfirmingClose] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const providerPanelRef = useRef<HTMLDivElement>(null)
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

  useEffect(() => {
    if (providerReady) return
    const timer = setTimeout(() => setPlaceholderExpired(true), PLACEHOLDER_MAX_MS)
    return () => clearTimeout(timer)
  }, [providerReady])

  // Shown early because the default is slow: once the buyer touches it, a late
  // default must not swap the screen under them.
  const commitToProvider = () => {
    if (placeholderExpired) userSwitchedRef.current = true
  }

  const handleSelectOption = (option: Pick<PaymentOption, 'id' | 'provider'>) => {
    userSwitchedRef.current = true
    setNotice(null)
    setPhase('choosing')
    setCoinbaseAccount(option.id === 'coinbase-account')
    setProvider(option.provider)
    setProviderReady(true)
    // The row that was pressed is gone, so move on to what it opened.
    providerPanelRef.current?.focus({ preventScroll: true })
    providerPanelRef.current?.scrollIntoView?.({ block: 'nearest' })
  }

  const handleApplePayUnsupported = (reason?: 'unavailable') => {
    handleSelectOption({ id: 'card', provider: 'card' })
    if (reason === 'unavailable') {
      setNotice('Apple Pay isn’t set up on this device, so here’s card payment instead.')
    }
  }

  // A dismissal keeps the record that resumes a card payment after a reload.
  // Closing with a button forgets it, so nobody is held on a payment they abandoned.
  const forgetCheckout = useCallback(() => {
    if (provider === 'coinbase') return
    clearOnrampReturn()
    clearOnrampReturnIntent()
  }, [provider])

  const handleClose = useCallback(
    (how: 'button' | 'dismiss') => {
      if (phase === 'pending-keep-open') {
        setConfirmingClose(true)
        return
      }
      if (how === 'button' && phase !== 'stalled') forgetCheckout()
      onExit?.()
    },
    [phase, forgetCheckout, onExit]
  )
  useImperativeHandle(ref, () => ({ dismiss: () => handleClose('dismiss') }), [handleClose])

  // The payment finished while the warning was up, so there is nothing to warn about.
  useEffect(() => {
    if (phase !== 'pending-keep-open') setConfirmingClose(false)
  }, [phase])

  // Opening a payment window commits to that provider, even if the region or
  // amount is still loading. Commit before the callback runs: if opening fails,
  // a late default would replace the provider and hide its error.
  const handleBeforeOpen = async () => {
    userSwitchedRef.current = true
    await onMoonPayBeforeOpen?.()
  }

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
  const options = useMemo(
    () =>
      paymentOptions({
        order: orderedProviders,
        isUS: Boolean(isUS),
        ...browserCaps,
        moonPayExpress,
      }),
    [orderedProviders, isUS, browserCaps, moonPayExpress]
  )
  // Without an Apple Pay row, Coinbase is only its account sign-in.
  const accountOnly =
    coinbaseAccount || (isUS !== null && !options.some((option) => option.id === 'coinbase'))
  const currentOption = provider === 'coinbase' && accountOnly ? 'coinbase-account' : provider
  const showProvider = providerReady || placeholderExpired

  const shared = {
    embedded: true,
    fullWidth: true,
    address,
    selectedChain,
    ethAmount,
    asset,
    country,
    isWaitingForGasEstimate,
    onExit,
    onPhaseChange: setPhase,
  }
  const inApp = {
    context,
    returnPath: moonPayReturnPath,
    onBeforeOpen: handleBeforeOpen,
    onPurchaseSubmitted: onMoonPayPurchaseSubmitted,
    checkBalanceSufficient,
    onBalanceSufficient,
    refetchBalance,
    pollIntervalMs,
    pollMaxMinutes,
  }

  return (
    <div
      data-testid="fund-onramp"
      className={`${fullWidth || !framed ? 'w-full' : 'mx-auto w-full max-w-md'} text-white ${
        framed ? 'overflow-hidden rounded-2xl border border-white/10 bg-neutral-950' : ''
      }`}
    >
      <OnrampHeader
        title={title ?? (allowAmountInput ? 'Add funds' : 'Complete your payment')}
        summary={summary}
        onClose={onExit && (() => handleClose('button'))}
        closeTestId="fund-onramp-close"
      />

      {confirmingClose && (
        <CloseWarning
          onStay={() => setConfirmingClose(false)}
          onClose={() => {
            setConfirmingClose(false)
            forgetCheckout()
            onExit?.()
          }}
        />
      )}

      {/* Stays mounted behind the warning: it is what finishes the payment. */}
      <div hidden={confirmingClose}>
        <div
          ref={providerPanelRef}
          tabIndex={-1}
          onPointerDownCapture={commitToProvider}
          onKeyDownCapture={commitToProvider}
          className="outline-none"
        >
          {notice && phase === 'choosing' && (
            <div className="px-5 pt-5">
              <OnrampAlert tone="info">{notice}</OnrampAlert>
            </div>
          )}
          {!showProvider ? (
            <OnrampSkeleton />
          ) : provider === 'card' ? (
            <PrivyCardOnramp
              {...shared}
              {...inApp}
              ethPriceUsd={ethPriceUsd ?? undefined}
              allowAmountInput={allowAmountInput}
            />
          ) : provider === 'moonpay' ? (
            <MoonPayOnramp
              {...shared}
              {...inApp}
              ethPriceUsd={ethPriceUsd}
              express={moonPayExpress}
            />
          ) : (
            <CBOnramp
              {...shared}
              key={accountOnly ? 'account' : 'apple-pay'}
              initialIsUS={isUS}
              accountOnly={accountOnly}
              ethPriceUsd={ethPriceUsd}
              allowAmountInput={allowAmountInput}
              onQuoteCalculated={onCoinbaseQuoteCalculated}
              onBeforeNavigate={onCoinbaseBeforeNavigate}
              onHeadlessSuccessInApp={onCoinbaseSuccessInApp}
              redirectUrl={coinbaseRedirectUrl}
              onUnsupported={handleApplePayUnsupported}
            />
          )}
        </div>
        {/* Holds the row's place while loading, so nothing below moves. */}
        {showProvider ? (
          phase === 'choosing' && (
            <OtherWaysToPay
              options={options}
              current={currentOption}
              onSelect={handleSelectOption}
            />
          )
        ) : (
          <div aria-hidden className="h-[49px] border-t border-white/10" />
        )}
      </div>
    </div>
  )
})

function CloseWarning({ onStay, onClose }: { onStay: () => void; onClose: () => void }) {
  const stayRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    stayRef.current?.focus({ preventScroll: true })
  }, [])

  return (
    <div
      role="alertdialog"
      aria-labelledby="onramp-close-title"
      aria-describedby="onramp-close-description"
      data-testid="onramp-close-warning"
      className="space-y-5 px-5 pb-5 pt-6"
    >
      <div>
        <p id="onramp-close-title" className="text-lg font-semibold text-white">
          Your payment isn’t finished
        </p>
        <p id="onramp-close-description" className="mt-2 text-sm leading-5 text-neutral-300">
          Your money is safe either way. If you close now, the last step won’t happen by itself and
          you may need to email info@moondao.com to finish.
        </p>
      </div>
      <div className="space-y-2">
        <button ref={stayRef} type="button" onClick={onStay} className={primaryButtonClass}>
          Keep waiting
        </button>
        <button type="button" onClick={onClose} className={secondaryButtonClass}>
          Close anyway
        </button>
      </div>
    </div>
  )
}
