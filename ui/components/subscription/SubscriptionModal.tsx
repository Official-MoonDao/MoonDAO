import { DEFAULT_CHAIN_V5, USDC_ADDRESSES } from 'const/config'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useCallback, useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import {
  getContract,
  prepareContractCall,
  readContract,
  sendAndConfirmTransaction,
  toEther,
} from 'thirdweb'
import { eth_getBalance, getRpcClient } from 'thirdweb/rpc'
import {
  classifyMintError,
  trackExtendCitizenshipError,
  trackExtendCitizenshipOpen,
  trackExtendCitizenshipSubmit,
  trackExtendCitizenshipSuccess,
} from '@/lib/analytics/ga4'
import { clearCachedCitizenExpiry } from '@/lib/citizen/citizenSubscription'
import { settleReferralSoon } from '@/lib/citizen/referralClient'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import { matchesOnrampReturnIntent, readOnrampReturnIntent } from '@/lib/onramp/onrampReturn'
import { ARBITRUM_CHAIN_ID } from '@/lib/privy/swapTokens'
import { useGasPrice } from '@/lib/rpc/useGasPrice'
import {
  resolveCitizenCheckout,
  quoteMinMooneyOut,
  unlockedStakeFromReceipt,
  walletPaymentForTreasury,
} from '@/lib/subscription/citizenCheckout'
import { rememberUnlockedCitizenshipMooney } from '@/lib/subscription/citizenshipMooneyClaim'
import {
  SECONDS_PER_YEAR,
  buildRenewSubscriptionCall,
  renewalDurationSeconds,
  toRenewalValue,
} from '@/lib/subscription/renewSubscription'
import {
  clearRenewalResume,
  isRenewalResumePending,
  renewalOnrampContext,
  saveRenewalResume,
} from '@/lib/subscription/renewalOnrampResume'
import { useRenewalQuote } from '@/lib/subscription/useRenewalQuote'
import { assertTxSucceeded } from '@/lib/thirdweb/assertTxSucceeded'
import { getChainSlug } from '@/lib/thirdweb/chain'
import client from '@/lib/thirdweb/client'
import { useActiveAccount, usePrivy, useWallets } from '@/lib/wallet/hooks'
import Input from '../layout/Input'
import { LoadingSpinner } from '../layout/LoadingSpinner'
import Modal from '../layout/Modal'
import { FundOnrampModal } from '../onramp/FundOnrampModal'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import SwapModal from '../swap/SwapModal'

// Generous upper bound for the renew call's gas; on Arbitrum this is a
// fraction of a cent, so over-reserving is cheaper than a failed tx.
const RENEW_GAS_LIMIT = BigInt(500000)

/**
 * Round up to 4 decimals and drop trailing zeros (0.0110999 -> 0.0111), so the
 * displayed price is never below what's actually charged.
 */
function formatEthCeil(eth: number): string {
  if (!Number.isFinite(eth) || eth <= 0) return '0'
  return (Math.ceil(eth * 1e4) / 1e4).toFixed(4).replace(/\.?0+$/, '')
}

// Extra USDC to swap on top of the ETH shortfall, to cover price movement
// between the quote and the renewal, slippage and the renewal's gas.
const SWAP_BUFFER = 1.1
const MIN_SWAP_USDC = 1

// After a checkout redirect, how long to wait for the purchased ETH.
const RESUME_POLL_MS = 30 * 60 * 1000
const RESUME_POLL_INTERVAL_MS = 5_000

type SwapOffer = { usdcAmount: string; usdcBalance: number }

function isInsufficientFundsError(err: any) {
  return /insufficient funds/i.test(err?.message ?? String(err))
}

export function SubscriptionModal({
  selectedChain,
  setEnabled,
  nft,
  subscriptionContract,
  validPass,
  expiresAt,
  type = 'citizen',
}: any) {
  const router = useRouter()
  const account = useActiveAccount()
  const address = account?.address
  const [isLoading, setIsLoading] = useState(false)
  const yearsStorageKey = `moondao.renewalYears.${type}`
  const [years, setYears] = useState<number>(() => {
    if (typeof window === 'undefined') return 1
    try {
      const saved = window.sessionStorage.getItem(yearsStorageKey)
      const parsed = saved ? parseInt(saved, 10) : NaN
      return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1
    } catch {
      return 1
    }
  })
  const [onrampModalOpen, setOnrampModalOpen] = useState(false)
  const [requiredEthAmount, setRequiredEthAmount] = useState(0)
  // Set when the wallet is short on ETH but holds enough USDC to cover it:
  // the user picks between swapping USDC and buying ETH by card.
  const [swapOffer, setSwapOffer] = useState<SwapOffer | null>(null)
  const [swapModalOpen, setSwapModalOpen] = useState(false)
  const [pendingShortfallWei, setPendingShortfallWei] = useState(BigInt(0))
  const [onrampProvider, setOnrampProvider] = useState<'card' | undefined>()
  const renewInFlightRef = useRef(false)
  const renewalType = type === 'team' ? 'team' : 'citizen'
  const renewalTokenId = String(nft?.metadata?.id ?? nft?.id ?? '')
  const onrampContext = renewalOnrampContext(renewalType)
  const rememberRenewal = useCallback(async () => {
    saveRenewalResume(renewalType, renewalTokenId)
  }, [renewalType, renewalTokenId])

  useEffect(() => {
    if (typeof window === 'undefined' || !Number.isFinite(years) || years < 1) return
    try {
      window.sessionStorage.setItem(yearsStorageKey, String(years))
    } catch {
      // Ignore storage errors in restricted contexts.
    }
  }, [years, yearsStorageKey])

  // Swaps run through Privy's server wallet API, so only embedded Privy
  // wallets can use them, and only on Arbitrum.
  const { user } = usePrivy()
  const { wallets } = useWallets()
  const isPrivyEmbedded = Boolean(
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
  )
  const canSwap = isPrivyEmbedded && DEFAULT_CHAIN_V5.id === ARBITRUM_CHAIN_ID

  const quotedYears = Number.isFinite(years) && years >= 1 ? years : 1
  const {
    quote,
    isLoading: isLoadingSubscriptionCost,
    failed: priceFailed,
    retry: retryPrice,
  } = useRenewalQuote(
    subscriptionContract && address
      ? `${type}:${subscriptionContract.address}:${address}:${quotedYears}`
      : null,
    async () => {
      const treasury = toRenewalValue(
        await readContract({
          contract: subscriptionContract,
          method: 'getRenewalPrice' as string,
          params: [address, quotedYears * SECONDS_PER_YEAR],
        })
      )
      const total =
        type === 'citizen' ? await walletPaymentForTreasury(DEFAULT_CHAIN_V5, treasury) : treasury
      return { treasury, total }
    }
  )
  const subscriptionCost = quote?.treasury
  const payCost = quote?.total ?? null

  const { effectiveGasPrice } = useGasPrice(DEFAULT_CHAIN_V5)

  useEffect(() => {
    if (type !== 'citizen') return
    trackExtendCitizenshipOpen({ surface: 'extend_modal' })
  }, [type])

  const payEth = payCost != null ? Number(toEther(payCost)) : 0
  const { data: costUsd, ethPrice } = useETHPrice(payEth, 'ETH_TO_USD')

  // Renewal is paid on Arbitrum only, so check the Arbitrum balance directly
  // rather than whatever chain the wallet happens to be on. Citizens pay the
  // checkout total (membership plus the MOONEY quarter) once that contract is live.
  const getShortfallWei = useCallback(async () => {
    if (!address) return BigInt(0)
    // Not zero: that would say the wallet can already afford it.
    if (payCost == null) throw new Error('The price is still loading. Try again in a moment.')
    const balance = await eth_getBalance(getRpcClient({ client, chain: DEFAULT_CHAIN_V5 }), {
      address,
    })
    const needed = payCost + (effectiveGasPrice ?? BigInt(0)) * RENEW_GAS_LIMIT
    return needed > balance ? needed - balance : BigInt(0)
  }, [address, payCost, effectiveGasPrice])

  const openOnramp = useCallback((shortfallWei: bigint) => {
    setRequiredEthAmount((Number(shortfallWei) / 1e18) * 1.08)
    setOnrampModalOpen(true)
  }, [])

  const handlePayWithCard = useCallback(async () => {
    if (!address || payCost == null) return
    const shortfall = await getShortfallWei().catch(() => BigInt(0))
    const targetWei =
      shortfall > BigInt(0)
        ? shortfall
        : payCost + (effectiveGasPrice ?? BigInt(0)) * RENEW_GAS_LIMIT
    openOnramp(targetWei)
  }, [address, payCost, getShortfallWei, effectiveGasPrice, openOnramp])

  const getUsdcBalance = useCallback(async () => {
    if (!address) return 0
    const usdc = getContract({
      client,
      chain: DEFAULT_CHAIN_V5,
      address: USDC_ADDRESSES.arbitrum,
    })
    const raw = await readContract({
      contract: usdc,
      method: 'function balanceOf(address) view returns (uint256)',
      params: [address],
    })
    return Number(raw) / 1e6
  }, [address])

  // Short on ETH: offer a USDC -> ETH swap when the wallet can swap and holds
  // enough USDC, otherwise go straight to the card onramp as before.
  const handleShortfall = useCallback(
    async (shortfallWei: bigint) => {
      setPendingShortfallWei(shortfallWei)
      if (canSwap && ethPrice) {
        try {
          const shortfallUsd = (Number(shortfallWei) / 1e18) * ethPrice
          const needed = Math.max(MIN_SWAP_USDC, Math.ceil(shortfallUsd * SWAP_BUFFER * 100) / 100)
          const usdcBalance = await getUsdcBalance()
          if (usdcBalance >= needed) {
            setSwapOffer({ usdcAmount: needed.toFixed(2), usdcBalance })
            return
          }
        } catch (err) {
          console.error('USDC balance check failed', err)
        }
      }
      openOnramp(shortfallWei)
    },
    [canSwap, ethPrice, getUsdcBalance, openOnramp]
  )

  async function extendSubscription() {
    if (renewInFlightRef.current) return
    renewInFlightRef.current = true
    setIsLoading(true)
    if (type === 'citizen') {
      trackExtendCitizenshipSubmit({
        years,
        value_eth: payEth,
        value: typeof costUsd === 'number' ? costUsd : undefined,
      })
    }

    try {
      if (!account) throw new Error('No account found')

      const shortfall = await getShortfallWei()
      if (shortfall > BigInt(0)) {
        await handleShortfall(shortfall)
        return
      }

      const treasury = toRenewalValue(subscriptionCost)
      const total = type === 'citizen' ? payCost ?? treasury : treasury
      const checkout = type === 'citizen' ? await resolveCitizenCheckout(DEFAULT_CHAIN_V5) : null
      const useCheckout = Boolean(checkout) && total > treasury

      let receipt: any
      if (useCheckout) {
        const duration = renewalDurationSeconds(years)
        const tokenId = nft?.metadata?.id ?? nft?.id
        receipt = await sendAndConfirmTransaction({
          account,
          transaction: prepareContractCall({
            contract: checkout!.contract,
            method: 'renew' as string,
            params: [
              tokenId,
              duration,
              await quoteMinMooneyOut(DEFAULT_CHAIN_V5, total - treasury),
            ],
            value: total,
          }),
        })
        const unlocked = unlockedStakeFromReceipt(receipt)
        if (unlocked && unlocked > BigInt(0)) {
          if (address) rememberUnlockedCitizenshipMooney(address, unlocked)
          toast('Citizenship extended. Claim the voting power from your dashboard.')
        }
      } else {
        const call = buildRenewSubscriptionCall({
          type: type === 'team' ? 'team' : 'citizen',
          address,
          tokenId: nft?.metadata?.id ?? nft?.id,
          years,
          cost: treasury,
        })

        receipt = await sendAndConfirmTransaction({
          transaction: prepareContractCall({
            contract: subscriptionContract,
            method: call.method as string,
            params: call.params,
            value: call.value,
          }),
          account,
        })
      }
      assertTxSucceeded(receipt)
      if (type === 'citizen') {
        const tokenId = nft?.metadata?.id ?? nft?.id
        if (tokenId != null && tokenId !== '') {
          clearCachedCitizenExpiry(String(tokenId), selectedChain?.id)
        }
        trackExtendCitizenshipSuccess({
          years,
          receipt,
          memberWei: useCheckout ? total : treasury,
        })
        // Pays whoever referred this citizen. Bounded, since the page reloads
        // next, and the hourly run catches anything this misses.
        await settleReferralSoon()
      }
      try {
        window.sessionStorage.removeItem(yearsStorageKey)
      } catch {
        // ignore
      }
      setEnabled(false)
      router.reload()
    } catch (err: any) {
      console.error(err)
      if (isInsufficientFundsError(err)) {
        // Our estimate was short (e.g. a gas spike) — fall back to the
        // funding flow instead of surfacing the raw RPC error.
        const shortfall = await getShortfallWei().catch(() => BigInt(0))
        const fallback = payCost ?? BigInt(subscriptionCost ?? 0)
        await handleShortfall(shortfall > BigInt(0) ? shortfall : fallback / BigInt(10))
      } else {
        if (type === 'citizen') {
          trackExtendCitizenshipError({
            error_type: classifyMintError(err),
            step: 'extend',
          })
        }
        toast.error(err?.message || 'Failed to extend subscription. Please try again.')
      }
    } finally {
      renewInFlightRef.current = false
      setIsLoading(false)
    }
  }

  // After a swap, wait for the ETH to show up, then carry on with the renewal
  // the same way the card onramp does.
  async function handleSwapSuccess() {
    setSwapOffer(null)
    for (let i = 0; i < 6; i++) {
      if ((await getShortfallWei().catch(() => BigInt(1))) === BigInt(0)) {
        setSwapModalOpen(false)
        toast.success('ETH received. Extending your citizenship…')
        extendSubscription()
        return
      }
      await new Promise((r) => setTimeout(r, 2500))
    }
    toast('Swap complete. Your ETH balance may take a moment to update, then click Extend again.')
  }

  const extendRef = useRef(extendSubscription)
  extendRef.current = extendSubscription
  const shortfallRef = useRef(getShortfallWei)
  shortfallRef.current = getShortfallWei

  // A 3-D Secure / KYC redirect closed this dialog mid-checkout. Finish the
  // extension once the purchased ETH lands.
  const resumedRef = useRef(false)
  const unmountedRef = useRef(false)
  useEffect(() => {
    unmountedRef.current = false
    return () => {
      unmountedRef.current = true
    }
  }, [])
  useEffect(() => {
    if (resumedRef.current || !address || payCost == null) return
    if (
      !isRenewalResumePending({
        type: renewalType,
        tokenId: renewalTokenId,
        address,
        onrampSuccess: router?.query?.onrampSuccess === 'true',
      })
    ) {
      return
    }
    resumedRef.current = true
    clearRenewalResume()

    const intent = readOnrampReturnIntent()
    const owesSwap =
      intent?.autoSwap &&
      matchesOnrampReturnIntent(intent, {
        address,
        chainSlug: getChainSlug(DEFAULT_CHAIN_V5),
        context: onrampContext,
      })
    if (owesSwap) {
      // The card bought USDC; reopening card checkout resumes its USDC -> ETH
      // swap, and onBalanceSufficient then submits the extension.
      setOnrampProvider('card')
      handlePayWithCard()
      return
    }

    setIsLoading(true)
    toast('Waiting for your purchase to arrive, then extending…')
    const deadline = Date.now() + RESUME_POLL_MS
    void (async () => {
      while (Date.now() < deadline) {
        if (unmountedRef.current) return
        if ((await shortfallRef.current().catch(() => BigInt(1))) === BigInt(0)) {
          if (unmountedRef.current) return
          setIsLoading(false)
          extendRef.current()
          return
        }
        await new Promise((r) => setTimeout(r, RESUME_POLL_INTERVAL_MS))
      }
      if (unmountedRef.current) return
      setIsLoading(false)
      toast('Your purchase has not arrived yet. Click Extend once it does.')
    })()
  }, [
    address,
    payCost,
    renewalType,
    renewalTokenId,
    onrampContext,
    router?.query?.onrampSuccess,
    handlePayWithCard,
  ])

  return (
    <Modal
      id="subscription-modal"
      setEnabled={setEnabled}
      title={type === 'citizen' ? 'Extend Citizenship' : 'Extend Subscription'}
      size="2xl"
    >
      <div data-testid="subscription-modal-content">
        {/* Current Subscription Info */}
        <div data-testid="subscription-info" className="mb-8">
          <p data-testid="expiration-date" className="text-gray-400 mb-2">
            {'Expiration Date: '}
            <span className="text-moon-orange">
              {validPass ? new Date(expiresAt?.toString() * 1000).toLocaleString() : 'Expired'}
            </span>
          </p>
        </div>

        {/* Subscription Extension */}
        <div data-testid="extension-section" className="mb-8">
          <h3 data-testid="extension-title" className="text-xl font-heading font-semibold mb-4">
            Extension Details
          </h3>
          <p className="text-gray-300 mb-4">
            Select the number of years you would like to extend your subscription for from now.
          </p>

          <div className="space-y-6">
            <div data-testid="years-input-section" className="bg-darkest-cool p-4 rounded-lg">
              <label
                data-testid="years-label"
                className="block text-sm font-medium text-gray-300 mb-2"
              >
                Years to Extend
              </label>
              <Input
                data-testid="years-input"
                type="number"
                variant="dark"
                className="w-full"
                min={1}
                onChange={(e: any) => {
                  setYears(parseInt(e.target.value))
                }}
                value={years}
                formatNumbers={false}
              />
            </div>

            <div data-testid="cost-section" className="bg-darkest-cool p-4 rounded-lg">
              <p
                data-testid="subscription-cost"
                className="text-gray-300 flex items-center space-x-2 gap-2"
              >
                {`Subscription Cost: `}
                {isLoadingSubscriptionCost ? (
                  <div className="flex items-center justify-center space-x-2">
                    <LoadingSpinner width="w-4" height="h-4" />
                  </div>
                ) : priceFailed ? (
                  <span>
                    could not be read.{' '}
                    <button
                      type="button"
                      data-testid="retry-price-button"
                      className="text-moon-orange underline"
                      onClick={retryPrice}
                    >
                      Try again
                    </button>
                  </span>
                ) : (
                  <span className="text-white font-medium">
                    {payCost != null ? formatEthCeil(payEth) : '0.00'} ETH
                    {costUsd > 0 && (
                      <span className="text-gray-400 font-normal"> (~${costUsd.toFixed(2)})</span>
                    )}
                  </span>
                )}
              </p>
              {type === 'citizen' &&
                payCost != null &&
                subscriptionCost != null &&
                payCost > toRenewalValue(subscriptionCost) && (
                  <p className="text-gray-400 text-sm mt-2">
                    A quarter of this buys MOONEY in this payment. A one-year extension is 0.036
                    ETH. Claim the voting power from your dashboard unless it was added to a lock
                    you already have.
                  </p>
                )}
              <p className="text-xs text-gray-400 mt-2">
                Paid in ETH on Arbitrum. Have ETH on Ethereum mainnet?{' '}
                <Link href="/bridge" className="text-moon-orange hover:underline">
                  Bridge it to Arbitrum
                </Link>
                .
              </p>
            </div>

            {swapOffer && (
              <div
                data-testid="renewal-swap-offer"
                className="bg-darkest-cool p-4 rounded-lg border border-moon-orange/40"
              >
                <p className="text-white font-medium mb-1">Not enough ETH on Arbitrum</p>
                <p className="text-gray-300 text-sm mb-4">
                  You need about {formatEthCeil(Number(pendingShortfallWei) / 1e18)} more ETH. You
                  have {swapOffer.usdcBalance.toFixed(2)} USDC, so you can swap some of it for ETH.
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    data-testid="renewal-swap-usdc-button"
                    onClick={() => setSwapModalOpen(true)}
                    className="flex-1 py-2.5 rounded-full bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-all"
                  >
                    Swap {swapOffer.usdcAmount} USDC to ETH
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSwapOffer(null)
                      openOnramp(pendingShortfallWei)
                    }}
                    className="flex-1 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-sm font-medium transition-all"
                  >
                    Buy ETH with card
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              <PrivyWeb3Button
                dataTestId="extend-subscription-button"
                requiredChain={DEFAULT_CHAIN_V5}
                label={type === 'citizen' ? 'Extend Citizenship' : 'Extend Subscription'}
                action={async () => {
                  await extendSubscription()
                }}
                className="w-full rounded-full"
                isDisabled={isLoading}
                actionDisabled={
                  isLoadingSubscriptionCost ||
                  subscriptionCost === undefined ||
                  payCost == null ||
                  !years ||
                  years < 1
                }
              />
              {address && (
                <button
                  type="button"
                  data-testid="extend-with-card-button"
                  onClick={handlePayWithCard}
                  disabled={
                    isLoading ||
                    isLoadingSubscriptionCost ||
                    subscriptionCost === undefined ||
                    payCost == null ||
                    !years ||
                    years < 1
                  }
                  className="w-full py-3 px-6 rounded-full border border-white/20 bg-white/10 hover:bg-white/20 text-white font-semibold text-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Pay with Card / Apple Pay
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      {address && (
        <FundOnrampModal
          enabled={onrampModalOpen}
          setEnabled={setOnrampModalOpen}
          address={address}
          selectedChain={DEFAULT_CHAIN_V5}
          ethAmount={requiredEthAmount}
          context={onrampContext}
          defaultProvider={onrampProvider}
          onBeforeNavigate={rememberRenewal}
          onMoonPayBeforeOpen={rememberRenewal}
          onMoonPayPurchaseSubmitted={clearRenewalResume}
          onExit={() => setIsLoading(false)}
          checkBalanceSufficient={async () => (await getShortfallWei()) === BigInt(0)}
          onBalanceSufficient={() => {
            setOnrampModalOpen(false)
            extendSubscription()
          }}
        />
      )}
      {address && canSwap && (
        <SwapModal
          enabled={swapModalOpen}
          setEnabled={setSwapModalOpen}
          onSuccess={handleSwapSuccess}
          initialFromToken="USDC"
          initialToToken="ETH"
          initialAmount={swapOffer?.usdcAmount ?? ''}
          title="Swap USDC to ETH"
          description="Swap USDC for the ETH you need to extend your citizenship. We add about 10% extra to cover price changes and gas."
        />
      )}
    </Modal>
  )
}
