import { generateOnRampURL } from '@coinbase/cbpay-js'
import { DEPLOYED_ORIGIN } from 'const/config'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { estimateOnrampFiatUsd, OnrampAsset } from '@/lib/onramp/assets'
import { formatUsd } from '@/lib/onramp/formatFiat'
import { mergeOnrampReloadUrl } from '@/lib/onramp/onrampReturn'
import { arbitrum } from '@/lib/rpc/chains'
import {
  inputClass,
  OnrampAlert,
  OnrampBody,
  type OnrampPhase,
  OnrampShell,
  OnrampSkeleton,
  OnrampStatus,
  PayAmount,
  PayFinePrint,
  PendingLabel,
  primaryButtonClass,
  PurchaseDetails,
  secondaryButtonClass,
  textButtonClass,
} from '../onramp/OnrampLayout'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import { CBHeadlessOnramp } from './CBHeadlessOnramp'
import { CoinbaseQuoteUnavailableGuide } from './CoinbaseQuoteUnavailableGuide'
import {
  LARGE_ONRAMP_FIAT_THRESHOLD_USD,
  LargeAmountExchangeOnrampNotice,
} from './LargeAmountExchangeOnrampNotice'

interface CBOnrampProps {
  address: string
  selectedChain: any
  /**
   * Crypto amount to purchase. Interpreted as the selected `asset` (ETH by
   * default, or USDC when `asset="USDC"`).
   */
  ethAmount: number
  /** Crypto to purchase. Defaults to ETH. */
  asset?: OnrampAsset
  redirectUrl?: string
  onExit?: () => void
  onBeforeNavigate?: () => Promise<void>
  isWaitingForGasEstimate?: boolean
  allowAmountInput?: boolean
  onQuoteCalculated?: (
    ethAmount: number,
    paymentSubtotal: number,
    paymentTotal: number,
    totalFees: number
  ) => void
  /** When true, stretches to parent width (e.g. embedded in contribute modal). */
  fullWidth?: boolean
  /** When true, drops the outer card chrome so it can be nested inside another card */
  embedded?: boolean
  /** Called when the device doesn't support Apple/Google Pay, or the user
   *  manually says they don't have it set up, so the parent can fall back to
   *  MoonPay (Coinbase's guest/debit-card checkout was deprecated, leaving
   *  MoonPay as the only no-account card option). */
  onUnsupported?: (reason?: 'unavailable') => void
  /** Region already resolved by a parent (e.g. FundOnramp). When provided,
   *  skips the duplicate /api/coinbase/region request. */
  initialIsUS?: boolean | null
  /** In-app (headless / Apple Pay) success handler. When provided, a successful
   *  purchase calls this instead of reloading the page — keeping the flow on a
   *  single screen. The parent is expected to poll for the funds and reveal its
   *  own action (e.g. a Contribute button) once they arrive. */
  onHeadlessSuccessInApp?: () => void
  /** Skip Apple Pay and go straight to signing in to a Coinbase account. */
  accountOnly?: boolean
  country?: string | null
  /** ETH price for the displayed estimate. Undefined while loading, null if unavailable. */
  ethPriceUsd?: number | null
  onPhaseChange?: (phase: OnrampPhase) => void
}

const MOCK_ONRAMP = process.env.NEXT_PUBLIC_MOCK_ONRAMP === 'true'

/** Coinbase session tokens work once and expire after five minutes. */
const SESSION_TOKEN_MAX_AGE_MS = 4 * 60 * 1000

/**
 * - `quote`: there is no price yet, so there is nothing to pay.
 * - `open`: Coinbase didn't open, so the buyer can press the button again.
 */
interface CoinbaseError {
  kind: 'quote' | 'open'
  message: string
}

const QUOTE_FAILED = 'Coinbase didn’t respond with a price. You haven’t been charged.'
const OPEN_FAILED = 'We couldn’t open Coinbase. You haven’t been charged. Try again.'

export const CBOnramp: React.FC<CBOnrampProps> = ({
  address,
  selectedChain,
  ethAmount,
  asset = 'ETH',
  redirectUrl,
  onExit,
  onBeforeNavigate,
  isWaitingForGasEstimate = false,
  allowAmountInput = false,
  onQuoteCalculated,
  fullWidth = false,
  embedded = false,
  onUnsupported,
  initialIsUS,
  onHeadlessSuccessInApp,
  accountOnly = false,
  country,
  ethPriceUsd,
  onPhaseChange,
}) => {
  // US users get the Headless (Apple Pay) onramp; everyone else keeps the
  // hosted Coinbase redirect. `null` = still detecting region. When a parent
  // already resolved the region, use it and skip the duplicate request.
  const [isUS, setIsUS] = useState<boolean | null>(initialIsUS ?? null)
  useEffect(() => {
    if (initialIsUS !== undefined && initialIsUS !== null) {
      setIsUS(initialIsUS)
      return
    }
    let cancelled = false
    fetch('/api/coinbase/region')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled) setIsUS(data ? !!data.isUS : false)
      })
      .catch(() => {
        if (!cancelled) setIsUS(false)
      })
    return () => {
      cancelled = true
    }
  }, [initialIsUS])

  // Bridge a successful Headless purchase into the existing post-onramp flow
  // (cache state via onBeforeNavigate, then reload with the onrampSuccess flag
  // that callers already handle on return).
  const handleHeadlessSuccess = useCallback(async () => {
    // In-app mode: hand off to the parent (which polls for the funds and shows
    // its own action) instead of reloading. Keeps the whole flow on one screen.
    if (onHeadlessSuccessInApp) {
      onHeadlessSuccessInApp()
      return
    }
    try {
      await onBeforeNavigate?.()
    } catch (error) {
      console.error('[CBOnramp] onBeforeNavigate (headless) failed:', error)
    }
    const url = mergeOnrampReloadUrl(window.location.href, redirectUrl)
    window.history.replaceState({}, '', url)
    window.location.reload()
  }, [onBeforeNavigate, onHeadlessSuccessInApp, redirectUrl])

  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingQuote, setIsLoadingQuote] = useState(!allowAmountInput)
  const [quoteAttempt, setQuoteAttempt] = useState(0)
  const [error, setError] = useState<CoinbaseError | null>(null)
  const [showExchangeFundingGuide, setShowExchangeFundingGuide] = useState(false)
  const [quoteData, setQuoteData] = useState<{
    ethAmount: number
    purchaseAmount: number
    totalAmount: number
    fees: number
    onrampUrl?: string
    quoteId?: string | null
  } | null>(null)
  const [inputAmount, setInputAmount] = useState(ethAmount)
  const [inputAmountString, setInputAmountString] = useState(
    ethAmount > 0 ? ethAmount.toString() : ''
  )
  const [debouncedEthAmount, setDebouncedEthAmount] = useState(ethAmount)

  // Update inputAmount when ethAmount prop changes (for predetermined flows)
  useEffect(() => {
    if (!allowAmountInput) {
      setInputAmount(ethAmount)
      setInputAmountString(ethAmount > 0 ? ethAmount.toString() : '')
    }
  }, [ethAmount, allowAmountInput])

  // Check if current chain is Arbitrum
  const isArbitrum = useMemo(
    () => selectedChain === arbitrum || selectedChain?.id === 42161 || selectedChain?.id === 421614,
    [selectedChain]
  )

  // Use inputAmount when allowAmountInput is true, otherwise use ethAmount prop
  const effectiveAmount = allowAmountInput ? inputAmount : ethAmount

  // Debounce effective amount
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setDebouncedEthAmount(effectiveAmount)
    }, 800) // Wait 800ms after user stops typing

    return () => clearTimeout(timeoutId)
  }, [effectiveAmount])

  // Fetch quote on component load and calculate fees
  useEffect(() => {
    const fetchQuote = async () => {
      // Skip while detecting region or when US (Headless handles its own quote).
      if (isUS !== false) {
        return
      }
      if (!address || !debouncedEthAmount || debouncedEthAmount <= 0) {
        setIsLoadingQuote(false)
        return
      }

      // Wait for gas estimation to complete before fetching quote
      if (isWaitingForGasEstimate) {
        setIsLoadingQuote(true) // Keep showing loading state while waiting
        return
      }

      setError(null)
      setShowExchangeFundingGuide(false)
      setIsLoadingQuote(true)

      try {
        // USDC ≈ $1 — skip the ETH spot-price / iterative quote loop. The
        // Coinbase quote API also has limited network coverage (no Arbitrum),
        // so a fiat estimate is more reliable for marketplace USDC purchases.
        if (asset === 'USDC') {
          const estimateUSD = Math.max(2, debouncedEthAmount * 1.05)
          setQuoteData({
            ethAmount: debouncedEthAmount,
            purchaseAmount: estimateUSD,
            totalAmount: estimateUSD,
            fees: estimateUSD - debouncedEthAmount,
            quoteId: null,
          })
          onQuoteCalculated?.(
            debouncedEthAmount,
            debouncedEthAmount,
            estimateUSD,
            estimateUSD - debouncedEthAmount
          )
          setIsLoadingQuote(false)
          return
        }

        // For Arbitrum, use Ethereum quotes to estimate fees
        const quoteNetwork = isArbitrum ? 'ethereum' : getQuoteNetworkName(selectedChain)

        // Step 1: Get spot price as initial estimate
        const priceResponse = await fetch('/api/coinbase/eth-price')
        if (!priceResponse.ok) {
          throw new Error('Failed to fetch ETH price from Coinbase')
        }
        const priceData = await priceResponse.json()
        const spotPrice = priceData.price

        // Step 2: Request initial quote with FULL amount + buffer
        // Coinbase's actual rate includes spread (~3-5% above spot)
        // Add 4% buffer to account for spread and get closer on first attempt
        const session = await generateSessionToken()
        const { channelId } = session
        spareSessionRef.current = { token: session.token, at: Date.now() }
        const initialEstimateUSD = debouncedEthAmount * spotPrice * 1.05

        let currentResponse = await fetch('/api/coinbase/buy-quote', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            paymentAmount: initialEstimateUSD,
            destinationAddress: address,
            purchaseNetwork: quoteNetwork,
            purchaseCurrency: 'ETH',
            channelId,
          }),
        })

        if (!currentResponse.ok) {
          const errorData = await currentResponse.json().catch(() => ({}))
          console.error('Coinbase quote error:', {
            status: currentResponse.status,
            statusText: currentResponse.statusText,
            error: errorData,
          })

          if (currentResponse.status === 400) {
            setShowExchangeFundingGuide(true)
          } else {
            setError({ kind: 'quote', message: QUOTE_FAILED })
          }
          setIsLoadingQuote(false)
          onQuoteCalculated?.(0, 0, 0, 0)
          return
        }

        let currentData = await currentResponse.json()
        let currentQuote = currentData.quote

        if (!currentQuote || typeof currentQuote !== 'object') {
          setError({ kind: 'quote', message: QUOTE_FAILED })
          setIsLoadingQuote(false)
          return
        }

        // Step 3: Check if we got enough ETH, if not adjust iteratively (max 3 attempts)
        let receivedEthAmount = parseFloat(currentQuote?.purchase_amount?.value || '0')
        let paymentSubtotal = parseFloat(currentQuote?.payment_subtotal?.value || '0')
        let paymentTotal = parseFloat(currentQuote?.payment_total?.value || '0')
        let quoteId = currentQuote?.quote_id || null

        let attempts = 0
        const maxAttempts = 3

        while (receivedEthAmount < debouncedEthAmount && attempts < maxAttempts) {
          attempts++

          const ethShortfall = debouncedEthAmount - receivedEthAmount
          const effectiveRateTotal = paymentTotal / receivedEthAmount // USD (total) per ETH
          const additionalUsdTotal = ethShortfall * effectiveRateTotal

          // Add 1% buffer for non-linear spread scaling
          let adjustedUsd = paymentTotal + additionalUsdTotal * 1.02

          if (adjustedUsd <= paymentTotal) {
            adjustedUsd = paymentTotal + Math.max(1, paymentTotal * 0.005) // +0.5%
          }

          const adjustedResponse = await fetch('/api/coinbase/buy-quote', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              paymentAmount: adjustedUsd,
              destinationAddress: address,
              purchaseNetwork: quoteNetwork,
              purchaseCurrency: 'ETH',
            }),
          })

          if (!adjustedResponse.ok) {
            console.warn('Adjusted quote failed, using previous quote')
            break
          }

          const adjustedData = await adjustedResponse.json()
          const adjustedQuote = adjustedData.quote

          if (!adjustedQuote) {
            console.warn('Invalid adjusted quote, using previous quote')
            break
          }

          // Update with new quote values
          receivedEthAmount = parseFloat(adjustedQuote?.purchase_amount?.value || receivedEthAmount)
          const newPaymentSubtotal = parseFloat(
            adjustedQuote?.payment_subtotal?.value || paymentSubtotal
          )
          const newPaymentTotal = parseFloat(adjustedQuote?.payment_total?.value || paymentTotal)
          // Only move forward if totals increased
          if (
            newPaymentTotal <= paymentTotal &&
            receivedEthAmount <= parseFloat((paymentTotal / effectiveRateTotal).toFixed(8))
          ) {
            console.warn('No improvement from adjusted quote, stopping iterations')
            break
          }
          paymentSubtotal = newPaymentSubtotal
          paymentTotal = newPaymentTotal
          quoteId = adjustedQuote?.quote_id || quoteId
        }

        const totalFees = paymentTotal - paymentSubtotal

        if (receivedEthAmount > 0 && paymentTotal > 0) {
          setQuoteData({
            ethAmount: receivedEthAmount,
            purchaseAmount: paymentTotal,
            totalAmount: paymentTotal,
            fees: totalFees,
            quoteId,
          })
          onQuoteCalculated?.(receivedEthAmount, paymentSubtotal, paymentTotal, totalFees)
          setIsLoadingQuote(false)
        } else {
          onQuoteCalculated?.(0, 0, 0, 0)
          setError({ kind: 'quote', message: QUOTE_FAILED })
          setIsLoadingQuote(false)
        }
      } catch (error) {
        console.error('Error fetching quote:', error)
        onQuoteCalculated?.(0, 0, 0, 0)
        setError({ kind: 'quote', message: QUOTE_FAILED })
        setIsLoadingQuote(false)
      }
    }

    fetchQuote()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    address,
    asset,
    debouncedEthAmount,
    selectedChain,
    isArbitrum,
    isWaitingForGasEstimate,
    onQuoteCalculated,
    isUS,
    quoteAttempt,
  ])

  // Map chain to network name for Coinbase QUOTE API
  // Quote API only supports: ethereum, base, polygon
  const getQuoteNetworkName = (chain: any) => {
    const chainName = chain?.name?.toLowerCase() || 'ethereum'
    const chainId = chain?.id

    // Map to Coinbase supported networks for quotes
    switch (chainName) {
      case 'base':
      case 'base sepolia':
      case 'base sepolia testnet':
        return 'base'
      case 'polygon':
        return 'polygon'
      default:
        // Handle by chain ID
        switch (chainId) {
          case 8453: // Base mainnet
          case 84532: // Base Sepolia
            return 'base'
          case 137: // Polygon mainnet
            return 'polygon'
          // All others default to ethereum for quotes
          default:
            return 'ethereum'
        }
    }
  }

  // Map chain to network name for Coinbase ONRAMP widget
  // Onramp supports more networks including arbitrum
  const getOnrampNetworkName = (chain: any) => {
    const chainName = chain?.name?.toLowerCase() || 'ethereum'
    const chainId = chain?.id

    switch (chainName) {
      case 'arbitrum':
      case 'arbitrum one':
        return 'arbitrum'
      case 'arbitrum sepolia':
        return 'arbitrum'
      case 'base':
      case 'base sepolia':
      case 'base sepolia testnet':
        return 'base'
      case 'polygon':
        return 'polygon'
      case 'optimism':
        return 'optimism'
      case 'ethereum':
      case 'mainnet':
      case 'sepolia':
        return 'arbitrum'
      default:
        // Handle by chain ID
        switch (chainId) {
          case 42161: // Arbitrum mainnet
          case 421614: // Arbitrum Sepolia
            return 'arbitrum'
          case 8453: // Base mainnet
          case 84532: // Base Sepolia
            return 'base'
          case 137: // Polygon mainnet
            return 'polygon'
          case 10: // Optimism mainnet
          case 11155420: // Optimism Sepolia
            return 'optimism'
          case 1: // Ethereum mainnet
          case 11155111: // Sepolia
          default:
            return 'ethereum'
        }
    }
  }

  // The token made for the quote is never opened, so the click can use it
  // instead of waiting for another one.
  const spareSessionRef = useRef<{ token: string; at: number } | null>(null)
  useEffect(() => {
    spareSessionRef.current = null
  }, [address, selectedChain?.id, asset])

  const takeSessionToken = async (): Promise<string> => {
    const spare = spareSessionRef.current
    spareSessionRef.current = null
    if (spare && Date.now() - spare.at < SESSION_TOKEN_MAX_AGE_MS) return spare.token
    return (await generateSessionToken()).token
  }

  // Generate session token for secure init mode
  const generateSessionToken = useCallback(async () => {
    try {
      const networkName = getOnrampNetworkName(selectedChain)

      const response = await fetch('/api/coinbase/session-token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          address,
          blockchains: [networkName],
          assets: asset === 'USDC' ? ['USDC'] : ['ETH', 'USDC'],
        }),
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }))
        throw new Error(
          errorData.error || `HTTP ${response.status}: Failed to generate session token`
        )
      }

      const data = await response.json()
      if (!data.sessionToken) {
        throw new Error('No session token received from API')
      }
      return { token: data.sessionToken, channelId: data.channelId }
    } catch (error: any) {
      throw error
    }
  }, [address, selectedChain, asset])

  // Hosted Coinbase flow for US users who can't use Apple/Google Pay (e.g.
  // desktop, no iPhone to scan the QR). Coinbase's guest/debit-card checkout
  // was deprecated, so this now requires signing into an existing Coinbase
  // account. Presets the crypto amount so we don't depend on the headless
  // quote (which isn't fetched for US users).
  const handleHostedFallback = useCallback(async () => {
    if (!address) return

    const projectId = process.env.NEXT_PUBLIC_CB_PROJECT_ID
    if (!projectId) throw new Error('Missing Coinbase project ID')

    // Mock mode: simulate onramp return instead of redirecting.
    if (MOCK_ONRAMP) {
      await onBeforeNavigate?.()
      const nextUrl = mergeOnrampReloadUrl(window.location.href, redirectUrl)
      window.history.replaceState({}, '', nextUrl)
      window.location.reload()
      return
    }

    const { token } = await generateSessionToken()
    const network = getOnrampNetworkName(selectedChain)
    const widgetParams: any = {
      appId: projectId,
      sessionToken: token,
      addresses: { [address]: [network] },
      defaultNetwork: network,
      defaultAsset: asset,
      redirectUrl: redirectUrl || `${DEPLOYED_ORIGIN}/`,
    }
    if (ethAmount > 0) widgetParams.presetCryptoAmount = ethAmount

    const url = generateOnRampURL(widgetParams)
    if (onBeforeNavigate) {
      await onBeforeNavigate()
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    window.location.href = url
  }, [
    address,
    asset,
    ethAmount,
    redirectUrl,
    onBeforeNavigate,
    generateSessionToken,
    selectedChain,
  ])

  const handleOpenOnramp = async () => {
    if (!address) {
      setError({ kind: 'open', message: 'Sign in again, then try again.' })
      return
    }

    const projectId = process.env.NEXT_PUBLIC_CB_PROJECT_ID
    if (!projectId) {
      console.error('[CBOnramp] Missing Coinbase project ID')
      setError({ kind: 'open', message: OPEN_FAILED })
      return
    }

    if (!quoteData?.purchaseAmount) return

    try {
      setIsLoading(true)
      setError(null)
      setShowExchangeFundingGuide(false)

      // Mock mode: simulate onramp return instead of redirecting
      if (MOCK_ONRAMP) {
        await onBeforeNavigate?.()

        const nextUrl = mergeOnrampReloadUrl(window.location.href, redirectUrl)
        window.history.replaceState({}, '', nextUrl)

        window.location.reload()
        return
      }

      // Production mode: actual Coinbase redirect
      const token = await takeSessionToken()

      const widgetParams: any = {
        appId: projectId,
        sessionToken: token,
        addresses: {
          [address]: [getOnrampNetworkName(selectedChain)],
        },
        defaultNetwork: getOnrampNetworkName(selectedChain),
        defaultAsset: asset,
        redirectUrl: redirectUrl || `${DEPLOYED_ORIGIN}/`,
      }

      const paymentTotal = quoteData.purchaseAmount || 0
      if (paymentTotal > 0) {
        widgetParams.presetFiatAmount = quoteData.purchaseAmount
        widgetParams.fiatCurrency = 'USD'
      } else {
        widgetParams.presetFiatAmount = 20
        widgetParams.fiatCurrency = 'USD'
      }

      const url = generateOnRampURL(widgetParams)

      if (onBeforeNavigate) {
        await onBeforeNavigate()
        // Add small delay to ensure localStorage write completes
        await new Promise((resolve) => setTimeout(resolve, 100))
      }
      window.location.href = url
    } catch (error: any) {
      console.error('[CBOnramp] Failed to open onramp:', error)
      setError({ kind: 'open', message: OPEN_FAILED })
      setIsLoading(false)
    }
  }

  const handleOpenAccount = async () => {
    setIsLoading(true)
    setError(null)
    try {
      await handleHostedFallback()
    } catch (err) {
      console.error('[CBOnramp] Failed to open the Coinbase account flow:', err)
      setError({ kind: 'open', message: OPEN_FAILED })
      setIsLoading(false)
    }
  }

  // Coming back with the browser's Back button restores this page as it was
  // left, with the button still pending.
  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setIsLoading(false)
    }
    window.addEventListener('pageshow', handlePageShow)
    return () => window.removeEventListener('pageshow', handlePageShow)
  }, [])

  const shell = { embedded, fullWidth, testId: 'cbonramp-modal-content' }

  if (isUS === null) {
    return (
      <OnrampShell
        {...shell}
        onClose={onExit && (() => onExit())}
        closeTestId="cbonramp-close-button"
      >
        <OnrampSkeleton />
      </OnrampShell>
    )
  }

  if (isUS && !accountOnly) {
    return (
      <CBHeadlessOnramp
        embedded={embedded}
        fullWidth={fullWidth}
        address={address}
        selectedChain={selectedChain}
        ethAmount={ethAmount}
        asset={asset}
        ethPriceUsd={ethPriceUsd}
        allowAmountInput={allowAmountInput}
        onExit={onExit}
        isWaitingForGasEstimate={isWaitingForGasEstimate}
        onQuoteCalculated={onQuoteCalculated}
        onSuccess={handleHeadlessSuccess}
        onUnsupported={onUnsupported}
        onUseAccountFlow={handleHostedFallback}
        waitForFundsInApp={!!onHeadlessSuccessInApp}
        onPhaseChange={onPhaseChange}
      />
    )
  }

  if (showExchangeFundingGuide || error?.kind === 'quote') {
    const dismiss = () => {
      setError(null)
      setShowExchangeFundingGuide(false)
    }
    return (
      <OnrampShell
        {...shell}
        onClose={
          onExit &&
          (() => {
            dismiss()
            onExit()
          })
        }
        closeTestId="cbonramp-error-close-button"
      >
        <OnrampStatus
          key={showExchangeFundingGuide ? 'guide' : 'quote'}
          tone="problem"
          title={
            showExchangeFundingGuide
              ? 'Coinbase can’t take this amount'
              : 'We couldn’t get a price from Coinbase'
          }
          actions={
            <>
              {showExchangeFundingGuide && onUnsupported && (
                <button
                  type="button"
                  onClick={() => onUnsupported()}
                  className={primaryButtonClass}
                >
                  Pay with a card
                </button>
              )}
              {(!showExchangeFundingGuide || allowAmountInput) && (
                <button
                  type="button"
                  data-testid="cbonramp-error-try-again-button"
                  onClick={() => {
                    dismiss()
                    if (!showExchangeFundingGuide) setQuoteAttempt((attempt) => attempt + 1)
                  }}
                  className={
                    showExchangeFundingGuide && onUnsupported
                      ? secondaryButtonClass
                      : primaryButtonClass
                  }
                >
                  {showExchangeFundingGuide ? 'Change the amount' : 'Try again'}
                </button>
              )}
              {!showExchangeFundingGuide && onUnsupported && (
                <button
                  type="button"
                  onClick={() => onUnsupported()}
                  className={secondaryButtonClass}
                >
                  Pay with a card
                </button>
              )}
            </>
          }
        >
          <p>
            {showExchangeFundingGuide
              ? 'You haven’t been charged. Pay another way to finish now.'
              : error?.message}
          </p>
        </OnrampStatus>
        {showExchangeFundingGuide && (
          <div className="px-5 pb-5">
            <CoinbaseQuoteUnavailableGuide
              walletAddress={address}
              networkName={selectedChain?.name}
            />
          </div>
        )}
      </OnrampShell>
    )
  }

  // US buyers get the account screen without a quote, so estimate from the spot price.
  const accountUsd =
    ethAmount > 0 && (asset === 'USDC' || ethPriceUsd)
      ? estimateOnrampFiatUsd(ethAmount, asset, ethPriceUsd ?? undefined)
      : undefined
  const amount = isUS
    ? accountUsd && formatUsd(Math.ceil(accountUsd), { country: 'US' })
    : quoteData?.purchaseAmount && formatUsd(quoteData.purchaseAmount, { country, cents: true })
  const amountLoading = isUS
    ? isWaitingForGasEstimate || (ethAmount > 0 && asset !== 'USDC' && ethPriceUsd === undefined)
    : isLoadingQuote
  const showCryptoInput = allowAmountInput && !isUS
  const canOpen = isUS || (!isLoadingQuote && Boolean(quoteData?.purchaseAmount))

  return (
    <OnrampShell
      {...shell}
      onClose={onExit && (() => onExit())}
      closeTestId="cbonramp-close-button"
    >
      <OnrampBody>
        {showCryptoInput && (
          <div>
            <label
              htmlFor="cbonramp-amount-input"
              className="mb-2 block text-sm font-medium text-neutral-300"
            >
              Amount in {asset}
            </label>
            <input
              id="cbonramp-amount-input"
              data-testid="cbonramp-amount-input"
              type="text"
              inputMode="decimal"
              value={inputAmountString}
              onChange={(e) => {
                const value = e.target.value
                // Allow empty string, numbers, and decimal point
                if (value === '' || value === '.') {
                  setInputAmountString(value)
                  setInputAmount(0)
                  return
                }
                // Check if it's a valid number format (allows leading zeros and decimals)
                if (/^\d*\.?\d*$/.test(value)) {
                  setInputAmountString(value)
                  const numValue = parseFloat(value)
                  setInputAmount(isNaN(numValue) ? 0 : numValue)
                }
              }}
              onBlur={(e) => {
                // On blur, ensure we have a valid number
                const value = parseFloat(e.target.value)
                if (isNaN(value) || value < 0) {
                  setInputAmountString('')
                  setInputAmount(0)
                } else {
                  setInputAmountString(value.toString())
                  setInputAmount(value)
                }
              }}
              placeholder="0.0"
              className={inputClass}
            />
          </div>
        )}

        {(!showCryptoInput || amount || amountLoading) && (
          <PayAmount
            amount={amount || null}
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
          dataTestId="cbonramp-submit-button"
          label={
            isLoading ? (
              <PendingLabel>Opening Coinbase…</PendingLabel>
            ) : error ? (
              'Try again'
            ) : (
              'Continue to Coinbase'
            )
          }
          loadingLabel="Opening Coinbase…"
          showSignInLabel={false}
          action={isUS ? handleOpenAccount : handleOpenOnramp}
          className={primaryButtonClass}
          skipNetworkCheck={true}
          isDisabled={isLoading || isWaitingForGasEstimate || !canOpen}
        />

        <PayFinePrint>
          <p>
            Payment is handled by Coinbase. You’ll sign in to your Coinbase account.{' '}
            <span data-testid="cbonramp-debit-card-tip">
              Debit cards work best. Credit and prepaid cards aren’t accepted.
            </span>
          </p>
          {onUnsupported && (
            <p>
              No Coinbase account?{' '}
              <button type="button" onClick={() => onUnsupported()} className={textButtonClass}>
                Pay with a card
              </button>
            </p>
          )}
        </PayFinePrint>

        {!isUS &&
          quoteData?.purchaseAmount &&
          quoteData.purchaseAmount > LARGE_ONRAMP_FIAT_THRESHOLD_USD && (
            <LargeAmountExchangeOnrampNotice
              walletAddress={address}
              networkName={selectedChain?.name}
            />
          )}

        <PurchaseDetails
          cryptoAmount={allowAmountInput ? 0 : ethAmount}
          asset={asset}
          chainName={selectedChain?.name}
        />
      </OnrampBody>
    </OnrampShell>
  )
}
