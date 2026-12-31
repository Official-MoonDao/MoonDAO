import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { estimateOnrampFiatUsd, OnrampAsset } from '@/lib/onramp/assets'
import {
  canAutoSwapUsdcToEth,
  computeUsdcAmountToSwap,
  computeUsdcNeededForEth,
  executeAutoUsdcToEthSwap,
  MIN_AUTO_SWAP_USDC,
  readArbitrumUsdcBalance,
  SwapRejectedError,
} from '@/lib/onramp/autoSwapUsdcToEth'
import { isStripeCryptoOnrampRegion } from '@/lib/onramp/fiatCurrency'
import { formatUsd } from '@/lib/onramp/formatFiat'
import {
  type CardSwapRequest,
  clearOnrampReturn,
  clearOnrampReturnIntent,
  matchesOnrampReturnIntent,
  readOnrampReturnIntent,
  rememberCardSwap,
  setOnrampReturn,
  setOnrampReturnIntent,
} from '@/lib/onramp/onrampReturn'
import { useCardDeposit } from '@/lib/privy/hooks/useCardDeposit'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { getAccessToken, usePrivy, useWallets } from '@/lib/wallet/hooks'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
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
  UsdAmountInput,
} from './OnrampLayout'

type CardFundingState =
  | 'idle'
  | 'opening'
  | 'waiting_usdc'
  | 'swapping'
  | 'waiting_funds'
  | 'sufficient'

/**
 * - `start`: nothing was paid, so the buyer can press the button again.
 * - `late`: a payment may still arrive, so check again before paying twice.
 * - `convert`: the payment arrived and only the conversion needs repeating.
 */
interface CardError {
  kind: 'start' | 'late' | 'convert'
  message: string
}

const START_FAILED = 'We couldn’t open the card payment. You haven’t been charged. Try again.'
const LATE_MESSAGE =
  'It can still come through. Look for a receipt in your email before you pay again.'
const CONVERT_FAILED =
  'Your payment arrived, but the last step didn’t finish. Your money is safe in your account.'

interface PrivyCardOnrampProps {
  address: string
  selectedChain: any
  /**
   * Crypto amount to pre-fill, interpreted in `asset` units (ETH by default,
   * or USDC when `asset="USDC"`).
   */
  ethAmount: number
  asset?: OnrampAsset
  country?: string | null
  /** ETH price already loaded by a parent, so the amount shows at once. */
  ethPriceUsd?: number
  context?: string
  allowAmountInput?: boolean
  onExit?: () => void
  returnPath?: string
  onBeforeOpen?: () => Promise<void>
  onPurchaseSubmitted?: () => void
  fullWidth?: boolean
  embedded?: boolean
  checkBalanceSufficient?: () => Promise<boolean>
  onBalanceSufficient?: () => void
  refetchBalance?: () => Promise<void>
  pollIntervalMs?: number
  pollMaxMinutes?: number
  isWaitingForGasEstimate?: boolean
  onPhaseChange?: (phase: OnrampPhase) => void
}

const POLL_INTERVAL_DEFAULT = 4_000
const POLL_MAX_MINUTES_DEFAULT = 30

export function PrivyCardOnramp({
  address,
  selectedChain,
  ethAmount,
  asset = 'ETH',
  country,
  ethPriceUsd,
  context,
  allowAmountInput = false,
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
}: PrivyCardOnrampProps) {
  const depositCard = useCardDeposit()
  const { user } = usePrivy()
  const { wallets } = useWallets()

  const isPrivyEmbedded = useMemo(
    () =>
      Boolean(
        address &&
          (wallets?.some(
            (w: any) =>
              w?.walletClientType === 'privy' && w?.address?.toLowerCase() === address.toLowerCase()
          ) ||
            user?.linkedAccounts?.some(
              (a: any) =>
                a?.type === 'wallet' &&
                a?.walletClientType === 'privy' &&
                a?.address?.toLowerCase() === address.toLowerCase()
            ))
      ),
    [address, wallets, user]
  )

  // Embedded Privy wallets on Arbitrum buy USDC via Stripe/Meld and auto-swap
  // to ETH so US/EU credit & debit cards work without Coinbase's Apple Pay trap.
  const shouldAutoSwap = useMemo(
    () => asset === 'ETH' && canAutoSwapUsdcToEth({ chainId: selectedChain?.id, isPrivyEmbedded }),
    [asset, selectedChain?.id, isPrivyEmbedded]
  )

  const [fundingState, setFundingState] = useState<CardFundingState>('idle')
  const [error, setError] = useState<CardError | null>(null)
  /** True once a payment is known to have gone through, not just been attempted. */
  const [paymentReceived, setPaymentReceived] = useState(false)
  const [usdInputString, setUsdInputString] = useState('')
  const [ethPrice, setEthPrice] = useState<number | null>(ethPriceUsd ?? null)
  const [ethPriceSettled, setEthPriceSettled] = useState(asset === 'USDC' || !!ethPriceUsd)

  useEffect(() => {
    if (asset === 'USDC') return
    let cancelled = false
    fetch('/api/coinbase/eth-price')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!cancelled && d?.price > 0) setEthPrice(d.price)
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setEthPriceSettled(true)
      })
    return () => {
      cancelled = true
    }
  }, [asset])

  const estimatedUsd = useMemo(() => {
    if (allowAmountInput) {
      const usd = parseFloat(usdInputString) || 0
      return usd > 0 ? usd : undefined
    }
    if (ethAmount <= 0) return undefined
    if (asset === 'USDC') return estimateOnrampFiatUsd(ethAmount, 'USDC')
    if (shouldAutoSwap && ethPrice && ethPrice > 0) {
      return computeUsdcNeededForEth(ethAmount, ethPrice)
    }
    return estimateOnrampFiatUsd(ethAmount, 'ETH', ethPrice ?? undefined)
  }, [allowAmountInput, usdInputString, ethAmount, asset, shouldAutoSwap, ethPrice])

  const pollTimeoutRef = useRef<NodeJS.Timeout | null>(null)
  const pollStartRef = useRef<number | null>(null)
  const isPollInFlightRef = useRef(false)
  const swapAbortRef = useRef<AbortController | null>(null)
  const baselineUsdcRef = useRef<number>(0)
  const targetUsdcRef = useRef<number>(0)
  const swapRequestRef = useRef<CardSwapRequest | null>(null)

  const onBalanceSufficientRef = useRef(onBalanceSufficient)
  const checkBalanceSufficientRef = useRef(checkBalanceSufficient)
  const refetchBalanceRef = useRef(refetchBalance)
  useEffect(() => {
    onBalanceSufficientRef.current = onBalanceSufficient
    checkBalanceSufficientRef.current = checkBalanceSufficient
    refetchBalanceRef.current = refetchBalance
  }, [onBalanceSufficient, checkBalanceSufficient, refetchBalance])

  const stopPolling = useCallback(() => {
    if (pollTimeoutRef.current) {
      clearTimeout(pollTimeoutRef.current)
      pollTimeoutRef.current = null
    }
    isPollInFlightRef.current = false
  }, [])

  useEffect(
    () => () => {
      stopPolling()
      swapAbortRef.current?.abort()
    },
    [stopPolling]
  )

  const pollFinalBalance = useCallback(
    (delayMs: number) => {
      pollTimeoutRef.current = setTimeout(async () => {
        if (isPollInFlightRef.current) return
        isPollInFlightRef.current = true
        const elapsed = Date.now() - (pollStartRef.current ?? Date.now())
        const maxMs = pollMaxMinutes * 60 * 1000

        try {
          await refetchBalanceRef.current?.()
          const sufficient = await checkBalanceSufficientRef.current?.()
          if (sufficient) {
            stopPolling()
            setFundingState('sufficient')
            onBalanceSufficientRef.current?.()
            return
          }
        } catch {
          // Retry on next tick.
        }

        isPollInFlightRef.current = false
        if (elapsed >= maxMs) {
          stopPolling()
          setError({ kind: 'late', message: LATE_MESSAGE })
          return
        }
        pollFinalBalance(pollIntervalMs)
      }, delayMs)
    },
    [pollIntervalMs, pollMaxMinutes, stopPolling]
  )

  const startFinalBalancePolling = useCallback(() => {
    if (!checkBalanceSufficientRef.current) {
      setFundingState('sufficient')
      onBalanceSufficientRef.current?.()
      return
    }
    stopPolling()
    pollStartRef.current = Date.now()
    pollFinalBalance(1_500)
  }, [pollFinalBalance, stopPolling])

  const runUsdcToEthSwap = useCallback(
    async (usdcBalance: number) => {
      // Repeat an unfinished conversion exactly. If it went through after we
      // stopped watching, the balance no longer says what was converted.
      const amountToSwap =
        swapRequestRef.current?.usdcAmount ??
        computeUsdcAmountToSwap({
          usdcBalance,
          baselineUsdc: baselineUsdcRef.current,
          targetUsdc: targetUsdcRef.current || undefined,
        })

      if (!amountToSwap) {
        setError({
          kind: 'convert',
          message:
            'Your payment arrived, but it was too small to finish. Your money is safe in your account.',
        })
        return
      }

      setFundingState('swapping')
      setPaymentReceived(true)
      setError(null)

      const accessToken = await getAccessToken()
      if (!accessToken) {
        setError({
          kind: 'convert',
          message:
            'Your payment arrived, but you’ve been signed out. Sign in again, then try again. Your money is safe.',
        })
        return
      }

      if (!swapRequestRef.current) {
        swapRequestRef.current = {
          usdcAmount: amountToSwap,
          idempotencyKey:
            typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
              ? crypto.randomUUID()
              : `card-swap-${address.slice(2, 10)}-${Date.now()}`,
        }
        rememberCardSwap(swapRequestRef.current)
      }

      swapAbortRef.current?.abort()
      const controller = new AbortController()
      swapAbortRef.current = controller

      try {
        await executeAutoUsdcToEthSwap({
          address,
          usdcAmount: amountToSwap,
          accessToken,
          idempotencyKey: swapRequestRef.current.idempotencyKey,
          signal: controller.signal,
        })
        swapRequestRef.current = null
        clearOnrampReturnIntent()
        setFundingState('waiting_funds')
        startFinalBalancePolling()
      } catch (err: any) {
        if (controller.signal.aborted) return
        // Unless it was refused, keep the request so a retry hits the same swap
        // instead of submitting a second conversion of the same USDC.
        if (err instanceof SwapRejectedError) {
          swapRequestRef.current = null
          rememberCardSwap(undefined)
        }
        console.error('[PrivyCardOnramp] conversion failed:', err)
        setError({ kind: 'convert', message: CONVERT_FAILED })
      }
    },
    [address, startFinalBalancePolling]
  )

  const pollUsdcArrivalThenSwap = useCallback(
    (delayMs: number) => {
      pollTimeoutRef.current = setTimeout(async () => {
        if (isPollInFlightRef.current) return
        isPollInFlightRef.current = true
        const elapsed = Date.now() - (pollStartRef.current ?? Date.now())
        const maxMs = pollMaxMinutes * 60 * 1000

        try {
          const currentUsdc = await readArbitrumUsdcBalance(address)
          const delta = currentUsdc - baselineUsdcRef.current
          if (delta >= MIN_AUTO_SWAP_USDC) {
            stopPolling()
            await runUsdcToEthSwap(currentUsdc)
            return
          }
          // If the user already had enough ETH directly (e.g. Privy delivered ETH),
          // finish immediately without waiting for USDC.
          await refetchBalanceRef.current?.()
          if (await checkBalanceSufficientRef.current?.()) {
            stopPolling()
            clearOnrampReturnIntent()
            setFundingState('sufficient')
            onBalanceSufficientRef.current?.()
            return
          }
        } catch {
          // Keep polling on transient RPC errors.
        }

        isPollInFlightRef.current = false
        if (elapsed >= maxMs) {
          stopPolling()
          setError({ kind: 'late', message: LATE_MESSAGE })
          return
        }
        pollUsdcArrivalThenSwap(pollIntervalMs)
      }, delayMs)
    },
    [address, pollIntervalMs, pollMaxMinutes, runUsdcToEthSwap, stopPolling]
  )

  const resumedSwapRef = useRef(false)
  useEffect(() => {
    if (resumedSwapRef.current || !shouldAutoSwap || !address) return
    const intent = readOnrampReturnIntent()
    if (!intent?.autoSwap || typeof intent.baselineUsdc !== 'number') return
    const matches = matchesOnrampReturnIntent(intent, {
      address,
      chainSlug: getChainSlug(selectedChain),
      context,
    })
    if (!matches) return
    resumedSwapRef.current = true
    baselineUsdcRef.current = intent.baselineUsdc
    targetUsdcRef.current = intent.targetUsdc ?? 0
    swapRequestRef.current = intent.swap ?? null
    setFundingState('waiting_usdc')
    stopPolling()
    pollStartRef.current = Date.now()
    pollUsdcArrivalThenSwap(500)
  }, [address, context, pollUsdcArrivalThenSwap, selectedChain, shouldAutoSwap, stopPolling])

  const handleRetrySwap = useCallback(async () => {
    setError(null)
    try {
      const currentUsdc = await readArbitrumUsdcBalance(address)
      await runUsdcToEthSwap(currentUsdc)
    } catch (err: any) {
      console.error('[PrivyCardOnramp] could not read the balance to convert:', err)
      setError({ kind: 'convert', message: CONVERT_FAILED })
    }
  }, [address, runUsdcToEthSwap])

  const handleFund = useCallback(async () => {
    if (!address) {
      setError({ kind: 'start', message: 'Sign in again, then try again.' })
      return
    }
    if (allowAmountInput && (!estimatedUsd || estimatedUsd <= 0)) {
      setError({ kind: 'start', message: 'Enter an amount to continue.' })
      return
    }

    setError(null)
    setPaymentReceived(false)
    setFundingState('opening')

    try {
      if (onBeforeOpen) {
        await onBeforeOpen()
      }

      if (shouldAutoSwap) {
        try {
          baselineUsdcRef.current = await readArbitrumUsdcBalance(address)
        } catch {
          setFundingState('idle')
          setError({ kind: 'start', message: START_FAILED })
          return
        }
        targetUsdcRef.current = estimatedUsd ?? 0
        swapRequestRef.current = null
      }

      const destinationAsset: OnrampAsset = shouldAutoSwap ? 'USDC' : asset

      setOnrampReturn(returnPath)
      setOnrampReturnIntent({
        address,
        chainSlug: getChainSlug(selectedChain),
        context,
        provider: 'card',
        autoSwap: shouldAutoSwap,
        baselineUsdc: shouldAutoSwap ? baselineUsdcRef.current : undefined,
        targetUsdc: shouldAutoSwap ? targetUsdcRef.current : undefined,
      })
      const result = await depositCard({
        fiatAmount: estimatedUsd,
        chainId: selectedChain?.id,
        address,
        asset: destinationAsset,
        country,
        preferCard: true,
      }).catch((err) => {
        // Privy gave up checking, which does not mean the payment failed.
        if (/payment status/i.test(err?.message ?? '')) return { status: 'submitted' as const }
        throw err
      })

      clearOnrampReturn()
      // Until the USDC is converted, this is what resumes the checkout after a reload.
      if (!shouldAutoSwap) clearOnrampReturnIntent()
      setPaymentReceived(result?.status === 'confirmed')
      onPurchaseSubmitted?.()

      if (shouldAutoSwap) {
        setFundingState('waiting_usdc')
        stopPolling()
        pollStartRef.current = Date.now()
        pollUsdcArrivalThenSwap(1_500)
        return
      }

      setFundingState('waiting_funds')
      if (checkBalanceSufficientRef.current) {
        startFinalBalancePolling()
      } else if (result?.status === 'confirmed') {
        setFundingState('sufficient')
        onBalanceSufficientRef.current?.()
      }
    } catch (err: any) {
      const message: string = err?.message ?? ''
      const userCancelled = /exit|close|cancel|dismiss|abort/i.test(message)
      clearOnrampReturn()
      clearOnrampReturnIntent()
      setFundingState('idle')
      if (!userCancelled) {
        console.error('[PrivyCardOnramp] checkout failed:', err)
        setError({ kind: 'start', message: START_FAILED })
      }
    }
  }, [
    address,
    allowAmountInput,
    asset,
    context,
    country,
    depositCard,
    estimatedUsd,
    onBeforeOpen,
    onPurchaseSubmitted,
    pollUsdcArrivalThenSwap,
    returnPath,
    selectedChain,
    shouldAutoSwap,
    startFinalBalancePolling,
    stopPolling,
  ])

  const handleExit = useCallback(() => {
    stopPolling()
    swapAbortRef.current?.abort()
    clearOnrampReturn()
    clearOnrampReturnIntent()
    setFundingState('idle')
    onExit?.()
  }, [stopPolling, onExit])

  // The payment may still land, so resume the check that timed out.
  const handleCheckAgain = useCallback(() => {
    setError(null)
    if (fundingState === 'waiting_usdc') {
      stopPolling()
      pollStartRef.current = Date.now()
      pollUsdcArrivalThenSwap(500)
      return
    }
    startFinalBalancePolling()
  }, [fundingState, pollUsdcArrivalThenSwap, startFinalBalancePolling, stopPolling])

  const phase: OnrampPhase =
    error?.kind === 'late'
      ? 'stalled'
      : fundingState === 'waiting_usdc' || fundingState === 'swapping'
      ? 'pending-keep-open'
      : fundingState === 'waiting_funds' || fundingState === 'sufficient'
      ? 'pending'
      : 'choosing'
  useEffect(() => {
    onPhaseChange?.(phase)
  }, [phase, onPhaseChange])

  const renderContent = () => {
    if (error?.kind === 'convert') {
      return (
        <OnrampStatus
          key="convert"
          tone="problem"
          title="One step left"
          actions={
            <button type="button" onClick={handleRetrySwap} className={primaryButtonClass}>
              Try again
            </button>
          }
        >
          <p>{error.message}</p>
        </OnrampStatus>
      )
    }

    if (error?.kind === 'late') {
      return (
        <OnrampStatus
          key="late"
          tone="problem"
          title="Your payment hasn’t arrived yet"
          actions={
            <>
              <button type="button" onClick={handleCheckAgain} className={primaryButtonClass}>
                Check again
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null)
                  setFundingState('idle')
                }}
                className={secondaryButtonClass}
              >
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

    if (phase !== 'choosing') {
      return (
        <OnrampStatus
          key="waiting"
          tone="progress"
          title={
            paymentReceived
              ? 'Payment received. Finishing up.'
              : 'Waiting for your payment to arrive'
          }
          actions={
            !checkBalanceSufficient &&
            phase === 'pending' &&
            onExit && (
              <button type="button" onClick={handleExit} className={secondaryButtonClass}>
                Done
              </button>
            )
          }
        >
          {phase === 'pending-keep-open' ? (
            <p>This usually takes a few minutes. Please keep this page open until it’s done.</p>
          ) : (
            <p>
              This usually takes a few minutes. You can close this page and finish later. Your money
              will still arrive.
            </p>
          )}
        </OnrampStatus>
      )
    }

    const amount = estimatedUsd ? formatUsd(Math.ceil(estimatedUsd), { country }) : null
    const amountLoading = isWaitingForGasEstimate || (ethAmount > 0 && !ethPriceSettled)

    return (
      <OnrampBody>
        {allowAmountInput ? (
          <UsdAmountInput
            id="card-onramp-amount-input"
            min="5"
            value={usdInputString}
            onChange={setUsdInputString}
          />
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

        {error && <OnrampAlert>{error.message}</OnrampAlert>}

        <PrivyWeb3Button
          noGradient
          dataTestId="card-onramp-submit-button"
          label={
            fundingState === 'opening' ? (
              <PendingLabel>Opening payment…</PendingLabel>
            ) : error ? (
              'Try again'
            ) : (
              'Pay with card'
            )
          }
          loadingLabel="Opening payment…"
          showSignInLabel={false}
          action={handleFund}
          className={primaryButtonClass}
          skipNetworkCheck={true}
          isDisabled={
            fundingState === 'opening' ||
            isWaitingForGasEstimate ||
            (allowAmountInput && (!estimatedUsd || estimatedUsd <= 0))
          }
        />

        <PayFinePrint>
          <p>
            {isStripeCryptoOnrampRegion(country)
              ? 'Payment is handled by Stripe or another Privy partner.'
              : 'Payment is handled by one of Privy’s partners.'}{' '}
            {country === 'US'
              ? 'You may be asked for your Social Security number and ID.'
              : 'You may be asked for ID.'}
          </p>
        </PayFinePrint>

        <PurchaseDetails
          cryptoAmount={allowAmountInput ? 0 : ethAmount}
          asset={asset}
          chainName={selectedChain?.name}
          convertedFrom={shouldAutoSwap ? 'USDC' : undefined}
        />
      </OnrampBody>
    )
  }

  return (
    <OnrampShell
      embedded={embedded}
      fullWidth={fullWidth}
      testId="card-onramp-content"
      onClose={handleExit}
    >
      {renderContent()}
    </OnrampShell>
  )
}
