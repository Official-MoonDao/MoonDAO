import { CHAIN_TOKEN_NAMES, MOONEY_ADDRESSES, FEE_HOOK_ADDRESSES, TICK_SPACING } from 'const/config'
import confetti from 'canvas-confetti'
import Image from 'next/image'
import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { useUniswapV4 } from '../../lib/uniswap/hooks/useUniswapV4'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { useNativeBalance } from '@/lib/thirdweb/hooks/useNativeBalance'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import { useGasPrice } from '@/lib/rpc/useGasPrice'
import { useActiveAccount } from '@/lib/wallet/hooks'
import GasIcon from '../assets/GasIcon'
import Input from '../layout/Input'
import styles from '../mooney/MooneyTrade.module.css'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import NetworkSelector from '@/components/thirdweb/NetworkSelector'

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
  const [output, setOutput] = useState<string>('0')
  const [isGeneratingRoute, setIsGeneratingRoute] = useState(false)
  const [estimatedGasUsedUSD, setEstimatedGasUsedUSD] = useState<any>(0)
  const [priceImpact, setPriceImpact] = useState<number | null>(null)
  const [hasValidRoute, setHasValidRoute] = useState(false)

  const mooneyAddress = MOONEY_ADDRESSES[chainSlug]
  const { quote, swap, estimateGas } = useUniswapV4(
    mooneyAddress,
    18,
    TICK_SPACING,
    FEE_HOOK_ADDRESSES[chainSlug]
  )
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

  useEffect(() => {
    const numAmount = parseFloat(amount) || 0
    const overBalance = nativeBalance !== undefined && numAmount > nativeBalance
    if (numAmount > 0 && mooneyAddress && !overBalance) {
      setIsGeneratingRoute(true)
      quote(amount)
        .then(async (quotedAmount) => {
          setOutput(quotedAmount)
          const validRoute = parseFloat(quotedAmount) > 0
          setHasValidRoute(validRoute)

          if (validRoute) {
            try {
              const spotQuoteAmount = await quote('0.0001')
              const spotOutput = parseFloat(spotQuoteAmount) || 0
              const actualOutput = parseFloat(quotedAmount) || 0
              const numAmount = parseFloat(amount) || 0
              if (spotOutput > 0 && numAmount > 0) {
                const spotPrice = spotOutput / 0.0001
                const expectedOutput = numAmount * spotPrice
                if (expectedOutput > 0) {
                  const impact = (1 - actualOutput / expectedOutput) * 100
                  setPriceImpact(Math.max(0, impact))
                } else {
                  setPriceImpact(null)
                }
              } else {
                setPriceImpact(null)
              }
            } catch {
              setPriceImpact(null)
            }
          } else {
            setPriceImpact(null)
          }

          if (validRoute && effectiveGasPrice && ethPrice) {
            setEstimatedGasUsedUSD('...')
            try {
              const minOut = (parseFloat(quotedAmount) * 0.95).toString()
              let gasEstimate: bigint
              try {
                gasEstimate = await estimateGas(amount, minOut)
              } catch (estErr) {
                console.warn('Gas API estimate failed, using fallback:', estErr)
                gasEstimate = BigInt(200000)
              }
              const gasWithBuffer = (gasEstimate * BigInt(120)) / BigInt(100)
              const gasCostWei = gasWithBuffer * effectiveGasPrice
              const gasCostEth = Number(gasCostWei) / 1e18
              const gasCostUsd = gasCostEth * ethPrice
              setEstimatedGasUsedUSD(gasCostUsd.toFixed(2))
            } catch (err) {
              console.error('Gas estimation error:', err)
              setEstimatedGasUsedUSD('—')
            }
          } else if (validRoute && (!effectiveGasPrice || !ethPrice)) {
            setEstimatedGasUsedUSD('...')
          } else {
            setEstimatedGasUsedUSD('0.00')
          }
          setIsGeneratingRoute(false)
        })
        .catch((error) => {
          console.error('Quote error:', error)
          setOutput('0')
          setHasValidRoute(false)
          setEstimatedGasUsedUSD('0.00')
          setPriceImpact(null)
          setIsGeneratingRoute(false)
        })
    } else {
      setOutput('0')
      setHasValidRoute(false)
      setEstimatedGasUsedUSD('0.00')
      setPriceImpact(null)
    }
  }, [amount, nativeBalance, mooneyAddress, quote, estimateGas, effectiveGasPrice, ethPrice])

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
                  priceImpact !== null && priceImpact > 5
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

          {(selectedChain.slug === 'arbitrum' || selectedChain.slug === 'base') && (
            <div className={styles.notice}>
              <p className={styles.noticeTitle}>
                <span className={styles.dot} />
                Low liquidity
              </p>
              <p>Limited liquidity may affect swap output on {selectedChain.name}.</p>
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
            : 'Swap'
        }
        action={async () => {
          const numAmount = parseFloat(amount) || 0
          if (numAmount === 0) return toast.error('Please enter an amount greater than zero to swap.')
          if (!hasValidRoute) return toast.error('No swap route available for this pair. Try a different amount.')

          // check native balance (skip while still loading)
          if (nativeBalance !== undefined && numAmount > +nativeBalance) {
            return toast.error('Insufficient balance — you don\'t have enough ETH to complete this swap.')
          }

          try {
            const minOut = (parseFloat(output) * 0.95).toString() // 5% slippage
            await swap(amount, minOut)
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
          !hasValidRoute
        }
      />

      <p className={styles.footnote}>Powered by Uniswap v4</p>
    </div>
  )
}
