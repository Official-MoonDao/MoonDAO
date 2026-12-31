import { FEE_HOOK_ADDRESSES } from 'const/config'
import { useEffect, useState, useCallback, useContext } from 'react'
import toast from 'react-hot-toast'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import { useUniswapV4 } from '@/lib/uniswap/hooks/useUniswapV4'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import home from '../home/citizen/CitizenHome.module.css'
import mission from '../mission/Mission.module.css'

export default function MissionTokenSwapV4({ token }: { token: any }) {
  const { selectedChain } = useContext(ChainContextV5)
  const chainSlug = getChainSlug(selectedChain)
  const [usdInput, setUsdInput] = useState('')
  const [amountIn, setAmountIn] = useState('')
  const [amountOut, setAmountOut] = useState<string>()
  const tickSpacing = 100
  const { quote, swap } = useUniswapV4(
    token.tokenAddress,
    token.tokenDecimals,
    tickSpacing,
    FEE_HOOK_ADDRESSES[chainSlug]
  )
  const { data: ethUsdPrice } = useETHPrice(1, 'ETH_TO_USD')

  const formatWithCommas = useCallback((value: string) => {
    if (!value) return ''
    const numericValue = value.replace(/,/g, '')
    const num = parseFloat(numericValue)
    if (isNaN(num)) return value
    return num.toLocaleString('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })
  }, [])

  // Format input with commas in real-time
  const formatInputWithCommas = useCallback((value: string) => {
    if (!value) return ''
    const numericValue = value.replace(/,/g, '')

    // Handle case where user is typing a decimal point at the end
    if (numericValue.endsWith('.')) {
      const integerPart = numericValue.slice(0, -1)
      const formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
      return `${formattedInteger}.`
    }

    // Split by decimal point
    const parts = numericValue.split('.')
    const integerPart = parts[0]
    const decimalPart = parts[1] || ''

    // Add commas to integer part
    const formattedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',')

    // Combine with decimal part
    return decimalPart ? `${formattedInteger}.${decimalPart}` : formattedInteger
  }, [])

  const formattedUsdInput = formatWithCommas(usdInput)

  const calculateEthAmount = useCallback(() => {
    const numericValue = usdInput.replace(/,/g, '')
    if (!numericValue || !ethUsdPrice || isNaN(Number(numericValue))) return '0.0000'
    const ethAmount = (Number(numericValue) / ethUsdPrice).toFixed(6)
    return parseFloat(ethAmount).toLocaleString('en-US', {
      minimumFractionDigits: 4,
      maximumFractionDigits: 4,
    })
  }, [usdInput, ethUsdPrice])

  const handleUsdInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      let inputValue = e.target.value

      // Allow numbers, decimal point, and commas
      inputValue = inputValue.replace(/[^0-9.,]/g, '')

      // Replace commas with empty string for processing
      const numericValue = inputValue.replace(/,/g, '')

      // Check if it's a valid decimal number with max 2 decimal places
      const decimalParts = numericValue.split('.')
      if (decimalParts.length > 2) {
        // More than one decimal point, keep only the first part
        inputValue = decimalParts[0] + '.' + decimalParts.slice(1).join('')
      } else if (decimalParts.length === 2 && decimalParts[1].length > 2) {
        // More than 2 decimal places, truncate to 2
        inputValue = decimalParts[0] + '.' + decimalParts[1].substring(0, 2)
      }

      // Limit to max 7 digits before decimal
      const finalNumericValue = inputValue.replace(/,/g, '')
      const parts = finalNumericValue.split('.')
      if (parts[0].length > 7) return

      // Format with commas for display
      const formattedValue = formatInputWithCommas(inputValue)
      setUsdInput(formattedValue)

      if (finalNumericValue === '' || !ethUsdPrice) {
        setAmountIn('')
        return
      }
      setAmountIn((Number(finalNumericValue) / ethUsdPrice).toFixed(6))
    },
    [ethUsdPrice, formatInputWithCommas]
  )

  useEffect(() => {
    async function fetchQuote() {
      if (!amountIn) return
      try {
        const out = await quote(amountIn)
        setAmountOut(out)
      } catch (err) {
        console.error(err)
        setAmountOut(undefined)
      }
    }
    fetchQuote()
  }, [amountIn, quote])

  const received = amountOut && parseFloat(amountOut) && amountIn ? parseFloat(amountOut) : 0

  return (
    <div className={mission.form}>
      <h2 className={mission.label}>Buy ${token?.tokenSymbol}</h2>
      <div className={mission.amountBox}>
        <label htmlFor="usd-swap-input" className={mission.amountRow}>
          <span aria-hidden>$</span>
          <input
            id="usd-swap-input"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            aria-label="Amount to pay in USD"
            value={usdInput}
            onChange={handleUsdInputChange}
            placeholder="0"
            maxLength={15}
          />
          <span className={mission.unit}>USD</span>
        </label>
        <p className={mission.conversion}>You pay {calculateEthAmount()} ETH</p>
      </div>

      <p className={`${mission.receive} ${mission.line}`}>
        <span>You receive</span>
        <span className={mission.output}>
          {received ? received.toLocaleString('en-US', { maximumSignificantDigits: 3 }) : '0'} $
          {token?.tokenSymbol}
        </span>
      </p>

      <PrivyWeb3Button
        noGradient
        noPadding
        className={`${home.button} ${mission.action}`}
        label={`Get $${token?.tokenSymbol}`}
        action={async () => {
          const numericValue = usdInput.replace(/,/g, '')
          if (!amountIn || !numericValue || parseFloat(numericValue) <= 0)
            return toast.error('Please enter a valid amount to swap.')
          try {
            await swap(amountIn, '0')
            toast.success(`Successfully swapped for $${token?.tokenSymbol} tokens!`)
          } catch (err) {
            console.error(err)
            toast.error('Swap transaction failed. Please check your balance and try again.')
          }
        }}
      />
    </div>
  )
}
