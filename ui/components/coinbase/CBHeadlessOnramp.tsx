import { XMarkIcon } from '@heroicons/react/24/outline'
import { usePrivy } from '@privy-io/react-auth'
import Image from 'next/image'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import useOnrampVerification from '@/lib/coinbase/useOnrampVerification'
import { OnrampAsset, onrampAssetIcon } from '@/lib/onramp/assets'
import {
  detectInAppBrowser,
  IN_APP_BROWSER_NAMES,
  openExternallySteps,
} from '@/lib/utils/inAppBrowser'
import { LoadingSpinner } from '../layout/LoadingSpinner'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import { OnrampVerificationCard } from './OnrampVerificationCard'

interface CBHeadlessOnrampProps {
  address: string
  selectedChain: any
  /**
   * Crypto amount to purchase. Interpreted as the selected `asset` (ETH by
   * default, or USDC when `asset="USDC"`).
   */
  ethAmount: number
  /** Crypto to purchase. Defaults to ETH. */
  asset?: OnrampAsset
  onExit?: () => void
  isWaitingForGasEstimate?: boolean
  fullWidth?: boolean
  embedded?: boolean
  /** When true, shows a USD amount input the user fills in (e.g. generic
   *  wallet top-ups with no predetermined amount). The entered USD is
   *  converted to the selected asset for the order. */
  allowAmountInput?: boolean
  /** Optional content rendered just beneath the "Fund" header. */
  headerSlot?: React.ReactNode
  onQuoteCalculated?: (
    ethAmount: number,
    paymentSubtotal: number,
    paymentTotal: number,
    totalFees: number
  ) => void
  /** Optional: confirm the on-chain balance is now sufficient. */
  checkBalanceSufficient?: () => Promise<boolean>
  /** Called once funds have arrived and the flow can proceed. */
  onBalanceSufficient?: () => void
  /** Refetch the on-chain balance so newly arrived funds are detected. */
  refetchBalance?: () => Promise<void>
  /** Called after a successful purchase (e.g. to resume the parent flow). */
  onSuccess?: () => void
  /** In-app mode: when funds are purchased, skip the "Continue" confirmation
   *  screen and hand off to the parent (which polls for the balance and shows
   *  its own action) instead of reloading. Keeps the whole flow on one screen. */
  waitForFundsInApp?: boolean
  /** Called when the device doesn't support Apple Pay or Google Pay, or when
   *  the user manually says they don't have it set up, so the parent can fall
   *  back to MoonPay (Coinbase's guest/debit-card checkout was deprecated, so
   *  MoonPay is the only no-Coinbase-account card option left). */
  onUnsupported?: () => void
  /** Launches the hosted Coinbase flow to sign into an existing account.
   *  Coinbase's guest checkout (card without an account) was deprecated, so
   *  this path now requires the user to already have a Coinbase account. */
  onUseAccountFlow?: () => void | Promise<void>
}

type FundingState =
  | 'idle'
  | 'creating'
  | 'ready'
  | 'processing'
  | 'success'

const MOCK_ONRAMP = process.env.NEXT_PUBLIC_MOCK_ONRAMP === 'true'

const COINBASE_TERMS_URL = 'https://www.coinbase.com/legal/guest-checkout/us'
const COINBASE_USER_AGREEMENT_URL = 'https://www.coinbase.com/legal/user_agreement'
const COINBASE_PRIVACY_URL = 'https://www.coinbase.com/legal/privacy'

// Coinbase post-message event origins for the embedded payment link.
function isCoinbaseOrigin(origin: string): boolean {
  try {
    const { hostname } = new URL(origin)
    return hostname === 'coinbase.com' || hostname.endsWith('.coinbase.com')
  } catch {
    return false
  }
}

type OnrampPaymentMethod = 'GUEST_CHECKOUT_APPLE_PAY' | 'GUEST_CHECKOUT_GOOGLE_PAY'

// Coinbase guest checkout supports both Apple Pay and Google Pay on the web. We
// pick the method per device: Apple devices use Apple Pay (the native sheet in
// Safari, a scannable QR code elsewhere) and Android uses Google Pay's
// in-iframe button.

// True only in Safari/WebKit, where the native Apple Pay sheet is available.
// Other browsers fall back to Coinbase's Apple Pay QR-code experience.
function hasNativeApplePay(): boolean {
  return typeof window !== 'undefined' && !!(window as any).ApplePaySession
}

function payLabelFor(os: 'ios' | 'android' | 'other'): string {
  return os === 'android' ? 'Google Pay' : 'Apple Pay'
}

// Android phones/tablets, where Coinbase renders an in-iframe Google Pay button.
function isAndroidDevice(): boolean {
  return typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent || '')
}

export function CBHeadlessOnramp({
  address,
  selectedChain,
  ethAmount,
  asset = 'ETH',
  onExit,
  isWaitingForGasEstimate = false,
  fullWidth = false,
  embedded = false,
  headerSlot,
  allowAmountInput = false,
  onQuoteCalculated,
  checkBalanceSufficient,
  onBalanceSufficient,
  refetchBalance,
  onSuccess,
  onUnsupported,
  onUseAccountFlow,
  waitForFundsInApp = false,
}: CBHeadlessOnrampProps) {
  const { user } = usePrivy()
  const verification = useOnrampVerification()
  const [accountFlowLoading, setAccountFlowLoading] = useState(false)
  const assetIcon = onrampAssetIcon(asset)

  const shellWidthClass = fullWidth ? 'w-full' : 'w-full max-w-md mx-auto'
  const shellChrome = embedded
    ? 'w-full text-white'
    : `${shellWidthClass} bg-gradient-to-br from-gray-900 via-blue-900/30 to-purple-900/20 border border-white/10 rounded-2xl shadow-2xl text-white overflow-hidden`

  const [fundingState, setFundingState] = useState<FundingState>('idle')
  const [error, setError] = useState<string | null>(null)
  const [agreed, setAgreed] = useState(false)
  const [paymentLinkUrl, setPaymentLinkUrl] = useState<string | null>(null)
  const [paymentTotal, setPaymentTotal] = useState<number | null>(null)
  const [quoteLoading, setQuoteLoading] = useState(false)

  // USD amount-input mode (e.g. generic wallet top-ups). The user types USD,
  // which we convert to the selected asset using the spot price for the order.
  const [usdInputString, setUsdInputString] = useState('')
  const [ethPrice, setEthPrice] = useState<number | null>(null)

  useEffect(() => {
    // USDC ≈ $1 — no spot-price fetch needed for the amount-input converter.
    if (!allowAmountInput || asset === 'USDC') return
    let cancelled = false
    fetch('/api/coinbase/eth-price')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d?.price > 0) setEthPrice(d.price)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [allowAmountInput, asset])

  // Crypto the order will purchase: typed-USD ÷ spot when in input mode,
  // otherwise the predetermined prop amount. For USDC, USD maps 1:1.
  const effectiveEthAmount = useMemo(() => {
    if (!allowAmountInput) return ethAmount
    const usd = parseFloat(usdInputString) || 0
    if (usd <= 0) return 0
    if (asset === 'USDC') return usd
    if (!ethPrice || ethPrice <= 0) return 0
    return usd / ethPrice
  }, [allowAmountInput, ethAmount, usdInputString, ethPrice, asset])

  // Debounce the effective amount so we don't quote on every keystroke.
  const [debouncedEthAmount, setDebouncedEthAmount] = useState(ethAmount)
  useEffect(() => {
    if (!allowAmountInput) {
      setDebouncedEthAmount(ethAmount)
      return
    }
    const t = setTimeout(() => setDebouncedEthAmount(effectiveEthAmount), 500)
    return () => clearTimeout(t)
  }, [allowAmountInput, ethAmount, effectiveEthAmount])

  const nativeApplePay = useMemo(() => hasNativeApplePay(), [])
  // Instagram, Facebook and other apps' built-in browsers can't run Apple Pay
  // or Google Pay, and an iPhone can't scan its own QR code, so those
  // visitors are told to switch browsers instead.
  const inAppBrowser = useMemo(
    () => (typeof navigator === 'undefined' ? null : detectInAppBrowser(navigator.userAgent)),
    []
  )
  const inAppWarning = inAppBrowser ? (
    <div
      className="rounded-lg border border-amber-400/30 bg-amber-400/[0.08] p-3 text-xs leading-relaxed text-amber-100"
      role="alert"
    >
      {`${payLabelFor(inAppBrowser.os)} doesn't work in ${
        IN_APP_BROWSER_NAMES[inAppBrowser.app]
      }'s browser. `}
      {openExternallySteps(inAppBrowser)}
    </div>
  ) : null
  // Coinbase Headless Google Pay is only supported in native Android WebViews,
  // never in web browser iframes. Never request GUEST_CHECKOUT_GOOGLE_PAY from
  // web browsers; on Android web, surface a direct switch to Card / Pay.
  const isAndroidWeb = useMemo(() => isAndroidDevice() && !nativeApplePay, [nativeApplePay])
  const paymentMethod: OnrampPaymentMethod = 'GUEST_CHECKOUT_APPLE_PAY'
  const payLabel = 'Apple Pay'

  const onBalanceSufficientRef = useRef(onBalanceSufficient)
  const refetchBalanceRef = useRef(refetchBalance)
  const checkBalanceSufficientRef = useRef(checkBalanceSufficient)
  const onSuccessRef = useRef(onSuccess)
  const onUnsupportedRef = useRef(onUnsupported)
  useEffect(() => {
    onBalanceSufficientRef.current = onBalanceSufficient
    refetchBalanceRef.current = refetchBalance
    checkBalanceSufficientRef.current = checkBalanceSufficient
    onSuccessRef.current = onSuccess
    onUnsupportedRef.current = onUnsupported
  }, [onBalanceSufficient, refetchBalance, checkBalanceSufficient, onSuccess, onUnsupported])

  // Fetch a fee estimate to display (and surface to the parent) before paying.
  useEffect(() => {
    let cancelled = false
    const fetchEstimate = async () => {
      if (
        !address ||
        !debouncedEthAmount ||
        debouncedEthAmount <= 0 ||
        isWaitingForGasEstimate
      ) {
        return
      }
      setQuoteLoading(true)
      try {
        // USDC ≈ $1. Avoid the ETH spot-price path and quote-API network gaps
        // (Arbitrum isn't always supported by /buy/quote).
        if (asset === 'USDC') {
          const total = Math.max(2, debouncedEthAmount * 1.05)
          if (!cancelled) {
            setPaymentTotal(total)
            onQuoteCalculated?.(
              debouncedEthAmount,
              debouncedEthAmount,
              total,
              total - debouncedEthAmount
            )
          }
          return
        }

        const priceRes = await fetch('/api/coinbase/eth-price')
        if (!priceRes.ok) throw new Error('price')
        const { price } = await priceRes.json()
        if (!price || price <= 0) throw new Error('price')

        const estimateUSD = debouncedEthAmount * price * 1.05
        const quoteRes = await fetch('/api/coinbase/buy-quote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            paymentAmount: estimateUSD,
            destinationAddress: address,
            purchaseNetwork: 'ethereum',
            purchaseCurrency: 'ETH',
          }),
        })
        if (!quoteRes.ok) throw new Error('quote')
        const data = await quoteRes.json()
        const quote = data?.quote
        const subtotal = parseFloat(quote?.payment_subtotal?.value || '0')
        const total = parseFloat(quote?.payment_total?.value || '0')
        if (!cancelled && total > 0) {
          setPaymentTotal(total)
          onQuoteCalculated?.(
            debouncedEthAmount,
            subtotal,
            total,
            total - subtotal
          )
        }
      } catch {
        // Estimate is best-effort; the real total comes from the created order.
      } finally {
        if (!cancelled) setQuoteLoading(false)
      }
    }
    fetchEstimate()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address, debouncedEthAmount, isWaitingForGasEstimate, asset])

  const handleExit = useCallback(() => {
    setFundingState('idle')
    setPaymentLinkUrl(null)
    onExit?.()
  }, [onExit])

  // Called when the user acknowledges the post-purchase confirmation screen.
  // Deferring these until the user clicks lets them actually see the success
  // state before the modal closes / onboarding advances.
  const handleSuccessAck = useCallback(() => {
    onBalanceSufficientRef.current?.()
    onSuccessRef.current?.()
  }, [])

  const handleCreateOrder = useCallback(async () => {
    if (!verification.isReady) {
      setError('Please verify your phone and email before continuing.')
      return
    }
    if (!agreed) {
      setError('Please accept the Coinbase guest checkout terms to continue.')
      return
    }
    if (!effectiveEthAmount || effectiveEthAmount <= 0) {
      setError('Please enter an amount to continue.')
      return
    }

    try {
      setError(null)
      setFundingState('creating')

      const partnerUserRef = user?.id || address

      const res = await fetch('/api/coinbase/create-onramp-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destinationAddress: address,
          selectedChain: {
            id: selectedChain?.id,
            name: selectedChain?.name,
          },
          ethAmount: effectiveEthAmount,
          cryptoAmount: effectiveEthAmount,
          purchaseCurrency: asset,
          paymentMethod,
          email: verification.email,
          phoneNumber: verification.phoneNumber,
          phoneNumberVerifiedAt: verification.phoneVerifiedAt,
          agreementAcceptedAt: new Date().toISOString(),
          partnerUserRef,
          domain:
            typeof window !== 'undefined' ? window.location.host : undefined,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        setError(data?.error || 'Unable to create the Coinbase order.')
        setFundingState('idle')
        return
      }

      let url: string | undefined = data?.paymentLink?.url
      if (!url) {
        setError('Coinbase did not return a payment link. Please try again.')
        setFundingState('idle')
        return
      }

      const total = parseFloat(data?.order?.paymentTotal || '0')
      if (total > 0) setPaymentTotal(total)

      // Sandbox mode swaps the real Apple Pay sheet for a fake popup.
      if (MOCK_ONRAMP) {
        url += (url.includes('?') ? '&' : '?') + 'useApplePaySandbox=true'
      }

      console.info('[CBHeadlessOnramp] order created', {
        mockOnramp: MOCK_ONRAMP,
        paymentMethod,
        sandboxParamAppended: MOCK_ONRAMP,
        orderId: data?.order?.orderId ?? data?.order?.id ?? null,
        paymentTotal: data?.order?.paymentTotal ?? null,
      })

      setPaymentLinkUrl(url)
      setFundingState('ready')
    } catch (err: any) {
      setError(
        'Failed to start the Coinbase checkout: ' +
          (err?.message || 'Unknown error')
      )
      setFundingState('idle')
    }
  }, [
    address,
    agreed,
    asset,
    effectiveEthAmount,
    paymentMethod,
    selectedChain,
    user?.id,
    verification.email,
    verification.isReady,
    verification.phoneNumber,
    verification.phoneVerifiedAt,
  ])

  // Listen to the embedded payment link's post-message events.
  useEffect(() => {
    if (fundingState !== 'ready' && fundingState !== 'processing') return

    const handleMessage = async (event: MessageEvent) => {
      if (!isCoinbaseOrigin(event.origin)) return

      let payload: any = event.data
      if (typeof payload === 'string') {
        try {
          payload = JSON.parse(payload)
        } catch {
          return
        }
      }
      const eventName: string | undefined = payload?.eventName
      const errorCode: string | undefined = payload?.data?.errorCode
      const errorMessage: string | undefined = payload?.data?.errorMessage
      if (!eventName) return

      if (eventName.startsWith('onramp_api.')) {
        console.info('[CBHeadlessOnramp] event:', eventName, payload?.data)
      }

      switch (eventName) {
        case 'onramp_api.load_error': {
          // On non-Safari Apple Pay browsers, Coinbase renders an Apple Pay QR
          // code instead of the native sheet. Per Coinbase docs this "not
          // supported" error is expected there and must be ignored so the QR
          // code stays visible.
          if (errorCode === 'ERROR_CODE_GUEST_APPLE_PAY_NOT_SUPPORTED') {
            break
          }
          // The chosen method genuinely isn't available/set up on this device
          // (no Apple Pay card, or Google Pay unavailable): fall back to MoonPay.
          if (
            (errorCode === 'ERROR_CODE_GUEST_APPLE_PAY_NOT_SETUP' ||
              errorCode === 'ERROR_CODE_GUEST_APPLE_PAY_NOT_SUPPORTED' ||
              errorCode === 'ERROR_CODE_GUEST_GOOGLE_PAY_NOT_SETUP' ||
              errorCode === 'ERROR_CODE_GUEST_GOOGLE_PAY_NOT_SUPPORTED') &&
            onUnsupportedRef.current
          ) {
            onUnsupportedRef.current()
            setFundingState('idle')
            setPaymentLinkUrl(null)
            break
          }
          setError(
            errorMessage ||
              'The Coinbase payment button failed to load. Please try again.'
          )
          setFundingState('idle')
          setPaymentLinkUrl(null)
          break
        }
        case 'onramp_api.commit_error': {
          const friendlyCommitError =
            errorCode === 'ERROR_CODE_GUEST_CARD_PREPAID_DECLINED'
              ? 'Prepaid cards are not supported. Please use a regular debit or credit card and try again.'
              : errorMessage || 'Your payment could not be completed. Please try again.'
          setError(friendlyCommitError)
          setFundingState('ready')
          break
        }
        case 'onramp_api.commit_success':
          setError(null)
          setFundingState('processing')
          break
        case 'onramp_api.polling_success':
          setFundingState('success')
          try {
            await refetchBalanceRef.current?.()
            if (checkBalanceSufficientRef.current) {
              await checkBalanceSufficientRef.current()
            }
          } catch {
            // ignore
          }
          if (waitForFundsInApp) {
            // In-app mode: no manual "Continue" step. Hand off to the parent
            // immediately so it can poll for the funds and reveal its action
            // (e.g. the Contribute button) as soon as they land — all on the
            // same screen, no reload.
            onSuccessRef.current?.()
          }
          // Otherwise onBalanceSufficient / onSuccess are deferred to
          // handleSuccessAck so the confirmation screen stays up until the
          // user acknowledges it.
          break
        case 'onramp_api.polling_error':
          setError(
            errorMessage ||
              'There was a problem processing your transaction. Please try again.'
          )
          setFundingState('ready')
          break
        case 'onramp_api.cancel':
          setFundingState('ready')
          break
        default:
          break
      }
    }

    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [fundingState, waitForFundsInApp])

  // --- Success state ---
  if (fundingState === 'success') {
    // In-app mode: no manual "Continue" step. Show a passive confirmation while
    // the parent polls for the funds and reveals its own action (e.g. the
    // Contribute button) automatically the moment they land.
    if (waitForFundsInApp) {
      return (
        <div className={shellChrome}>
          <div className="p-6 space-y-5 text-center">
            <div className="w-12 h-12 mx-auto rounded-full bg-emerald-500/20 flex items-center justify-center">
              <svg className="w-7 h-7 text-emerald-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h2 className="text-lg font-semibold text-white">Payment complete</h2>
            <p className="text-gray-300 text-sm">
              Your funds are on the way — this usually takes about a minute. You
              can continue as soon as they land.
            </p>
            <div className="flex items-center justify-center gap-2 text-gray-400 text-sm">
              <svg className="animate-spin h-4 w-4 text-blue-300" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              <span>Waiting for your funds…</span>
            </div>
          </div>
        </div>
      )
    }
    return (
      <div className={shellChrome}>
        <div className="flex items-center justify-between p-6 border-b border-white/10">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-full bg-emerald-500/20 flex items-center justify-center">
              <svg className="w-6 h-6 text-emerald-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h2 className="text-lg font-semibold text-white">Funds on the way</h2>
          </div>
          <button onClick={handleSuccessAck} className="p-2 hover:bg-white/10 rounded-full transition-colors duration-200">
            <XMarkIcon className="h-5 w-5 text-gray-300 hover:text-white" />
          </button>
        </div>
        <div className="p-6 space-y-5">
          <p className="text-gray-300 text-sm text-center">
            Your purchase was successful. Your {selectedChain?.name || 'wallet'} balance will
            update shortly — funds typically arrive within a few minutes.
          </p>
          <button
            onClick={handleSuccessAck}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-blue-500 to-purple-600 text-white font-semibold hover:opacity-90 transition-opacity duration-200"
          >
            Continue
          </button>
        </div>
      </div>
    )
  }

  // --- Payment link (iframe) state ---
  if ((fundingState === 'ready' || fundingState === 'processing') && paymentLinkUrl) {
    return (
      <div className={shellChrome}>
        <div className="flex items-center justify-between p-6 border-b border-white/10">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-r from-blue-500 to-purple-600 flex items-center justify-center">
              <Image src={assetIcon} alt={asset} width={20} height={20} className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">
                {fundingState === 'processing' ? 'Processing payment' : `Pay with ${payLabel}`}
              </h2>
              {paymentTotal != null && (
                <p className="text-gray-400 text-xs">Total: ${paymentTotal.toFixed(2)}</p>
              )}
            </div>
          </div>
          <button onClick={handleExit} className="p-2 hover:bg-white/10 rounded-full transition-colors duration-200">
            <XMarkIcon className="h-5 w-5 text-gray-300 hover:text-white" />
          </button>
        </div>

        {headerSlot}

        <div className="p-6 space-y-4">
          {fundingState === 'processing' && (
            <div className="flex items-center justify-center space-x-2 text-gray-300">
              <LoadingSpinner />
              <span className="text-sm">Completing your purchase…</span>
            </div>
          )}
          <div className="bg-black/20 rounded-lg border border-white/10 overflow-hidden">
            {/* Apple Pay (Safari) and Google Pay render just a button (short);
                non-Safari Apple Pay renders a full QR-code screen needing more height. */}
            <iframe
              title="Coinbase payment"
              src={paymentLinkUrl}
              allow="payment *; camera *; microphone *; accelerometer *; gyroscope *; magnetometer *"
              sandbox="allow-scripts allow-same-origin"
              referrerPolicy="no-referrer"
              className="w-full"
              style={{
                height: nativeApplePay ? 220 : 560,
                maxHeight: nativeApplePay ? '60vh' : '90vh',
                border: 'none',
              }}
            />
          </div>
          {inAppWarning}
          <p className="text-gray-400 text-xs text-center leading-relaxed">
            {inAppBrowser && !nativeApplePay
              ? 'Or scan the QR code above with a different phone that has Apple Pay.'
              : nativeApplePay
              ? 'Press the Apple Pay button above to complete your purchase securely with Coinbase.'
              : 'Scan the QR code above with your iPhone to complete your purchase securely with Apple Pay.'}
          </p>
          {/* Coinbase's guest/debit-card checkout was deprecated, so someone
              without Apple/Google Pay set up (or no iPhone to scan the QR
              with) has exactly two ways forward: sign into an existing
              Coinbase account, or use MoonPay instead, which still takes a
              card without a Coinbase account. */}
          <FallbackOptions
            payLabel={payLabel}
            onUseAccountFlow={onUseAccountFlow}
            accountFlowLoading={accountFlowLoading}
            setAccountFlowLoading={setAccountFlowLoading}
            onUnsupported={onUnsupported}
            className="pt-1"
          />
        </div>
      </div>
    )
  }

  // --- Config state (quote + verification + terms) ---
  return (
    <div className={shellChrome}>
      <div className="flex items-center justify-between p-6 border-b border-white/10">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-full bg-gradient-to-r from-blue-500 to-purple-600 flex items-center justify-center">
            <Image src={assetIcon} alt={asset} width={20} height={20} className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-white">Fund</h2>
          </div>
        </div>
        <button onClick={() => onExit?.()} className="p-2 hover:bg-white/10 rounded-full transition-colors duration-200">
          <XMarkIcon className="h-5 w-5 text-gray-300 hover:text-white" />
        </button>
      </div>

      {headerSlot}

      <div className="p-6 space-y-6">
        {inAppWarning}
        {isAndroidWeb && (
          <div
            className="rounded-lg border border-amber-400/30 bg-amber-400/[0.08] p-3 text-xs leading-relaxed text-amber-100 space-y-2"
            role="alert"
          >
            <p>
              Coinbase instant guest checkout only supports Apple Pay in web browsers (not Android
              web). Use Card / Pay for Google Pay and credit or debit cards, or sign into your
              Coinbase account below.
            </p>
            {onUnsupported && (
              <button
                type="button"
                onClick={onUnsupported}
                className="underline font-semibold text-amber-200 hover:text-white"
              >
                Switch to Card / Google Pay
              </button>
            )}
          </div>
        )}
        {/* USD amount input (generic top-ups) */}
        {allowAmountInput && (
          <div className="space-y-2">
            <label className="text-gray-300 text-sm font-medium">Amount (USD)</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                $
              </span>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="1"
                value={usdInputString}
                onChange={(e) => setUsdInputString(e.target.value)}
                placeholder="50"
                className="w-full bg-black/30 border border-white/15 rounded-lg py-3 pl-7 pr-3 text-white placeholder-gray-500 focus:border-blue-400 focus:ring-1 focus:ring-blue-400/50 outline-none"
              />
            </div>
            {effectiveEthAmount > 0 && (
              <p className="text-gray-400 text-xs">
                ≈{' '}
                {asset === 'USDC'
                  ? effectiveEthAmount.toFixed(2)
                  : effectiveEthAmount.toFixed(4)}{' '}
                {asset}
              </p>
            )}
          </div>
        )}

        {/* Amount summary */}
        <div className="bg-black/20 rounded-lg p-4 border border-white/5 space-y-3">
          {isWaitingForGasEstimate || quoteLoading ? (
            <div className="flex items-center justify-center">
              <LoadingSpinner />
              <span className="ml-2 text-gray-400 text-sm">Getting quote…</span>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <span className="text-gray-400 text-sm">Network:</span>
                <span className="text-white font-medium">{selectedChain?.name || 'Arbitrum'}</span>
              </div>
              {!allowAmountInput && ethAmount > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-gray-400 text-sm">Amount:</span>
                  <span className="text-white font-medium">
                    {asset === 'USDC' ? ethAmount.toFixed(2) : ethAmount.toFixed(4)}{' '}
                    {asset}
                  </span>
                </div>
              )}
              {paymentTotal != null && (
                <div className="flex items-center justify-between">
                  <span className="text-gray-400 text-sm">Estimated total:</span>
                  <span className="text-white font-medium">${paymentTotal.toFixed(2)}</span>
                </div>
              )}
            </>
          )}
        </div>

        <OnrampVerificationCard verification={verification} payLabel={payLabel} />

        {/* Terms */}
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-white/20 bg-black/30 text-blue-500 focus:ring-blue-500/50"
          />
          <span className="text-gray-300 text-xs leading-relaxed">
            By continuing, I agree to Coinbase&apos;s{' '}
            <a href={COINBASE_TERMS_URL} target="_blank" rel="noreferrer" className="underline text-blue-300 hover:text-blue-200">
              Guest Checkout Terms
            </a>
            ,{' '}
            <a href={COINBASE_USER_AGREEMENT_URL} target="_blank" rel="noreferrer" className="underline text-blue-300 hover:text-blue-200">
              User Agreement
            </a>
            , and{' '}
            <a href={COINBASE_PRIVACY_URL} target="_blank" rel="noreferrer" className="underline text-blue-300 hover:text-blue-200">
              Privacy Policy
            </a>
            .
          </span>
        </label>

        {error && (
          <div className="bg-red-500/10 border border-red-400/30 rounded-lg p-3">
            <p className="text-red-200 text-xs leading-relaxed">{error}</p>
          </div>
        )}

        {/* Continue button */}
        <PrivyWeb3Button
          label={
            fundingState === 'creating'
              ? 'Preparing checkout…'
              : `Continue to ${payLabel}`
          }
          showSignInLabel={false}
          action={handleCreateOrder}
          className="w-full bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 text-white py-4 px-6 rounded-lg font-semibold transition-all duration-200 transform hover:scale-105 shadow-lg disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
          skipNetworkCheck={true}
          isDisabled={
            isAndroidWeb ||
            fundingState === 'creating' ||
            isWaitingForGasEstimate ||
            !verification.isReady ||
            !agreed ||
            effectiveEthAmount <= 0
          }
        />

        {/* Surfaced here too (not just after a failed attempt) so users who
            already know they don't have Apple/Google Pay set up don't have to
            verify phone/email and agree to terms first just to find an
            alternative. */}
        <FallbackOptions
          payLabel={payLabel}
          onUseAccountFlow={onUseAccountFlow}
          accountFlowLoading={accountFlowLoading}
          setAccountFlowLoading={setAccountFlowLoading}
          onUnsupported={onUnsupported}
        />

        {/* Secured footer */}
        <div className="bg-black/10 rounded-lg p-4 border border-white/5">
          <div className="flex items-center justify-center space-x-2 text-gray-400 mb-2">
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd" />
            </svg>
            <span className="text-xs font-medium uppercase tracking-wide">Secured by Coinbase</span>
          </div>
          <p className="text-gray-300 text-xs text-center leading-relaxed">
            Pay with {payLabel} without leaving this page. Funds typically arrive within a few minutes.
          </p>
        </div>
      </div>
    </div>
  )
}

/**
 * Coinbase's guest/debit-card checkout was deprecated — someone who can't use
 * Apple/Google Pay now has exactly two ways forward: sign into an existing
 * Coinbase account, or pay by card via MoonPay (no Coinbase account needed).
 */
function FallbackOptions({
  payLabel,
  onUseAccountFlow,
  accountFlowLoading,
  setAccountFlowLoading,
  onUnsupported,
  className = '',
}: {
  payLabel: string
  onUseAccountFlow?: () => void | Promise<void>
  accountFlowLoading: boolean
  setAccountFlowLoading: (loading: boolean) => void
  onUnsupported?: () => void
  className?: string
}) {
  const [accountFlowError, setAccountFlowError] = useState<string | null>(null)
  if (!onUseAccountFlow && !onUnsupported) return null

  return (
    <div className={`text-center space-y-2 ${className}`}>
      <p className="text-gray-500 text-xs">Can&apos;t use {payLabel}?</p>
      <div className="flex flex-col items-center gap-1.5">
        {onUseAccountFlow && (
          <button
            type="button"
            disabled={accountFlowLoading}
            onClick={async () => {
              setAccountFlowError(null)
              setAccountFlowLoading(true)
              try {
                await onUseAccountFlow()
              } catch (err: any) {
                console.error('[CBHeadlessOnramp] hosted fallback failed:', err)
                setAccountFlowError(
                  err?.message || 'Unable to open Coinbase checkout. Please try again.'
                )
              } finally {
                setAccountFlowLoading(false)
              }
            }}
            className="text-sm font-semibold text-blue-300 hover:text-blue-200 underline disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {accountFlowLoading ? 'Opening Coinbase…' : 'Use your Coinbase account'}
          </button>
        )}
        {accountFlowError && (
          <p role="alert" className="text-xs text-red-300 leading-relaxed">
            {accountFlowError}
          </p>
        )}
        {onUnsupported && (
          <button
            type="button"
            onClick={onUnsupported}
            className="text-sm font-semibold text-blue-300 hover:text-blue-200 underline"
          >
            {`Don't have ${payLabel}? Pay with a credit or debit card instead`}
          </button>
        )}
      </div>
    </div>
  )
}
