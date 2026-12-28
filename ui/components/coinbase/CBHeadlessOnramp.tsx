import { usePrivy } from '@privy-io/react-auth'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { coinbaseEventErrorMessage, coinbaseOrderErrorMessage } from '@/lib/coinbase/onrampErrors'
import useOnrampVerification from '@/lib/coinbase/useOnrampVerification'
import { estimateOnrampFiatUsd, OnrampAsset } from '@/lib/onramp/assets'
import { formatUsd } from '@/lib/onramp/formatFiat'
import { COINBASE_GUEST_MAX_USD } from '@/lib/onramp/providerSelection'
import {
  detectInAppBrowser,
  IN_APP_BROWSER_NAMES,
  openExternallySteps,
} from '@/lib/utils/inAppBrowser'
import {
  OnrampAlert,
  OnrampBody,
  type OnrampPhase,
  OnrampShell,
  OnrampStatus,
  PayAmount,
  PayFinePrint,
  PendingLabel,
  primaryButtonClass,
  PurchaseDetails,
  secondaryButtonClass,
  textButtonClass,
  UsdAmountInput,
} from '../onramp/OnrampLayout'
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
  /** ETH price for the displayed estimate when Coinbase gives no quote. */
  ethPriceUsd?: number | null
  onExit?: () => void
  isWaitingForGasEstimate?: boolean
  fullWidth?: boolean
  embedded?: boolean
  /** When true, shows a USD amount input the user fills in (e.g. generic
   *  wallet top-ups with no predetermined amount). The entered USD is
   *  converted to the selected asset for the order. */
  allowAmountInput?: boolean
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
   *  MoonPay is the only no-Coinbase-account card option left). The reason is
   *  set when the device decided, not the user. */
  onUnsupported?: (reason?: 'unavailable') => void
  /** Launches the hosted Coinbase flow to sign into an existing account.
   *  Coinbase's guest checkout (card without an account) was deprecated, so
   *  this path now requires the user to already have a Coinbase account. */
  onUseAccountFlow?: () => void | Promise<void>
  onPhaseChange?: (phase: OnrampPhase) => void
}

type FundingState = 'idle' | 'creating' | 'ready' | 'processing' | 'success'

const AUTO_CONTINUE_MS = 1500
const LOAD_FAILED =
  'Apple Pay didn’t load. You haven’t been charged. Try again, or pay another way.'
const DELIVERY_FAILED =
  'Coinbase had a problem after you paid. Check your email from Coinbase before you pay again.'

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
  ethPriceUsd,
  onExit,
  isWaitingForGasEstimate = false,
  fullWidth = false,
  embedded = false,
  allowAmountInput = false,
  onQuoteCalculated,
  checkBalanceSufficient,
  onBalanceSufficient,
  refetchBalance,
  onSuccess,
  onUnsupported,
  onUseAccountFlow,
  waitForFundsInApp = false,
  onPhaseChange,
}: CBHeadlessOnrampProps) {
  const { user } = usePrivy()
  const verification = useOnrampVerification()
  const [fundingState, setFundingState] = useState<FundingState>('idle')
  const [error, setError] = useState<string | null>(null)
  const [paymentLinkUrl, setPaymentLinkUrl] = useState<string | null>(null)
  const [paymentTotal, setPaymentTotal] = useState<number | null>(null)
  const [quoteLoading, setQuoteLoading] = useState(!allowAmountInput)
  const [paymentLinkLoaded, setPaymentLinkLoaded] = useState(false)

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
  const inAppWarning = inAppBrowser && (
    <OnrampAlert>
      {`${payLabelFor(inAppBrowser.os)} doesn’t work inside ${
        IN_APP_BROWSER_NAMES[inAppBrowser.app]
      }. `}
      {openExternallySteps(inAppBrowser)}
    </OnrampAlert>
  )
  // Coinbase Headless Google Pay is only supported in native Android WebViews,
  // never in web browser iframes. Never request GUEST_CHECKOUT_GOOGLE_PAY from
  // web browsers; on Android web, surface a direct switch to paying by card.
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
      if (!address || !debouncedEthAmount || debouncedEthAmount <= 0 || isWaitingForGasEstimate) {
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
          onQuoteCalculated?.(debouncedEthAmount, subtotal, total, total - subtotal)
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

  // Runs once, by itself after a moment so the buyer sees the confirmation, or
  // sooner if they press Continue.
  const continuedRef = useRef(false)
  const handleSuccessAck = useCallback(() => {
    if (continuedRef.current) return
    continuedRef.current = true
    onBalanceSufficientRef.current?.()
    onSuccessRef.current?.()
  }, [])

  useEffect(() => {
    if (fundingState !== 'success' || waitForFundsInApp) return
    const timer = setTimeout(handleSuccessAck, AUTO_CONTINUE_MS)
    return () => clearTimeout(timer)
  }, [fundingState, waitForFundsInApp, handleSuccessAck])

  const phase: OnrampPhase =
    fundingState === 'processing' || fundingState === 'success' ? 'pending' : 'choosing'
  useEffect(() => {
    onPhaseChange?.(phase)
  }, [phase, onPhaseChange])

  const handleCreateOrder = useCallback(async () => {
    if (!verification.isReady) {
      setError('Confirm your phone and email first.')
      return
    }
    if (!effectiveEthAmount || effectiveEthAmount <= 0) {
      setError('Enter an amount to continue.')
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
          // The terms sit beside the button, which says pressing it accepts them.
          agreementAcceptedAt: new Date().toISOString(),
          partnerUserRef,
          domain: typeof window !== 'undefined' ? window.location.host : undefined,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        console.error('[CBHeadlessOnramp] order failed:', res.status, data)
        setError(coinbaseOrderErrorMessage(data?.errorType))
        setFundingState('idle')
        return
      }

      let url: string | undefined = data?.paymentLink?.url
      if (!url) {
        console.error('[CBHeadlessOnramp] order has no payment link')
        setError(coinbaseOrderErrorMessage())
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

      setPaymentLinkLoaded(false)
      setPaymentLinkUrl(url)
      setFundingState('ready')
    } catch (err: any) {
      console.error('[CBHeadlessOnramp] could not start checkout:', err)
      setError(coinbaseOrderErrorMessage())
      setFundingState('idle')
    }
  }, [
    address,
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
            onUnsupportedRef.current('unavailable')
            setFundingState('idle')
            setPaymentLinkUrl(null)
            break
          }
          setError(coinbaseEventErrorMessage(errorCode, LOAD_FAILED))
          setFundingState('idle')
          setPaymentLinkUrl(null)
          break
        }
        case 'onramp_api.commit_error': {
          setError(coinbaseEventErrorMessage(errorCode))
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
          setError(coinbaseEventErrorMessage(errorCode, DELIVERY_FAILED))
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

  const shell = { embedded, fullWidth, onClose: handleExit }

  if (fundingState === 'success') {
    // In-app mode: the parent polls for the funds and reveals its own action
    // (e.g. the Contribute button) the moment they land.
    return (
      <OnrampShell {...shell} onClose={waitForFundsInApp ? undefined : handleSuccessAck}>
        <OnrampStatus
          key="success"
          tone={waitForFundsInApp ? 'progress' : 'done'}
          title="Payment received. Finishing up."
          actions={
            !waitForFundsInApp && (
              <button type="button" onClick={handleSuccessAck} className={primaryButtonClass}>
                Continue
              </button>
            )
          }
        >
          <p>
            {waitForFundsInApp
              ? 'This usually takes about a minute. Keep this page open and you can carry on as soon as it’s done.'
              : 'This usually takes about a minute.'}
          </p>
        </OnrampStatus>
      </OnrampShell>
    )
  }

  const total =
    paymentTotal ??
    (ethAmount > 0 && (asset === 'USDC' || ethPriceUsd)
      ? estimateOnrampFiatUsd(ethAmount, asset, ethPriceUsd ?? undefined)
      : undefined)
  const amount = total ? formatUsd(total, { cents: paymentTotal != null }) : null

  if ((fundingState === 'ready' || fundingState === 'processing') && paymentLinkUrl) {
    const processing = fundingState === 'processing'
    return (
      <OnrampShell {...shell}>
        {processing && (
          <OnrampStatus key="processing" tone="progress" title="Payment sent. Finishing up.">
            <p>
              This usually takes about a minute. Keep this page open to carry on by itself. If you
              close it, your money will still arrive.
            </p>
          </OnrampStatus>
        )}
        {/* Coinbase reports the result from this frame, so it stays mounted while processing. */}
        <div
          className={processing ? 'h-0 overflow-hidden' : 'space-y-4 px-5 pb-5 pt-6'}
          aria-hidden={processing}
        >
          <PayAmount
            amount={amount}
            note={
              nativeApplePay
                ? 'You’ll see the final total before you pay.'
                : 'Scan the code with your iPhone to pay. You’ll see the final total first.'
            }
          />
          {error && <OnrampAlert>{error}</OnrampAlert>}
          <div className="relative overflow-hidden rounded-xl bg-white/5">
            {!paymentLinkLoaded && (
              <div className="absolute inset-0 flex items-center justify-center text-sm text-neutral-400">
                <PendingLabel>Loading {payLabel}…</PendingLabel>
              </div>
            )}
            {/* Safari renders just a button (short); other browsers render a full
                QR-code screen that needs more height. */}
            <iframe
              title="Coinbase payment"
              src={paymentLinkUrl}
              allow="payment *; camera *; microphone *; accelerometer *; gyroscope *; magnetometer *"
              sandbox="allow-scripts allow-same-origin"
              referrerPolicy="no-referrer"
              onLoad={() => setPaymentLinkLoaded(true)}
              className="relative w-full"
              style={{
                height: nativeApplePay ? 220 : 560,
                maxHeight: nativeApplePay ? '60vh' : '90vh',
                border: 'none',
              }}
            />
          </div>
          {inAppWarning}
          <FallbackOptions
            embedded={embedded}
            needsIphone={!nativeApplePay}
            onUseAccountFlow={onUseAccountFlow}
            onUnsupported={onUnsupported}
          />
        </div>
      </OnrampShell>
    )
  }

  if (isAndroidWeb) {
    return (
      <OnrampShell {...shell}>
        <OnrampStatus
          key="android"
          tone="problem"
          title="Apple Pay isn’t available on this phone"
          actions={
            <>
              {onUnsupported && (
                <button
                  type="button"
                  onClick={() => onUnsupported()}
                  className={primaryButtonClass}
                >
                  Pay with Google Pay or card
                </button>
              )}
              <AccountFlowButton onUseAccountFlow={onUseAccountFlow} />
            </>
          }
        />
      </OnrampShell>
    )
  }

  const amountLoading =
    isWaitingForGasEstimate || (debouncedEthAmount > 0 && quoteLoading && paymentTotal == null)

  return (
    <OnrampShell {...shell}>
      <OnrampBody>
        {inAppWarning}
        {allowAmountInput ? (
          <div className="space-y-2">
            <UsdAmountInput
              id="cbheadless-amount-input"
              min="0"
              value={usdInputString}
              onChange={setUsdInputString}
            />
            {effectiveEthAmount > 0 && paymentTotal != null && !quoteLoading && (
              <p className="text-sm text-neutral-400">
                About {formatUsd(paymentTotal, { cents: true })} with fees
              </p>
            )}
          </div>
        ) : (
          <PayAmount
            amount={amount}
            loading={amountLoading}
            note={
              amount || amountLoading
                ? 'This is an estimate. You’ll see the final total, with fees, before you pay.'
                : undefined
            }
          />
        )}

        {!verification.isReady && (
          <OnrampVerificationCard verification={verification} payLabel={payLabel} />
        )}

        {error && <OnrampAlert>{error}</OnrampAlert>}

        {verification.isReady && (
          <PrivyWeb3Button
            noGradient
            dataTestId="cbheadless-submit-button"
            label={
              fundingState === 'creating' ? (
                <PendingLabel>Getting {payLabel} ready…</PendingLabel>
              ) : error ? (
                'Try again'
              ) : (
                `Continue to ${payLabel}`
              )
            }
            loadingLabel={`Getting ${payLabel} ready…`}
            showSignInLabel={false}
            action={handleCreateOrder}
            className={primaryButtonClass}
            skipNetworkCheck={true}
            isDisabled={
              fundingState === 'creating' || isWaitingForGasEstimate || effectiveEthAmount <= 0
            }
          />
        )}

        <PayFinePrint>
          <p>
            Payment is handled by Coinbase. No account needed. New buyers can pay up to $
            {COINBASE_GUEST_MAX_USD} a week.
            {!nativeApplePay && ' You’ll scan a code with your iPhone.'}
          </p>
          {verification.isReady && (
            <p data-testid="cbheadless-terms">
              By continuing, you agree to Coinbase’s{' '}
              <TermsLink href={COINBASE_TERMS_URL}>Guest Checkout Terms</TermsLink>,{' '}
              <TermsLink href={COINBASE_USER_AGREEMENT_URL}>User Agreement</TermsLink> and{' '}
              <TermsLink href={COINBASE_PRIVACY_URL}>Privacy Policy</TermsLink>.
            </p>
          )}
        </PayFinePrint>

        <FallbackOptions
          embedded={embedded}
          needsIphone={!nativeApplePay}
          onUseAccountFlow={onUseAccountFlow}
          onUnsupported={onUnsupported}
        />

        <PurchaseDetails
          cryptoAmount={allowAmountInput ? 0 : ethAmount}
          asset={asset}
          chainName={selectedChain?.name}
        />
      </OnrampBody>
    </OnrampShell>
  )
}

function TermsLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="underline underline-offset-2 hover:text-white"
    >
      {children}
    </a>
  )
}

function AccountFlowButton({
  onUseAccountFlow,
}: {
  onUseAccountFlow?: () => void | Promise<void>
}) {
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  if (!onUseAccountFlow) return null

  return (
    <>
      <button
        type="button"
        disabled={loading}
        onClick={async () => {
          setFailed(false)
          setLoading(true)
          try {
            await onUseAccountFlow()
          } catch (err) {
            console.error('[CBHeadlessOnramp] hosted fallback failed:', err)
            setFailed(true)
          } finally {
            setLoading(false)
          }
        }}
        className={secondaryButtonClass}
      >
        {loading ? <PendingLabel>Opening Coinbase…</PendingLabel> : 'Use your Coinbase account'}
      </button>
      {failed && (
        <OnrampAlert>We couldn’t open Coinbase. You haven’t been charged. Try again.</OnrampAlert>
      )}
    </>
  )
}

/**
 * Coinbase's guest/debit-card checkout was deprecated, so someone who can't use
 * Apple Pay either signs in to an existing Coinbase account or pays by card with
 * another provider. Embedded, the parent already lists those ways.
 */
function FallbackOptions({
  embedded,
  needsIphone,
  onUseAccountFlow,
  onUnsupported,
}: {
  embedded: boolean
  needsIphone: boolean
  onUseAccountFlow?: () => void | Promise<void>
  onUnsupported?: (reason?: 'unavailable') => void
}) {
  const showCard = onUnsupported && (needsIphone || !embedded)
  const showAccount = onUseAccountFlow && !embedded
  if (!showCard && !showAccount) return null

  return (
    <div className="space-y-3">
      {showCard && (
        <p className="text-center text-sm text-neutral-300">
          {needsIphone ? 'No iPhone?' : 'Can’t use Apple Pay?'}{' '}
          <button
            type="button"
            data-testid="cbheadless-pay-with-card"
            onClick={() => onUnsupported()}
            className={textButtonClass}
          >
            Pay with a card
          </button>
        </p>
      )}
      {showAccount && <AccountFlowButton onUseAccountFlow={onUseAccountFlow} />}
    </div>
  )
}
