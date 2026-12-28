import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { type MoonPayWidgetRequest, requestMoonPayWidgetUrl } from '@/lib/moonpay/requestWidgetUrl'
import { canUseMoonPayWidget } from '@/lib/moonpay/widget'
import { estimateOnrampFiatUsd, OnrampAsset } from '@/lib/onramp/assets'
import { defaultFiatCurrencyForCountry } from '@/lib/onramp/fiatCurrency'
import { formatUsd } from '@/lib/onramp/formatFiat'
import {
  clearOnrampReturn,
  clearOnrampReturnIntent,
  setOnrampReturn,
  setOnrampReturnIntent,
} from '@/lib/onramp/onrampReturn'
import { useMoonPay } from '@/lib/privy/hooks/useMoonPay'
import { getChainSlug } from '@/lib/thirdweb/chain'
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
} from '../onramp/OnrampLayout'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import { MoonPayWidgetModal } from './MoonPayWidgetModal'

type FundingState = 'idle' | 'opening' | 'waiting' | 'sufficient'

/** `late`: a payment may still arrive, so check again before paying twice. */
interface MoonPayError {
  kind: 'start' | 'late'
  message: string
}

const START_FAILED = 'We couldn’t open the payment window. You haven’t been charged. Try again.'

/** A signed link is reused this long, so hovering again doesn't request another. */
const WIDGET_URL_MAX_AGE_MS = 5 * 60 * 1000

interface MoonPayOnrampProps {
  address: string
  selectedChain: any
  /**
   * Crypto amount to pre-fill. Interpreted as the selected `asset` (ETH by
   * default, or USDC when `asset="USDC"`).
   */
  ethAmount: number
  /** Crypto to purchase. Defaults to ETH (native). */
  asset?: OnrampAsset
  country?: string | null
  /** ETH price for the displayed estimate. Undefined while loading, null if unavailable. */
  ethPriceUsd?: number | null
  /** The buyer's region and amount qualify for MoonPay's shorter identity check. */
  express?: boolean
  context?: string
  onExit?: () => void
  returnPath?: string
  /** Called just before the MoonPay widget opens (e.g. cache form data) */
  onBeforeOpen?: () => Promise<void>
  /** Called when the MoonPay widget closes (purchase submitted, funds in flight) */
  onPurchaseSubmitted?: () => void
  /** When true, stretches to parent width */
  fullWidth?: boolean
  /** When true, drops the outer card chrome so it can be nested inside another card */
  embedded?: boolean
  /** Optional: poll until balance is sufficient, then call onBalanceSufficient */
  checkBalanceSufficient?: () => Promise<boolean>
  onBalanceSufficient?: () => void
  /** Optional: refetch on-chain balance before each poll so newly arrived funds are detected */
  refetchBalance?: () => Promise<void>
  /** Milliseconds between each balance poll. Default: 15000 */
  pollIntervalMs?: number
  /** How long (minutes) to keep polling. Default: 30 */
  pollMaxMinutes?: number
  isWaitingForGasEstimate?: boolean
  onPhaseChange?: (phase: OnrampPhase) => void
}

const POLL_INTERVAL_DEFAULT = 15_000
const POLL_MAX_MINUTES_DEFAULT = 30

export function MoonPayOnramp({
  address,
  selectedChain,
  ethAmount,
  asset = 'ETH',
  country,
  ethPriceUsd,
  express = false,
  context,
  onExit,
  returnPath,
  onBeforeOpen,
  onPurchaseSubmitted,
  fullWidth = false,
  embedded = false,
  checkBalanceSufficient,
  onBalanceSufficient,
  refetchBalance,
  pollIntervalMs = POLL_INTERVAL_DEFAULT,
  pollMaxMinutes = POLL_MAX_MINUTES_DEFAULT,
  isWaitingForGasEstimate = false,
  onPhaseChange,
}: MoonPayOnrampProps) {
  const fund = useMoonPay()

  const [fundingState, setFundingState] = useState<FundingState>('idle')
  const [error, setError] = useState<MoonPayError | null>(null)
  // Set once per opening: the amount shrinks as funds arrive, and a new link
  // would reload the checkout under the buyer.
  const [widgetUrl, setWidgetUrl] = useState<Promise<string> | null>(null)
  // Once MoonPay's widget can't serve this user, stay on Privy's pop-up.
  const [widgetUnavailable, setWidgetUnavailable] = useState(false)

  const canUseWidget =
    !widgetUnavailable && ethAmount > 0 && canUseMoonPayWidget(selectedChain?.id, asset)

  const pollTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const pollStartRef = useRef<number | null>(null)
  const isPollInFlightRef = useRef(false)

  const onBalanceSufficientRef = useRef(onBalanceSufficient)
  useEffect(() => {
    onBalanceSufficientRef.current = onBalanceSufficient
  }, [onBalanceSufficient])

  const checkBalanceSufficientRef = useRef(checkBalanceSufficient)
  useEffect(() => {
    checkBalanceSufficientRef.current = checkBalanceSufficient
  }, [checkBalanceSufficient])

  const refetchBalanceRef = useRef(refetchBalance)
  useEffect(() => {
    refetchBalanceRef.current = refetchBalance
  }, [refetchBalance])

  const stopPolling = useCallback(() => {
    if (pollTimeoutRef.current) {
      clearTimeout(pollTimeoutRef.current)
      pollTimeoutRef.current = null
    }
    isPollInFlightRef.current = false
  }, [])

  // Recursive setTimeout instead of setInterval to prevent overlapping async polls
  const schedulePoll = useCallback(
    (delayMs: number) => {
      pollTimeoutRef.current = setTimeout(async () => {
        if (isPollInFlightRef.current) return
        isPollInFlightRef.current = true

        const elapsed = Date.now() - (pollStartRef.current ?? Date.now())
        const maxMs = pollMaxMinutes * 60 * 1000

        try {
          // Refetch on-chain balance first so newly arrived funds are seen
          await refetchBalanceRef.current?.()
          const sufficient = await checkBalanceSufficientRef.current?.()
          if (sufficient) {
            stopPolling()
            setFundingState('sufficient')
            onBalanceSufficientRef.current?.()
            return
          }
        } catch {
          // Swallow polling errors — just keep trying
        }

        isPollInFlightRef.current = false

        if (elapsed >= maxMs) {
          stopPolling()
          setError({
            kind: 'late',
            message:
              'It can still come through. MoonPay’s emails show where it is. Look there before you pay again.',
          })
          return
        }

        // Schedule the next poll only after this one finishes
        schedulePoll(pollIntervalMs)
      }, delayMs)
    },
    [pollIntervalMs, pollMaxMinutes, stopPolling]
  )

  const startPolling = useCallback(() => {
    if (!checkBalanceSufficientRef.current) return
    stopPolling()
    pollStartRef.current = Date.now()
    schedulePoll(pollIntervalMs)
  }, [pollIntervalMs, schedulePoll, stopPolling])

  useEffect(() => () => stopPolling(), [stopPolling])

  const fundWithPrivy = useCallback(async () => {
    try {
      setFundingState('opening')

      // Privy's fiat onramp pre-fills a FIAT (USD) amount, not a token amount.
      // Convert the crypto deficit to USD (with a small buffer for fees and
      // price drift) so the purchase covers the amount the user actually needs.
      let fiatAmount: number | undefined
      if (ethAmount > 0) {
        if (asset === 'USDC') {
          fiatAmount = estimateOnrampFiatUsd(ethAmount, 'USDC')
        } else {
          try {
            const res = await fetch('/api/coinbase/eth-price')
            if (res.ok) {
              const { price } = await res.json()
              fiatAmount = estimateOnrampFiatUsd(ethAmount, 'ETH', price)
            }
          } catch {
            // Price lookup failed — fall back to letting the user enter the amount.
          }
        }
      }

      // Remember where we are before opening the widget. The provider's KYC /
      // 3-D Secure step can perform a top-level redirect (Privy's in-app onramp
      // has no return-URL option), which would otherwise drop the user on the
      // site root. The breadcrumb lets us send them back here on the next load.
      setOnrampReturn(returnPath)
      setOnrampReturnIntent({
        address,
        chainSlug: getChainSlug(selectedChain),
        context,
        provider: 'moonpay',
      })

      // fund() opens Privy's in-app modal and resolves once the user finishes (or
      // exits) the flow. It rejects if the user closes the modal before submitting.
      // Pass the known address directly — Privy's useWallets() list can be empty
      // right after load, which would otherwise throw "No wallet selected to fund".
      const result = await fund(fiatAmount, selectedChain?.id, address, asset, country)

      // Resolved in-context (no redirect happened) — the breadcrumb isn't needed.
      clearOnrampReturn()
      clearOnrampReturnIntent()

      setFundingState('waiting')
      onPurchaseSubmitted?.()

      // If Privy already confirmed delivery, the balance poll will pick it up on
      // its first tick. Otherwise we keep polling until funds arrive.
      if (checkBalanceSufficient) {
        startPolling()
      } else if (result?.status === 'confirmed') {
        setFundingState('sufficient')
      }
    } catch (err: any) {
      // A rejection most often means the user closed the funding modal before
      // submitting — treat that as a quiet cancel rather than a hard error.
      const message: string = err?.message ?? ''
      const userCancelled = /exit|close|cancel|dismiss/i.test(message)
      clearOnrampReturn()
      clearOnrampReturnIntent()
      setFundingState('idle')
      if (!userCancelled) {
        console.error('[MoonPayOnramp] checkout failed:', err)
        setError({ kind: 'start', message: START_FAILED })
      }
    }
  }, [
    address,
    ethAmount,
    asset,
    country,
    context,
    selectedChain,
    returnPath,
    onPurchaseSubmitted,
    fund,
    checkBalanceSufficient,
    startPolling,
  ])

  const widgetRequest = useMemo<MoonPayWidgetRequest | null>(
    () =>
      address && canUseWidget
        ? {
            address,
            chainId: selectedChain.id,
            asset,
            cryptoAmount: ethAmount,
            baseCurrencyCode: defaultFiatCurrencyForCountry(country),
          }
        : null,
    [address, canUseWidget, selectedChain?.id, asset, ethAmount, country]
  )
  const preparedUrlRef = useRef<{ key: string; at: number; url: Promise<string> } | null>(null)

  // Started when the buyer reaches for the button rather than on mount, because
  // the endpoint is rate limited per visitor.
  const prepareWidgetUrl = useCallback((): Promise<string> | null => {
    if (!widgetRequest) return null
    const key = JSON.stringify(widgetRequest)
    const prepared = preparedUrlRef.current
    if (prepared?.key === key && Date.now() - prepared.at < WIDGET_URL_MAX_AGE_MS) {
      return prepared.url
    }
    const url = requestMoonPayWidgetUrl(widgetRequest)
    const entry = { key, at: Date.now(), url }
    preparedUrlRef.current = entry
    url.catch(() => {
      if (preparedUrlRef.current === entry) preparedUrlRef.current = null
    })
    return url
  }, [widgetRequest])

  const handleFund = useCallback(async () => {
    if (!address) {
      setError({ kind: 'start', message: 'Sign in again, then try again.' })
      return
    }

    setError(null)
    setFundingState('opening')
    const url = prepareWidgetUrl()
    try {
      if (onBeforeOpen) {
        await onBeforeOpen()
      }
    } catch (err: any) {
      console.error('[MoonPayOnramp] could not prepare checkout:', err)
      setFundingState('idle')
      setError({ kind: 'start', message: START_FAILED })
      return
    }

    if (url) {
      setWidgetUrl(url)
      // The embedded widget doesn't report purchases, so watch the balance
      // while it's open and continue as soon as the funds land.
      if (checkBalanceSufficient) startPolling()
      return
    }
    await fundWithPrivy()
  }, [address, onBeforeOpen, prepareWidgetUrl, checkBalanceSufficient, startPolling, fundWithPrivy])

  const handleWidgetClose = useCallback(() => {
    setWidgetUrl(null)
    // The link names one purchase, so the next opening needs a new one.
    preparedUrlRef.current = null
    // A purchase may still be settling after the widget closes, so keep
    // watching the balance; the waiting screen lets the user stop.
    setFundingState(checkBalanceSufficient ? 'waiting' : 'idle')
  }, [checkBalanceSufficient])

  const handleWidgetUnavailable = useCallback(
    (reason: string) => {
      console.warn('[MoonPayOnramp] MoonPay widget unavailable, using Privy:', reason)
      stopPolling()
      setWidgetUrl(null)
      setWidgetUnavailable(true)
      void fundWithPrivy()
    },
    [stopPolling, fundWithPrivy]
  )

  const handleExit = useCallback(() => {
    stopPolling()
    clearOnrampReturn()
    clearOnrampReturnIntent()
    setFundingState('idle')
    onExit?.()
  }, [stopPolling, onExit])

  const phase: OnrampPhase =
    fundingState === 'waiting' || fundingState === 'sufficient' ? 'pending' : 'choosing'
  useEffect(() => {
    onPhaseChange?.(phase)
  }, [phase, onPhaseChange])

  const handleNotPaid = () => {
    stopPolling()
    setError(null)
    setFundingState('idle')
  }

  const renderContent = () => {
    if (error?.kind === 'late') {
      return (
        <OnrampStatus
          key="late"
          tone="problem"
          title="Your payment hasn’t arrived yet"
          actions={
            <>
              <button
                type="button"
                onClick={() => {
                  setError(null)
                  startPolling()
                }}
                className={primaryButtonClass}
              >
                Check again
              </button>
              <button type="button" onClick={handleNotPaid} className={secondaryButtonClass}>
                Back to payment
              </button>
            </>
          }
        >
          <p>{error.message}</p>
        </OnrampStatus>
      )
    }

    if (fundingState === 'sufficient') {
      return (
        <OnrampStatus
          key="done"
          tone="done"
          title="Payment received"
          actions={
            onExit && (
              <button type="button" onClick={handleExit} className={primaryButtonClass}>
                Done
              </button>
            )
          }
        />
      )
    }

    if (fundingState === 'waiting') {
      return (
        <OnrampStatus
          key="waiting"
          tone="progress"
          title="Waiting for your payment to arrive"
          actions={
            <>
              {!checkBalanceSufficient && onExit && (
                <button type="button" onClick={handleExit} className={secondaryButtonClass}>
                  Done
                </button>
              )}
              <button type="button" onClick={handleNotPaid} className={secondaryButtonClass}>
                I haven’t paid yet
              </button>
            </>
          }
        >
          <p>
            If you’ve paid, it usually takes 5 to 30 minutes, and MoonPay will email you. You can
            close this page and finish later. Your money will still arrive.
          </p>
        </OnrampStatus>
      )
    }

    const estimatedUsd =
      ethAmount > 0 && (asset === 'USDC' || ethPriceUsd)
        ? estimateOnrampFiatUsd(ethAmount, asset, ethPriceUsd ?? undefined)
        : undefined
    const amountLoading =
      isWaitingForGasEstimate || (ethAmount > 0 && asset !== 'USDC' && ethPriceUsd === undefined)
    const hasAmount = Boolean(estimatedUsd) || amountLoading

    return (
      <OnrampBody>
        <PayAmount
          amount={estimatedUsd ? formatUsd(Math.ceil(estimatedUsd), { country }) : null}
          loading={amountLoading}
          note={
            hasAmount
              ? 'This is an estimate. You’ll see the final total, with fees, before you pay.'
              : undefined
          }
        />

        {error && <OnrampAlert>{error.message}</OnrampAlert>}

        <div
          onPointerEnter={prepareWidgetUrl}
          onFocus={prepareWidgetUrl}
          onTouchStart={prepareWidgetUrl}
        >
          <PrivyWeb3Button
            noGradient
            dataTestId="moonpay-onramp-submit-button"
            label={
              fundingState === 'opening' ? (
                <PendingLabel>Opening payment…</PendingLabel>
              ) : error ? (
                'Try again'
              ) : (
                'Continue to payment'
              )
            }
            loadingLabel="Opening payment…"
            showSignInLabel={false}
            action={handleFund}
            className={primaryButtonClass}
            skipNetworkCheck={true}
            isDisabled={fundingState === 'opening' || isWaitingForGasEstimate}
          />
        </div>

        <PayFinePrint>
          <p>
            {express
              ? 'Payment is handled by MoonPay. With a debit card, Apple Pay or Google Pay you give your name, date of birth, address and nationality. No SSN or ID upload. Credit cards need more checks.'
              : 'Payment is handled by MoonPay. Pay by card, Apple Pay, Google Pay or bank transfer. You may be asked for ID.'}
          </p>
        </PayFinePrint>

        <PurchaseDetails cryptoAmount={ethAmount} asset={asset} chainName={selectedChain?.name} />
      </OnrampBody>
    )
  }

  return (
    <OnrampShell embedded={embedded} fullWidth={fullWidth} onClose={handleExit}>
      {widgetUrl && fundingState !== 'sufficient' && (
        <MoonPayWidgetModal
          url={widgetUrl}
          onClose={handleWidgetClose}
          onUnavailable={handleWidgetUnavailable}
        />
      )}
      {renderContent()}
    </OnrampShell>
  )
}
