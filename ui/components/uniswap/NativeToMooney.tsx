import confetti from 'canvas-confetti'
import { CHAIN_TOKEN_NAMES } from 'const/config'
import { ethers } from 'ethers'
import Image from 'next/image'
import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { useNativeBalance } from '@/lib/thirdweb/hooks/useNativeBalance'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import { useGasPrice } from '@/lib/rpc/useGasPrice'
import { useMooneySwap } from '@/lib/uniswap/hooks/useMooneySwap'
import type { MooneyQuote } from '@/lib/uniswap/mooneyRoutes'
import { useActiveAccount } from '@/lib/wallet/hooks'
import GasIcon from '../assets/GasIcon'
import Input from '../layout/Input'
import styles from '../mooney/MooneyTrade.module.css'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import NetworkSelector from '@/components/thirdweb/NetworkSelector'

// Percent less MOONEY than at the current price. Warn from the first figure, and
// ask the buyer to accept it from the second.
const WARN_IMPACT = 5
const CONFIRM_IMPACT = 15

function fireMooneyConfetti() {
  if (typeof window === 'undefined') return
  const colors = ['#ffffff', '#FFD700', '#7B61FF', '#00CFFF', '#FF69B4']
  const fire = (originX: number, originY: number, angle: number) =>
    confetti({
      particleCount: 80,
      angle,
      spread: 55,
      origin: { x: originX, y: originY },
      shapes: ['circle', 'star'],
      colors,
    })
  fire(0.2, 0.8, 60)
  setTimeout(() => fire(0.8, 0.8, 120), 150)
  setTimeout(() => fire(0.5, 0.6, 90), 300)
}

export default function NativeToMooney({ selectedChain }: any) {
  const chainSlug = getChainSlug(selectedChain)

  const { nativeBalance } = useNativeBalance()

  const account = useActiveAccount()
  const address = account?.address

  const [amount, setAmount] = useState<string>('')
  const [route, setRoute] = useState<MooneyQuote | null>(null)
  const [isGeneratingRoute, setIsGeneratingRoute] = useState(false)
  const [estimatedGasUsedUSD, setEstimatedGasUsedUSD] = useState<any>(0)
  const [acceptedImpact, setAcceptedImpact] = useState(false)

  const hasValidRoute = route !== null
  const priceImpact = route?.priceImpact ?? null
  const output = route ? ethers.utils.formatUnits(route.amountOut, 18) : '0'
  const needsConfirmation = priceImpact !== null && priceImpact >= CONFIRM_IMPACT

  const { quote, swap, estimateGas, isSupported } = useMooneySwap(selectedChain)
  const { effectiveGasPrice } = useGasPrice(selectedChain)
  const { ethPrice } = useETHPrice(1, 'ETH_TO_USD')

  // Reserve gas so a full-balance entry doesn't fail on fees (mirrors MAX).
  const gasReserveEth =
    effectiveGasPrice > BigInt(0)
      ? Number(effectiveGasPrice * BigInt(350000)) / 1e18
      : 0.002

  const spendableBalance =
    nativeBalance !== undefined
      ? Math.max(0, (nativeBalance || 0) - gasReserveEth)
      : undefined

  const isOverBalance =
    spendableBalance !== undefined &&
    !!amount &&
    parseFloat(amount) > spendableBalance

  // Kept out of the effect so a balance refresh doesn't start a new quote.
  const canQuote =
    parseFloat(amount) > 0 &&
    isSupported &&
    !(nativeBalance !== undefined && parseFloat(amount) > nativeBalance)

  useEffect(() => {
    // The route belongs to one amount on one network. Drop it at once, so an old
    // quote can never be swapped or shown against a new amount.
    setRoute(null)
    setAcceptedImpact(false)
    if (!canQuote) {
      setIsGeneratingRoute(false)
      return
    }

    let current = true
    setIsGeneratingRoute(true)
    const timer = setTimeout(() => {
      quote(amount)
        .then((best) => current && setRoute(best))
        .catch((error) => console.error('Quote error:', error))
        .finally(() => current && setIsGeneratingRoute(false))
    }, 250)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [amount, canQuote, quote])

  useEffect(() => {
    if (!route) {
      setEstimatedGasUsedUSD('0.00')
      return
    }
    setEstimatedGasUsedUSD('...')
    if (!effectiveGasPrice || !ethPrice) return

    let current = true
    estimateGas(amount, route.pool, route.amountOut)
      .catch((error) => {
        console.warn('Gas API estimate failed, using fallback:', error)
        return BigInt(200000)
      })
      .then((gas) => {
        if (!current) return
        const gasCostWei = ((gas * BigInt(120)) / BigInt(100)) * effectiveGasPrice
        setEstimatedGasUsedUSD(((Number(gasCostWei) / 1e18) * ethPrice).toFixed(2))
      })
    return () => {
      current = false
    }
    // `amount` is left out: a new amount always brings a new route.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route, estimateGas, effectiveGasPrice, ethPrice])

  return (
    <div className={styles.card}>
      <div className={styles.leg}>
        <div className={styles.legHead}>
          <div className={styles.token}>
            <div className={styles.icon}>
              <Image
                src={`/icons/networks/${getChainSlug(selectedChain)}.svg`}
                width={20}
                height={20}
                alt=""
                onError={(e) => {
                  console.log(
                    `Failed to load icon for chain: ${selectedChain.name}, slug: ${getChainSlug(
                      selectedChain
                    )}`
                  )
                  const target = e.target as HTMLImageElement
                  const parent = target.parentElement
                  if (parent) {
                    parent.innerHTML = `<div class="text-white text-sm font-bold">${
                      selectedChain.name?.charAt(0) || '?'
                    }</div>`
                  }
                }}
              />
            </div>
            <div>
              <p className={styles.label}>You pay</p>
              <p className={styles.symbol}>{CHAIN_TOKEN_NAMES[chainSlug] ?? 'ETH'}</p>
            </div>
          </div>
          <NetworkSelector compact tone="plain" />
        </div>
        <div className={styles.amountRow}>
          <div className={styles.amount}>
            <Input
              type="text"
              placeholder="0.0"
              bare
              value={amount}
              onChange={(e) => {
                let value = e.target.value
                value = value.replace(/[^0-9.]/g, '')
                const parts = value.split('.')
                if (parts.length > 2) {
                  value = parts[0] + '.' + parts.slice(1).join('')
                }
                if (parseFloat(value) < 0) value = '0'
                setAmount(value)
              }}
              formatNumbers={true}
              maxWidth="max-w-none"
            />
          </div>
          {address && (
            <div className={styles.side}>
              <p className={styles.balance}>
                Balance: {Number(nativeBalance).toFixed(4)} {CHAIN_TOKEN_NAMES[chainSlug] ?? 'ETH'}
              </p>
              <button
                type="button"
                className={styles.max}
                onClick={() => {
                  // Reserve gas so the swap doesn't fail due to no ETH left for fees
                  const maxAmount = spendableBalance ?? 0
                  setAmount(maxAmount > 0 ? String(parseFloat(maxAmount.toFixed(7))) : '0')
                }}
                disabled={!nativeBalance || nativeBalance === 0}
              >
                MAX
              </button>
            </div>
          )}
        </div>
      </div>

      <div className={styles.leg}>
        <div className={styles.legHead}>
          <div className={styles.token}>
            <div className={styles.icon}>
              <Image src={`/Original.png`} width={20} height={20} alt="" />
            </div>
            <div>
              <p className={styles.label}>You receive</p>
              <p className={styles.symbol}>MOONEY</p>
            </div>
          </div>
        </div>
        <div className={styles.amountRow}>
          <p className={styles.amount}>
            {isGeneratingRoute ? (
              <span className={styles.calculating}>Calculating...</span>
            ) : (
              (parseFloat(output) || 0).toLocaleString('en-US', {
                minimumFractionDigits: 0,
                maximumFractionDigits: parseFloat(output) < 1 ? 6 : 2,
              }) || '0.0'
            )}
          </p>
        </div>
      </div>

      {(parseFloat(amount) > 0 || hasValidRoute) && (
        <div className={styles.details}>
          <h4 className={styles.detailsTitle}>Details</h4>
          <div className={styles.stats}>
            <div className={styles.stat}>
              <p className={styles.statLabel}>Gas</p>
              <p className={styles.statValue}>
                <GasIcon />
                {`$${estimatedGasUsedUSD}`}
              </p>
            </div>
            <div className={styles.stat}>
              <p className={styles.statLabel}>Impact</p>
              <p
                className={`${styles.statValue} ${
                  priceImpact !== null && priceImpact >= WARN_IMPACT
                    ? styles.impactHigh
                    : priceImpact !== null && priceImpact > 1
                    ? styles.impactMid
                    : styles.impactOk
                }`}
              >
                {priceImpact !== null
                  ? `${priceImpact < 0.01 ? '<0.01' : priceImpact.toFixed(2)}%`
                  : hasValidRoute
                  ? '...'
                  : '0%'}
              </p>
            </div>
          </div>

          {priceImpact !== null && priceImpact >= WARN_IMPACT && (
            <div className={styles.notice} role="status">
              <p className={styles.noticeTitle}>
                <span className={styles.dot} />
                This swap moves the price
              </p>
              <p>
                You would get {priceImpact.toFixed(0)}% less MOONEY than at the current price.{' '}
                {chainSlug === 'ethereum'
                  ? 'A smaller amount loses less.'
                  : 'A smaller amount loses less, and so does swapping on Ethereum, where the largest pool is.'}
              </p>
              {needsConfirmation && (
                <label className={styles.accept}>
                  <input
                    type="checkbox"
                    checked={acceptedImpact}
                    onChange={(e) => setAcceptedImpact(e.target.checked)}
                  />
                  Swap at this price anyway
                </label>
              )}
            </div>
          )}
        </div>
      )}

      <PrivyWeb3Button
        v5
        noGradient
        noPadding
        signInLabel="Sign in to buy MOONEY"
        className={styles.action}
        label={
          isGeneratingRoute
            ? 'Finding Route...'
            : !amount || parseFloat(amount) === 0
            ? 'Enter Amount'
            : isOverBalance
            ? `Not Enough ${CHAIN_TOKEN_NAMES[chainSlug] ?? 'ETH'}`
            : !hasValidRoute
            ? 'No Route Available'
            : needsConfirmation && !acceptedImpact
            ? 'Accept the Price to Swap'
            : 'Swap'
        }
        action={async () => {
          const numAmount = parseFloat(amount) || 0
          if (numAmount === 0) return toast.error('Please enter an amount greater than zero to swap.')
          if (!route) return toast.error('No swap route available for this pair. Try a different amount.')

          // check native balance (skip while still loading)
          if (nativeBalance !== undefined && numAmount > +nativeBalance) {
            return toast.error('Insufficient balance — you don\'t have enough ETH to complete this swap.')
          }

          try {
            await swap(amount, route.pool, route.amountOut)
            toast.success('Swap completed! MOONEY incoming.')
            fireMooneyConfetti()
          } catch (error) {
            console.error('Swap error:', error)
            toast.error('Swap failed — transaction rejected or price slipped.')
          }
        }}
        isDisabled={
          isGeneratingRoute ||
          !amount ||
          parseFloat(amount) === 0 ||
          isOverBalance ||
          !hasValidRoute ||
          (needsConfirmation && !acceptedImpact)
        }
      />

      <p className={styles.footnote}>Powered by Uniswap</p>
    </div>
  )
}
