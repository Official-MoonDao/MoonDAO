import { XMarkIcon } from '@heroicons/react/24/outline'
import { getAccessToken, usePrivy, useWallets } from '@privy-io/react-auth'
import Image from 'next/image'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { estimateOnrampFiatUsd, OnrampAsset, onrampAssetIcon } from '@/lib/onramp/assets'
import {
  canAutoSwapUsdcToEth,
  computeUsdcAmountToSwap,
  computeUsdcNeededForEth,
  executeAutoUsdcToEthSwap,
  MIN_AUTO_SWAP_USDC,
  readArbitrumUsdcBalance,
} from '@/lib/onramp/autoSwapUsdcToEth'
import { isStripeCryptoOnrampRegion } from '@/lib/onramp/fiatCurrency'
import {
  clearOnrampReturn,
  clearOnrampReturnIntent,
  matchesOnrampReturnIntent,
  readOnrampReturnIntent,
  setOnrampReturn,
  setOnrampReturnIntent,
} from '@/lib/onramp/onrampReturn'
import { useCardDeposit } from '@/lib/privy/hooks/useCardDeposit'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { LoadingSpinner } from '../layout/LoadingSpinner'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'

type CardFundingState =
  | 'idle'
  | 'opening'
  | 'waiting_usdc'
  | 'swapping'
  | 'waiting_funds'
  | 'sufficient'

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
  headerSlot?: React.ReactNode
  onSwitchProvider?: (provider: 'moonpay' | 'coinbase') => void
}

const POLL_INTERVAL_DEFAULT = 4_000
const POLL_MAX_MINUTES_DEFAULT = 30

export function PrivyCardOnramp({
  address,
  selectedChain,
  ethAmount,
  asset = 'ETH',
  country,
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
  headerSlot,
  onSwitchProvider,
}: PrivyCardOnrampProps) {
  const shellWidthClass = fullWidth ? 'w-full' : 'w-full max-w-md mx-auto'
  const shellChrome = (accent: 'blue' | 'red') =>
    embedded
      ? 'w-full text-white'
      : `${shellWidthClass} bg-gradient-to-br from-gray-900 ${
          accent === 'red' ? 'via-red-900/30' : 'via-blue-900/30'
        } to-purple-900/20 backdrop-blur-xl border ${
          accent === 'red' ? 'border-red-500/20' : 'border-white/10'
        } rounded-2xl shadow-2xl text-white overflow-hidden`

  const depositCard = useCardDeposit()
  const { user } = usePrivy()
  const { wallets } = useWallets()

  const isPrivyEmbedded = useMemo(
    () =>
      Boolean(
        address &&
          (wallets?.some(
            (w: any) =>
              w?.walletClientType === 'privy' &&
              w?.address?.toLowerCase() === address.toLowerCase()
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
    () =>
      asset === 'ETH' &&
      canAutoSwapUsdcToEth({ chainId: selectedChain?.id, isPrivyEmbedded }),
    [asset, selectedChain?.id, isPrivyEmbedded]
  )

  const [fundingState, setFundingState] = useState<CardFundingState>('idle')
  const [error, setError] = useState<string | null>(null)
  const [canRetrySwap, setCanRetrySwap] = useState(false)
  const [pollCount, setPollCount] = useState(0)
  const [usdInputString, setUsdInputString] = useState('')
  const [ethPrice, setEthPrice] = useState<number | null>(null)

  const assetSymbol = useMemo(
    () => (asset === 'USDC' ? 'USDC' : selectedChain?.nativeCurrency?.symbol ?? 'ETH'),
    [asset, selectedChain]
  )
  const assetIcon = onrampAssetIcon(asset)

  useEffect(() => {
    if (asset === 'USDC') return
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
  }, [asset])

  const effectiveEthAmount = useMemo(() => {
    if (!allowAmountInput) return ethAmount
    const usd = parseFloat(usdInputString) || 0
    if (usd <= 0) return 0
    if (asset === 'USDC') return usd
    if (!ethPrice || ethPrice <= 0) return 0
    return usd / ethPrice
  }, [allowAmountInput, ethAmount, usdInputString, ethPrice, asset])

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
  const swapIdempotencyRef = useRef<string | null>(null)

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

  const mountedRef = useRef(true)
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      stopPolling()
      swapAbortRef.current?.abort()
    }
  }, [stopPolling])

  const pollFinalBalance = useCallback(
    (delayMs: number) => {
      pollTimeoutRef.current = setTimeout(async () => {
        if (isPollInFlightRef.current) return
        isPollInFlightRef.current = true
        const elapsed = Date.now() - (pollStartRef.current ?? Date.now())
        const maxMs = pollMaxMinutes * 60 * 1000
        setPollCount((c) => c + 1)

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
          setError(
            `Funds haven't arrived after ${pollMaxMinutes} minutes. Check your card receipt email and try again.`
          )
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
    setPollCount(0)
    pollFinalBalance(1_500)
  }, [pollFinalBalance, stopPolling])

  const runUsdcToEthSwap = useCallback(
    async (usdcBalance: number) => {
      const amountToSwap = computeUsdcAmountToSwap({
        usdcBalance,
        baselineUsdc: baselineUsdcRef.current,
        targetUsdc: targetUsdcRef.current || undefined,
      })

      if (!amountToSwap) {
        setError('USDC arrived, but the amount was too small to convert to ETH automatically.')
        setCanRetrySwap(true)
        return
      }

      setFundingState('swapping')
      setError(null)
      clearOnrampReturnIntent()
      setCanRetrySwap(false)

      const accessToken = await getAccessToken()
      if (!accessToken) {
        setError('Your session expired before converting USDC to ETH. Click retry once signed in.')
        setCanRetrySwap(true)
        return
      }

      if (!swapIdempotencyRef.current) {
        swapIdempotencyRef.current =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `card-swap-${address.slice(2, 10)}-${Date.now()}`
      }

      swapAbortRef.current?.abort()
      const controller = new AbortController()
      swapAbortRef.current = controller

      try {
        await executeAutoUsdcToEthSwap({
          address,
          usdcAmount: amountToSwap,
          accessToken,
          idempotencyKey: swapIdempotencyRef.current,
          signal: controller.signal,
        })
        swapIdempotencyRef.current = null
        setFundingState('waiting_funds')
        startFinalBalancePolling()
      } catch (err: any) {
        if (controller.signal.aborted) return
        // Keep the idempotency key so a retry hits the same swap instead of
        // submitting a second conversion of the same USDC.
        setCanRetrySwap(true)
        setError(
          err?.message ||
            'Automatic USDC to ETH conversion failed. Your USDC is safe in your wallet.'
        )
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
        setPollCount((c) => c + 1)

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
          setError(
            `Card funds haven't arrived after ${pollMaxMinutes} minutes. Check your email receipt and try again.`
          )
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
    setFundingState('waiting_usdc')
    stopPolling()
    pollStartRef.current = Date.now()
    setPollCount(0)
    pollUsdcArrivalThenSwap(500)
  }, [
    address,
    context,
    pollUsdcArrivalThenSwap,
    selectedChain,
    shouldAutoSwap,
    stopPolling,
  ])

  const handleRetrySwap = useCallback(async () => {
    setError(null)
    try {
      const currentUsdc = await readArbitrumUsdcBalance(address)
      await runUsdcToEthSwap(currentUsdc)
    } catch (err: any) {
      setCanRetrySwap(true)
      setError(err?.message || 'Could not read your USDC balance. Please try again.')
    }
  }, [address, runUsdcToEthSwap])

  const handleFund = useCallback(async () => {
    if (!address) {
      setError('Wallet address required')
      return
    }
    if (allowAmountInput && (!estimatedUsd || estimatedUsd <= 0)) {
      setError('Enter an amount to continue.')
      return
    }

    setError(null)
    setCanRetrySwap(false)
    setFundingState('opening')

    try {
      if (shouldAutoSwap) {
        try {
          baselineUsdcRef.current = await readArbitrumUsdcBalance(address)
        } catch {
          if (!mountedRef.current) return
          setFundingState('idle')
          setError(
            'Could not read your current USDC balance, so automatic conversion was not started. Your existing USDC was left untouched.'
          )
          return
        }
        if (!mountedRef.current) return
        targetUsdcRef.current = estimatedUsd ?? 0
        swapIdempotencyRef.current = null
      }

      if (onBeforeOpen) {
        await onBeforeOpen()
      }
      if (!mountedRef.current) return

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
      })

      clearOnrampReturn()
      clearOnrampReturnIntent()
      onPurchaseSubmitted?.()

      if (shouldAutoSwap) {
        setFundingState('waiting_usdc')
        stopPolling()
        pollStartRef.current = Date.now()
        setPollCount(0)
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
      if (!mountedRef.current) return
      const message: string = err?.message ?? ''
      const userCancelled = /exit|close|cancel|dismiss|abort/i.test(message)
      clearOnrampReturn()
      clearOnrampReturnIntent()
      setFundingState('idle')
      if (!userCancelled) {
        setError('Could not open card checkout: ' + (message || 'Unknown error'))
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

  const isStripeRegion = isStripeCryptoOnrampRegion(country)

  if (error) {
    return (
      <div className={shellChrome('red')}>
        <div className="flex items-center justify-between p-6 border-b border-red-500/20">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-full bg-red-500/20 flex items-center justify-center">
              <svg
                className="w-6 h-6 text-red-400"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"
                />
              </svg>
            </div>
            <h3 className="text-lg font-semibold text-red-400">Error</h3>
          </div>
          <button
            onClick={() => {
              setError(null)
              setFundingState('idle')
              onExit?.()
            }}
            className="p-2 hover:bg-white/10 rounded-full transition-colors duration-200"
          >
            <XMarkIcon className="h-5 w-5 text-gray-300 hover:text-white" />
          </button>
        </div>
        <div className="p-6 space-y-3">
          <p className="text-gray-300 text-sm text-center">{error}</p>
          {canRetrySwap ? (
            <button
              type="button"
              onClick={handleRetrySwap}
              className="w-full px-4 py-2.5 bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 text-white rounded-lg font-medium transition-all duration-200"
            >
              Retry USDC to ETH Conversion
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setError(null)
                setFundingState('idle')
              }}
              className="w-full px-4 py-2.5 bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 text-white rounded-lg font-medium transition-all duration-200"
            >
              Try Again
            </button>
          )}
          {onSwitchProvider && (
            <button
              type="button"
              onClick={() => {
                setError(null)
                setFundingState('idle')
                onSwitchProvider('moonpay')
              }}
              className="w-full px-4 py-2 text-xs font-medium text-indigo-300 hover:text-indigo-200 underline"
            >
              Try MoonPay instead
            </button>
          )}
        </div>
      </div>
    )
  }

  if (
    fundingState === 'waiting_usdc' ||
    fundingState === 'swapping' ||
    fundingState === 'waiting_funds'
  ) {
    const title =
      fundingState === 'swapping'
        ? 'Converting to ETH'
        : fundingState === 'waiting_usdc'
        ? 'Waiting for Card Deposit'
        : 'Confirming Balance'
    const description =
      fundingState === 'swapping'
        ? 'Your card payment arrived. Automatically converting USDC to ETH on Arbitrum so your transaction can complete…'
        : fundingState === 'waiting_usdc'
        ? 'Waiting for your card deposit to land on Arbitrum. Once it arrives, we will convert it to ETH and continue automatically.'
        : `Waiting for ${assetSymbol} to appear in your wallet. Your transaction will proceed automatically.`

    return (
      <div className={shellChrome('blue')}>
        <div className="flex items-center justify-between p-6 border-b border-white/10">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-r from-blue-500 to-purple-600 flex items-center justify-center">
              <Image src={assetIcon} alt={assetSymbol} width={20} height={20} className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">{title}</h2>
              <p className="text-gray-400 text-xs">
                {shouldAutoSwap ? 'Step 2 of 2 — automatic' : `Waiting for ${assetSymbol}`}
              </p>
            </div>
          </div>
          <button
            onClick={handleExit}
            className="p-2 hover:bg-white/10 rounded-full transition-colors duration-200"
          >
            <XMarkIcon className="h-5 w-5 text-gray-300 hover:text-white" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="bg-blue-500/10 border border-blue-400/30 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <div className="flex-shrink-0 mt-0.5">
                <LoadingSpinner />
              </div>
              <div className="flex-1">
                <p className="text-blue-200 font-semibold text-sm mb-1">{title}</p>
                <p className="text-blue-100/80 text-xs leading-relaxed">{description}</p>
                {fundingState !== 'swapping' && (
                  <p className="text-blue-100/60 text-xs mt-2">
                    Checking balance{pollCount > 0 ? ` (check ${pollCount})` : ''}…
                  </p>
                )}
              </div>
            </div>
          </div>

          {!checkBalanceSufficient && fundingState !== 'swapping' && (
            <button
              type="button"
              onClick={handleExit}
              className="w-full px-4 py-3 bg-white/5 hover:bg-white/10 border border-white/10 text-white rounded-lg font-medium transition-all duration-200 text-sm"
            >
              Done
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div data-testid="card-onramp-content" className={shellChrome('blue')}>
      <div className="flex items-center justify-between p-6 border-b border-white/10">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-full bg-gradient-to-r from-blue-500 to-purple-600 flex items-center justify-center">
            <Image src={assetIcon} alt={assetSymbol} width={20} height={20} className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-white">Add Funds</h2>
          </div>
        </div>
        <button
          onClick={handleExit}
          className="p-2 hover:bg-white/10 rounded-full transition-colors duration-200"
        >
          <XMarkIcon className="h-5 w-5 text-gray-300 hover:text-white" />
        </button>
      </div>

      {headerSlot}

      <div className="p-6 space-y-5">
        {allowAmountInput && (
          <div className="space-y-2">
            <label className="text-gray-300 text-sm font-medium">Amount (USD)</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">$</span>
              <input
                type="number"
                inputMode="decimal"
                min="5"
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
                {assetSymbol}
              </p>
            )}
          </div>
        )}

        <div className="bg-black/20 rounded-lg p-4 border border-white/5 space-y-3">
          {isWaitingForGasEstimate ? (
            <div className="flex items-center justify-center">
              <LoadingSpinner />
              <span className="ml-2 text-gray-400 text-sm">Estimating amount…</span>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <span className="text-gray-400 text-sm">Network:</span>
                <span className="text-white font-medium">{selectedChain?.name || 'Arbitrum'}</span>
              </div>
              {!allowAmountInput && ethAmount > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-gray-400 text-sm">Amount needed:</span>
                  <span className="text-white font-medium">
                    {asset === 'USDC' ? ethAmount.toFixed(2) : ethAmount.toFixed(4)} {assetSymbol}
                  </span>
                </div>
              )}
              {estimatedUsd != null && estimatedUsd > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-gray-400 text-sm">Estimated card total:</span>
                  <span className="text-white font-medium">~${Math.ceil(estimatedUsd)}</span>
                </div>
              )}
            </>
          )}
        </div>

        <div className="bg-emerald-500/10 border border-emerald-400/30 rounded-lg p-4">
          <div className="flex items-start gap-3">
            <div className="flex-shrink-0 w-6 h-6 bg-emerald-500/20 rounded-full flex items-center justify-center mt-0.5">
              <svg
                className="w-3.5 h-3.5 text-emerald-300"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2.5}
                  d="M5 13l4 4L19 7"
                />
              </svg>
            </div>
            <div className="flex-1">
              <p className="text-emerald-200 font-semibold text-sm mb-1">
                Credit card, debit card, Apple Pay &amp; Google Pay
              </p>
              <p className="text-emerald-100/80 text-xs leading-relaxed">
                {shouldAutoSwap
                  ? 'Pay directly with your card in one flow — no exchange account needed. Your deposit is automatically converted to ETH on Arbitrum.'
                  : 'Pay directly with your credit or debit card, Apple Pay, or Google Pay — no exchange account needed.'}
              </p>
            </div>
          </div>
        </div>

        <PrivyWeb3Button
          dataTestId="card-onramp-submit-button"
          label={
            fundingState === 'opening'
              ? 'Opening checkout…'
              : estimatedUsd && estimatedUsd > 0
              ? `Pay ~$${Math.ceil(estimatedUsd)} with Card`
              : `Buy ${assetSymbol} with Card`
          }
          showSignInLabel={false}
          action={handleFund}
          className="w-full bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 text-white py-4 px-6 rounded-lg font-semibold transition-all duration-200 transform hover:scale-105 shadow-lg disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
          skipNetworkCheck={true}
          isDisabled={
            fundingState === 'opening' ||
            isWaitingForGasEstimate ||
            (allowAmountInput && (!estimatedUsd || estimatedUsd <= 0))
          }
        />

        {fundingState === 'opening' && (
          <div className="flex items-center justify-center space-x-2 text-gray-400">
            <LoadingSpinner />
            <span className="text-sm">Opening secure card checkout…</span>
          </div>
        )}

        <div className="bg-black/10 rounded-lg p-4 border border-white/5">
          <div className="flex items-center justify-center space-x-2 text-gray-400 mb-1">
            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
              <path
                fillRule="evenodd"
                d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z"
                clipRule="evenodd"
              />
            </svg>
            <span className="text-xs font-medium uppercase tracking-wide">
              {isStripeRegion ? 'Secured by Stripe & Privy' : 'Secured by Privy'}
            </span>
          </div>
          <p className="text-gray-300 text-xs text-center leading-relaxed">
            Funds go straight into your wallet. MoonDAO never sees your card details.
          </p>
        </div>
      </div>
    </div>
  )
}
