import { DEFAULT_CHAIN_V5, USDC_ADDRESSES } from 'const/config'
import { mooneySharePhrase } from 'const/joinPageContent'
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
import {
  clearCachedCitizenExpiry,
  formatCitizenshipExpiryDate,
} from '@/lib/citizen/citizenSubscription'
import { settleReferralSoon } from '@/lib/citizen/referralClient'
import { isWalletRejection, walletErrorMessage } from '@/lib/deprize/walletError'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import { matchesOnrampReturnIntent, readOnrampReturnIntent } from '@/lib/onramp/onrampReturn'
import { ARBITRUM_CHAIN_ID } from '@/lib/privy/swapTokens'
import { useGasPrice } from '@/lib/rpc/useGasPrice'
import {
  citizenPayment,
  formatEthAmount,
  MAX_CITIZEN_YEARS,
  resolveCitizenCheckout,
  heldStakeInReceipt,
  unlockedStakeFromReceipt,
} from '@/lib/subscription/citizenCheckout'
import { rememberUnlockedCitizenshipMooney } from '@/lib/subscription/citizenshipMooneyClaim'
import { citizenRenewalCall } from '@/lib/subscription/renewCitizen'
import {
  SECONDS_PER_YEAR,
  buildRenewSubscriptionCall,
  renewalChange,
  toRenewalValue,
} from '@/lib/subscription/renewSubscription'
import {
  clearRenewalResume,
  isRenewalResumePending,
  readRenewalResume,
  renewalOnrampContext,
  saveRenewalResume,
} from '@/lib/subscription/renewalOnrampResume'
import {
  forgetRenewalStarted,
  rememberRenewalPaid,
  rememberRenewalStarted,
  renewalMayBeOnItsWay,
} from '@/lib/subscription/renewalPaid'
import { useRenewalQuote } from '@/lib/subscription/useRenewalQuote'
import { assertTxSucceeded } from '@/lib/thirdweb/assertTxSucceeded'
import { getChainSlug } from '@/lib/thirdweb/chain'
import client from '@/lib/thirdweb/client'
import { useActiveAccount, usePrivy, useWallets } from '@/lib/wallet/hooks'
import { LoadingSpinner } from '../layout/LoadingSpinner'
import SiteDialog from '../layout/SiteDialog'
import { FundOnrampModal } from '../onramp/FundOnrampModal'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import SwapModal from '../swap/SwapModal'
import home from '../home/citizen/CitizenHome.module.css'
import form from '../layout/Form.module.css'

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
  const [awaitingFunds, setAwaitingFunds] = useState(false)
  const term = type === 'team' ? 'team plan' : 'citizenship'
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
  const readQuote = async () => {
    const treasury = toRenewalValue(
      await readContract({
        contract: subscriptionContract,
        method: 'getRenewalPrice' as string,
        params: [address, quotedYears * SECONDS_PER_YEAR],
      })
    )
    if (type !== 'citizen' || !address) return { treasury, total: treasury }
    const { total, mooney, laterYear } = await citizenPayment(DEFAULT_CHAIN_V5, {
      wallet: address,
      treasuryWei: treasury,
      years: quotedYears,
    })
    return { treasury: total - mooney, total, laterYear }
  }

  const {
    quote,
    failed: priceFailed,
    retry: retryPrice,
    replace: replaceQuote,
  } = useRenewalQuote(
    subscriptionContract && address
      ? `${type}:${subscriptionContract.address}:${address}:${quotedYears}`
      : null,
    readQuote
  )
  const subscriptionCost = quote?.treasury
  const payCost = quote?.total ?? null
  const rememberRenewal = useCallback(async () => {
    saveRenewalResume(renewalType, renewalTokenId, payCost)
  }, [renewalType, renewalTokenId, payCost])
  // The price agreed to before a card page reloaded this one.
  const agreedWeiRef = useRef<string | undefined>()

  // Set when a last look before paying finds a later expiry than the page had.
  const [newerExpiry, setNewerExpiry] = useState<number | null>(null)
  const [changed, setChanged] = useState<string | null>(null)
  useEffect(() => setChanged(null), [quotedYears])
  const endsAt = newerExpiry ?? Number(expiresAt)
  const stillActive = newerExpiry ? newerExpiry * 1000 > Date.now() : validPass

  /**
   * The contract keeps anything overpaid and sells another year every time it
   * is paid. So read both again, and say what changed instead of charging.
   */
  async function changedSinceShown(): Promise<string | null> {
    const [fresh, expiry] = await Promise.all([
      readQuote(),
      readContract({
        contract: subscriptionContract,
        method: 'expiresAt' as string,
        params: [BigInt(renewalTokenId)],
      }).then(Number),
    ])
    const agreedWei = agreedWeiRef.current
    agreedWeiRef.current = undefined
    const change = renewalChange({ shown: quote, fresh, shownExpiry: endsAt, expiry })
    if (!change && (!agreedWei || agreedWei === fresh.total.toString())) return null
    replaceQuote(fresh)
    if (change === 'extended') {
      setNewerExpiry(expiry)
      return `This ${term} was already extended and now runs through ${formatCitizenshipExpiryDate(
        expiry
      )}. Nothing was charged this time. Press Extend only if you want to add more.`
    }
    return `The price is now ${formatEthCeil(
      Number(toEther(fresh.total))
    )} ETH. Nothing was charged. Press Extend to pay the new price.`
  }

  const { effectiveGasPrice } = useGasPrice(DEFAULT_CHAIN_V5)

  useEffect(() => {
    if (type !== 'citizen') return
    trackExtendCitizenshipOpen({ surface: 'extend_modal' })
  }, [type])

  const payEth = payCost != null ? Number(toEther(payCost)) : 0
  const { data: costUsd, ethPrice } = useETHPrice(payEth, 'ETH_TO_USD')
  const inEthAndUsd = (wei: bigint) =>
    `${formatEthAmount(wei)} ETH${
      ethPrice ? ` (about $${Math.round((Number(wei) / 1e18) * ethPrice)})` : ''
    }`

  // Renewal is paid on Arbitrum only, so check the Arbitrum balance directly
  // rather than whatever chain the wallet happens to be on. Citizens pay the
  // checkout total (membership plus MOONEY).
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

      setChanged(null)
      let change: string | null
      try {
        change = await changedSinceShown()
      } catch (err) {
        console.error('Could not check the renewal before paying', err)
        toast.error('We couldn’t check the price, so nothing was charged. Try again in a moment.')
        return
      }
      if (change) {
        setChanged(change)
        return
      }
      if (renewalMayBeOnItsWay(renewalType, renewalTokenId, endsAt)) {
        forgetRenewalStarted()
        setChanged(
          'You may have just paid for this. Nothing was charged this time. Check your wallet’s activity, and press Extend again only if that payment did not go through.'
        )
        return
      }

      const shortfall = await getShortfallWei()
      if (shortfall > BigInt(0)) {
        await handleShortfall(shortfall)
        return
      }

      // A card purchase left to finish extends by itself when the page loads, and
      // this payment ends in a reload.
      clearRenewalResume()

      const treasury = toRenewalValue(subscriptionCost)
      const total = type === 'citizen' ? payCost ?? treasury : treasury
      const checkout = type === 'citizen' ? await resolveCitizenCheckout(DEFAULT_CHAIN_V5) : null
      const useCheckout = Boolean(checkout) && total > treasury

      let receipt: any
      if (useCheckout) {
        const transaction = prepareContractCall(
          await citizenRenewalCall(checkout!, {
            tokenId: nft?.metadata?.id ?? nft?.id,
            years,
            quote: { treasury, total },
          })
        )
        rememberRenewalStarted(renewalType, renewalTokenId, endsAt)
        receipt = await sendAndConfirmTransaction({ account, transaction })
        const unlocked = unlockedStakeFromReceipt(receipt)
        if (address && unlocked && unlocked > BigInt(0)) {
          rememberUnlockedCitizenshipMooney(address, unlocked)
        }
        if (unlocked || heldStakeInReceipt(receipt)) {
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

        rememberRenewalStarted(renewalType, renewalTokenId, endsAt)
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
      // It has landed, or failed for good.
      forgetRenewalStarted()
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
      rememberRenewalPaid(renewalType, renewalTokenId, endsAt)
      setEnabled(false)
      router.reload()
    } catch (err: any) {
      console.error(err)
      if (isInsufficientFundsError(err) || isWalletRejection(err)) forgetRenewalStarted()
      if (isInsufficientFundsError(err)) {
        // Our estimate was short (e.g. a gas spike) — fall back to the
        // funding flow instead of surfacing the raw RPC error.
        const shortfall = await getShortfallWei().catch(() => BigInt(0))
        const fallback = payCost ?? BigInt(0)
        await handleShortfall(shortfall > BigInt(0) ? shortfall : fallback / BigInt(10))
      } else {
        if (type === 'citizen') {
          trackExtendCitizenshipError({
            error_type: classifyMintError(err),
            step: 'extend',
          })
        }
        toast.error(
          walletErrorMessage(
            err,
            `Could not extend your ${term}. Check your wallet’s activity before you try again.`
          )
        )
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
        toast.success(`ETH received. Extending your ${term}…`)
        extendSubscription()
        return
      }
      await new Promise((r) => setTimeout(r, 2500))
    }
    toast('Swap complete. Your ETH balance can take a moment to update. Then press Extend again.')
  }

  // On a phone these land under the buttons.
  const swapOfferBox = useRef<HTMLDivElement>(null)
  const changedBox = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (swapOffer) swapOfferBox.current?.scrollIntoView({ block: 'nearest' })
  }, [swapOffer])
  useEffect(() => {
    if (changed) changedBox.current?.scrollIntoView({ block: 'nearest' })
  }, [changed])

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
    agreedWeiRef.current = readRenewalResume()?.priceWei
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
    setAwaitingFunds(true)
    toast('Waiting for your purchase to arrive, then extending…')
    const deadline = Date.now() + RESUME_POLL_MS
    void (async () => {
      while (Date.now() < deadline) {
        if (unmountedRef.current) return
        if ((await shortfallRef.current().catch(() => BigInt(1))) === BigInt(0)) {
          if (unmountedRef.current) return
          setIsLoading(false)
          setAwaitingFunds(false)
          extendRef.current()
          return
        }
        await new Promise((r) => setTimeout(r, RESUME_POLL_INTERVAL_MS))
      }
      if (unmountedRef.current) return
      setIsLoading(false)
      setAwaitingFunds(false)
      toast('Your purchase has not arrived yet. Press Extend once it does.')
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

  const priceKnown = payCost != null
  const cannotPay = payCost == null || !years || years < 1
  const endDate = endsAt > 0 ? formatCitizenshipExpiryDate(endsAt) : null

  return (
    <SiteDialog
      id="subscription-modal"
      title={type === 'citizen' ? 'Extend citizenship' : 'Extend team plan'}
      onClose={() => setEnabled(false)}
      footer={
        <div className={form.actions}>
          <PrivyWeb3Button
            dataTestId="extend-subscription-button"
            requiredChain={DEFAULT_CHAIN_V5}
            label={priceKnown && !cannotPay ? `Extend for ${formatEthCeil(payEth)} ETH` : 'Extend'}
            loadingLabel="Extending…"
            action={async () => {
              await extendSubscription()
            }}
            className="w-full"
            isDisabled={isLoading}
            actionDisabled={cannotPay}
          />
          {address && (
            <button
              type="button"
              data-testid="extend-with-card-button"
              onClick={handlePayWithCard}
              disabled={isLoading || cannotPay}
              className={`${home.ghost} disabled:cursor-not-allowed disabled:opacity-50`}
            >
              Pay with card or Apple Pay
            </button>
          )}
        </div>
      }
    >
      <div data-testid="subscription-modal-content" className={form.form}>
        <div data-testid="extension-section">
          <div data-testid="years-input-section">
            <label data-testid="years-label" htmlFor="renewal-years" className={form.label}>
              Years to add
            </label>
            <input
              id="renewal-years"
              data-testid="years-input"
              type="number"
              inputMode="numeric"
              className={form.field}
              min={1}
              onChange={(e) => {
                setYears(parseInt(e.target.value))
              }}
              value={Number.isFinite(years) ? years : ''}
              aria-describedby="renewal-years-hint"
            />
            <p id="renewal-years-hint" className={form.hint}>
              {stillActive
                ? 'They start when your current term ends.'
                : 'They start on the day you pay.'}
            </p>
          </div>
        </div>

        <div>
          <dl className={form.facts}>
            <div data-testid="subscription-info">
              <dt>{stillActive ? 'Current term ends' : 'Last term ended'}</dt>
              <dd data-testid="expiration-date">{endDate ?? 'Could not be read'}</dd>
            </div>
            <div data-testid="cost-section">
              <dt>Price</dt>
              <dd data-testid="subscription-cost">
                {priceKnown ? (
                  <>
                    {formatEthCeil(payEth)} ETH
                    {costUsd > 0 && ` (about $${costUsd.toFixed(2)})`}
                  </>
                ) : !address ? (
                  'Sign in to see it'
                ) : priceFailed ? (
                  'Could not be read'
                ) : (
                  <span role="status" className="inline-flex items-center gap-2">
                    <span aria-hidden>
                      <LoadingSpinner width="w-4" height="h-4" />
                    </span>
                    Loading…
                  </span>
                )}
              </dd>
            </div>
          </dl>
          {priceFailed && (
            <p className={form.hint} role="status">
              {type === 'citizen' && quotedYears > MAX_CITIZEN_YEARS
                ? `You can add up to ${MAX_CITIZEN_YEARS} years at a time. `
                : 'Without the price you can’t extend yet. '}
              <button
                type="button"
                className={form.quiet}
                data-testid="retry-price-button"
                onClick={retryPrice}
              >
                Try again
              </button>
            </p>
          )}
          {type === 'citizen' &&
            payCost != null &&
            subscriptionCost != null &&
            payCost > subscriptionCost && (
              <p className={form.hint} data-testid="citizen-price-terms">
                {quote?.laterYear
                  ? `${
                      quotedYears > 1
                        ? 'One of these years is at the price from before it went up. Each other year is'
                        : 'This is one more year at the price from before it went up. After that, a year is'
                    } ${inEthAndUsd(quote.laterYear)}. `
                  : ''}
                {mooneySharePhrase(Number(payCost - subscriptionCost) / Number(payCost))} of this
                buys MOONEY in this payment. Claim the voting power from your dashboard unless it
                was added to a lock you already have.
              </p>
            )}
          <p className={form.hint}>
            Paid in ETH on Arbitrum. Have ETH on Ethereum mainnet?{' '}
            <Link href="/bridge" className="underline underline-offset-4 hover:text-white">
              Bridge it to Arbitrum
            </Link>
            .
          </p>
        </div>

        {changed && (
          <p
            ref={changedBox}
            data-testid="renewal-changed"
            className={form.notice}
            data-tone="warn"
            role="alert"
          >
            {changed}
          </p>
        )}

        {swapOffer && (
          <div
            ref={swapOfferBox}
            data-testid="renewal-swap-offer"
            className={form.notice}
            data-tone="warn"
            role="status"
          >
            <p>
              <strong>Not enough ETH on Arbitrum.</strong> You need about{' '}
              {formatEthCeil(Number(pendingShortfallWei) / 1e18)} more ETH. You have{' '}
              {swapOffer.usdcBalance.toFixed(2)} USDC, so you can swap some of it for ETH.
            </p>
            <div className={`${form.actions} mt-3`}>
              <button
                type="button"
                data-testid="renewal-swap-usdc-button"
                onClick={() => setSwapModalOpen(true)}
                className={form.small}
              >
                Swap {swapOffer.usdcAmount} USDC for ETH
              </button>
              <button
                type="button"
                onClick={() => {
                  setSwapOffer(null)
                  openOnramp(pendingShortfallWei)
                }}
                className={form.small}
              >
                Buy ETH with a card
              </button>
            </div>
          </div>
        )}

        {isLoading && (
          <p className={form.notice} role="status">
            {awaitingFunds
              ? `Waiting for your purchase to arrive. Keep this page open and we’ll extend your ${term} when it does.`
              : `Extending your ${term}. Keep this page open until it’s done.`}
          </p>
        )}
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
          title="Swap USDC for ETH"
          description={`This gets you the ETH to extend your ${term}. We add about 10% extra to cover price changes and gas.`}
        />
      )}
    </SiteDialog>
  )
}
