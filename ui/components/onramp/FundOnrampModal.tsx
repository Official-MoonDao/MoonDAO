import { DEPLOYED_ORIGIN } from 'const/config'
import { useRouter } from 'next/router'
import React, { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Toaster } from 'react-hot-toast'
import useOnrampJWT from '@/lib/coinbase/useOnrampJWT'
import { OnrampAsset } from '@/lib/onramp/assets'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { FundOnramp, type FundOnrampHandle, type OnrampProvider } from './FundOnramp'
import { OnrampDialog, useLastUsedControl } from './OnrampDialog'

interface FundOnrampModalProps {
  enabled: boolean
  setEnabled: (enabled: boolean) => void
  address: string
  selectedChain: any
  ethAmount: number
  /** Crypto to purchase. Defaults to ETH (native). */
  asset?: OnrampAsset
  onExit?: () => void
  isWaitingForGasEstimate?: boolean
  defaultProvider?: OnrampProvider

  // Coinbase (redirect flow + JWT for post-redirect auto-transaction)
  context: string
  agreed?: boolean
  selectedWallet?: number
  redirectUrl?: string
  onBeforeNavigate?: () => Promise<void>
  allowAmountInput?: boolean
  onQuoteCalculated?: (
    ethAmount: number,
    paymentSubtotal: number,
    paymentTotal: number,
    totalFees: number
  ) => void

  // MoonPay (on-page balance polling)
  onMoonPayBeforeOpen?: () => Promise<void>
  onMoonPayPurchaseSubmitted?: () => void
  checkBalanceSufficient?: () => Promise<boolean>
  onBalanceSufficient?: () => void
  refetchBalance?: () => Promise<void>
  pollIntervalMs?: number
  pollMaxMinutes?: number
  onProviderChange?: (provider: OnrampProvider) => void
  /** Heading. Defaults to "Complete your payment", or "Add funds" for top-ups. */
  title?: string
  /** What the buyer is paying for, for example "Citizenship, 1 year". */
  summary?: ReactNode
}

export const FundOnrampModal: React.FC<FundOnrampModalProps> = ({
  enabled,
  setEnabled,
  address,
  selectedChain,
  ethAmount,
  asset = 'ETH',
  onExit,
  isWaitingForGasEstimate = false,
  defaultProvider,
  context,
  agreed,
  selectedWallet,
  redirectUrl,
  onBeforeNavigate,
  allowAmountInput = false,
  onQuoteCalculated,
  onMoonPayBeforeOpen,
  onMoonPayPurchaseSubmitted,
  checkBalanceSufficient,
  onBalanceSufficient,
  refetchBalance,
  pollIntervalMs,
  pollMaxMinutes,
  onProviderChange,
  title,
  summary,
}) => {
  const router = useRouter()
  const { generateJWT } = useOnrampJWT()
  const chainSlug = getChainSlug(selectedChain)

  const generateRedirectUrl = useCallback(() => {
    if (redirectUrl) {
      return redirectUrl
    }

    const currentPath = router.asPath ? router.asPath.split('?')[0] : '/'
    const currentQuery = { ...router.query }
    currentQuery.onrampSuccess = 'true'

    const queryString = new URLSearchParams(
      Object.entries(currentQuery).reduce((acc, [key, value]) => {
        if (key.startsWith('privy_')) {
          return acc
        }
        if (value !== undefined && value !== null) {
          acc[key] = String(value)
        }
        return acc
      }, {} as Record<string, string>)
    ).toString()

    return `${DEPLOYED_ORIGIN}${currentPath}${queryString ? `?${queryString}` : ''}`
  }, [router, redirectUrl])

  const finalRedirectUrl = useMemo(() => generateRedirectUrl(), [generateRedirectUrl])

  const fundOnrampRef = useRef<FundOnrampHandle>(null)
  const returnFocusRef = useLastUsedControl(!enabled)
  // Outlives `enabled` so the dialog can animate out.
  const [present, setPresent] = useState(enabled)
  // Each opening starts afresh, even one that interrupts the closing animation.
  const [opening, setOpening] = useState(0)
  const closedRef = useRef(false)
  useEffect(() => {
    if (!enabled) {
      closedRef.current = true
      return
    }
    setPresent(true)
    if (!closedRef.current) return
    closedRef.current = false
    setOpening((count) => count + 1)
  }, [enabled])

  const handleExit = useCallback(() => {
    onExit?.()
    setEnabled(false)
  }, [onExit, setEnabled])

  const enabledRef = useRef(enabled)
  enabledRef.current = enabled
  const handleBalanceSufficient = useCallback(() => {
    // A balance check already under way can finish while the dialog animates out.
    if (enabledRef.current) onBalanceSufficient?.()
  }, [onBalanceSufficient])

  // Generate JWT before navigating to the Coinbase onramp so the
  // post-redirect auto-transaction flow can resume on return.
  const handleCoinbaseBeforeNavigate = useCallback(async () => {
    await generateJWT({
      address,
      chainSlug,
      agreed,
      context,
      selectedWallet,
    })

    try {
      await onBeforeNavigate?.()
    } catch (error) {
      console.error('[FundOnrampModal] onBeforeNavigate failed:', error)
      throw error
    }
  }, [address, chainSlug, agreed, context, selectedWallet, generateJWT, onBeforeNavigate])

  if (!present) {
    return null
  }

  return (
    <OnrampDialog
      id="fund-onramp-modal"
      open={enabled}
      label={title ?? (allowAmountInput ? 'Add funds' : 'Complete your payment')}
      onRequestClose={() => fundOnrampRef.current?.requestClose()}
      onExited={() => setPresent(false)}
      returnFocusRef={returnFocusRef}
    >
      <Toaster />
      <FundOnramp
        key={opening}
        ref={fundOnrampRef}
        framed={false}
        title={title}
        summary={summary}
        address={address}
        selectedChain={selectedChain}
        ethAmount={ethAmount}
        asset={asset}
        context={context}
        isWaitingForGasEstimate={isWaitingForGasEstimate}
        onExit={handleExit}
        defaultProvider={defaultProvider}
        allowAmountInput={allowAmountInput}
        coinbaseRedirectUrl={finalRedirectUrl}
        onCoinbaseBeforeNavigate={handleCoinbaseBeforeNavigate}
        onCoinbaseQuoteCalculated={onQuoteCalculated}
        onMoonPayBeforeOpen={onMoonPayBeforeOpen}
        onMoonPayPurchaseSubmitted={onMoonPayPurchaseSubmitted}
        checkBalanceSufficient={checkBalanceSufficient}
        onBalanceSufficient={onBalanceSufficient && handleBalanceSufficient}
        refetchBalance={refetchBalance}
        pollIntervalMs={pollIntervalMs}
        pollMaxMinutes={pollMaxMinutes}
        onProviderChange={onProviderChange}
      />
    </OnrampDialog>
  )
}
