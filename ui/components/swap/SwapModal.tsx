import { ArrowsUpDownIcon } from '@heroicons/react/24/outline'
import Image from 'next/image'
import { useContext, useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { usePrivySwap } from '@/lib/privy/hooks/usePrivySwap'
import {
  ARBITRUM_CHAIN_ID,
  baseUnitsToHumanAmount,
  DEFAULT_SLIPPAGE_BPS,
  getDefaultSwapTokens,
  getSwapToken,
  SwapTokenKey,
} from '@/lib/privy/swapTokens'
import { arbitrum } from '@/lib/rpc/chains'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import { useActiveAccount } from '@/lib/wallet/hooks'
import home from '@/components/home/citizen/CitizenHome.module.css'
import form from '@/components/layout/Form.module.css'
import SiteDialog from '@/components/layout/SiteDialog'
import trade from '@/components/mooney/MooneyTrade.module.css'
import styles from './SwapModal.module.css'

type SwapModalProps = {
  enabled: boolean
  setEnabled: (enabled: boolean) => void
  onSuccess?: () => void
  /** Prefill the pair and amount each time the modal opens. */
  initialFromToken?: SwapTokenKey
  initialToToken?: SwapTokenKey
  initialAmount?: string
  title?: string
  /** Short line under the header, e.g. why the user is swapping. */
  description?: string
}

const LOST_CONNECTION = /failed to fetch|load failed|network ?error|network connection/i

type TokenPickProps = {
  label: string
  value: SwapTokenKey
  disabled: boolean
  onChange: (key: SwapTokenKey) => void
}

function TokenPick({ label, value, disabled, onChange }: TokenPickProps) {
  const token = getSwapToken(value)
  const shown = getDefaultSwapTokens()
  // A caller can start with a coin that isn't offered by default.
  const tokens = shown.some(({ key }) => key === value) ? shown : [token, ...shown]
  return (
    <span className={styles.pick}>
      <Image src={token.icon} width={22} height={22} alt="" />
      <select
        className={form.field}
        aria-label={label}
        value={value}
        disabled={disabled}
        onChange={({ target }) => onChange(target.value as SwapTokenKey)}
      >
        {tokens.map(({ key, symbol }) => (
          <option key={key} value={key}>
            {symbol}
          </option>
        ))}
      </select>
    </span>
  )
}

export default function SwapModal({
  enabled,
  setEnabled,
  onSuccess,
  initialFromToken = 'ETH',
  initialToToken = 'USDC',
  initialAmount = '',
  title = 'Swap tokens',
  description,
}: SwapModalProps) {
  const account = useActiveAccount()
  const address = account?.address
  const { selectedChain, setSelectedChain }: any = useContext(ChainContextV5)
  const isArbitrum = selectedChain?.id === ARBITRUM_CHAIN_ID

  const [fromKey, setFromKey] = useState<SwapTokenKey>(initialFromToken)
  const [toKey, setToKey] = useState<SwapTokenKey>(initialToToken)
  const [amount, setAmount] = useState(initialAmount)
  const [slippageBps, setSlippageBps] = useState(DEFAULT_SLIPPAGE_BPS)
  const [showAdvanced, setShowAdvanced] = useState(false)

  const { phase, quote, error, failureReason, fetchQuote, executeSwap, reset } = usePrivySwap()

  const fromToken = getSwapToken(fromKey)
  const toToken = getSwapToken(toKey)

  // Re-apply the prefill whenever the modal opens, so a caller can open it
  // with a fresh amount (e.g. the renewal shortfall) each time.
  useEffect(() => {
    if (!enabled) return
    // A caller may have closed the modal without going through handleClose,
    // so clear any finished swap from last time.
    reset()
    setFromKey(initialFromToken)
    setToKey(initialToToken)
    setAmount(initialAmount)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled])

  // Fire onSuccess once per completed swap. Callers often pass an inline
  // function, so depending on its identity would re-run this on every render.
  const onSuccessRef = useRef(onSuccess)
  onSuccessRef.current = onSuccess
  useEffect(() => {
    if (phase === 'succeeded') {
      toast.success('Swap complete.')
      onSuccessRef.current?.()
    }
  }, [phase])

  // With the pop-up closed there is no other place to say that a swap failed.
  useEffect(() => {
    if (!enabled && (phase === 'error' || phase === 'rejected' || phase === 'failed')) {
      toast.error(failureReason || error || 'Your swap did not go through.')
    }
  }, [enabled, phase, failureReason, error])

  const handleClose = () => {
    reset()
    setAmount('')
    setEnabled(false)
  }

  const swapDirection = () => {
    setFromKey(toKey)
    setToKey(fromKey)
    if (phase !== 'idle') reset()
  }

  const selectToken = (side: 'from' | 'to', key: SwapTokenKey) => {
    if (side === 'from') {
      if (key === toKey) setToKey(fromKey)
      setFromKey(key)
    } else {
      if (key === fromKey) setFromKey(toKey)
      setToKey(key)
    }
    if (phase !== 'idle') reset()
  }

  const handleReview = async () => {
    if (!address) {
      toast.error('Connect a wallet first.')
      return
    }
    if (!amount || Number(amount) <= 0) {
      toast.error('Enter an amount to swap.')
      return
    }
    await fetchQuote({
      address,
      fromToken: fromKey,
      toToken: toKey,
      amount,
      chainId: ARBITRUM_CHAIN_ID,
    })
  }

  const handleConfirm = async () => {
    if (!address) return
    await executeSwap({
      address,
      fromToken: fromKey,
      toToken: toKey,
      amount,
      chainId: ARBITRUM_CHAIN_ID,
      slippageBps,
    })
  }

  const estOutputDisplay =
    quote?.estOutputAmount != null
      ? baseUnitsToHumanAmount(quote.estOutputAmount, toToken.decimals, 6)
      : null
  const minOutputDisplay =
    quote?.minimumOutputAmount != null
      ? baseUnitsToHumanAmount(quote.minimumOutputAmount, toToken.decimals, 6)
      : null

  const isBusy = phase === 'quoting' || phase === 'executing' || phase === 'pending'
  const isSending = phase === 'executing' || phase === 'pending'

  // A price is only on screen here when the swap itself was sent.
  const errorText =
    error && LOST_CONNECTION.test(error)
      ? quote
        ? 'We lost the connection, so we don’t know if your swap went through. Check your balance before you try again.'
        : 'Could not get a price. Check your connection and try again.'
      : error

  if (!enabled) return null

  if (!isArbitrum) {
    return (
      <SiteDialog
        id="swap-modal"
        title={title}
        intro={description}
        onClose={handleClose}
        footer={
          <button
            type="button"
            className={`${home.button} w-full`}
            onClick={() => setSelectedChain(arbitrum)}
          >
            Switch to Arbitrum
          </button>
        }
      >
        <p className={form.notice}>Swaps work on the Arbitrum network only.</p>
      </SiteDialog>
    )
  }

  if (phase === 'succeeded') {
    return (
      <SiteDialog
        id="swap-modal"
        title="Swap complete"
        onClose={handleClose}
        footer={
          <button type="button" className={`${home.button} w-full`} onClick={handleClose}>
            Done
          </button>
        }
      >
        <p className={form.notice} data-tone="good" role="status">
          Your new balance may take a moment to show.
        </p>
      </SiteDialog>
    )
  }

  if (phase === 'failed' || phase === 'rejected') {
    return (
      <SiteDialog
        id="swap-modal"
        title={phase === 'rejected' ? 'Swap rejected' : 'Swap failed'}
        onClose={handleClose}
        footer={
          <button type="button" className={`${home.button} w-full`} onClick={reset}>
            Try again
          </button>
        }
      >
        <p className={form.notice} data-tone="bad" role="alert">
          {failureReason || error || 'The swap did not go through.'}
        </p>
      </SiteDialog>
    )
  }

  return (
    <SiteDialog
      id="swap-modal"
      title={title}
      intro={description}
      onClose={handleClose}
      footer={
        isSending ? (
          // The hook stops asking after three minutes and says so. The swap may still go through.
          <p className={form.notice} data-tone={error ? 'warn' : undefined} role="status">
            {error ||
              (phase === 'executing'
                ? 'Sending your swap…'
                : 'Waiting for the network to confirm…')}
          </p>
        ) : phase === 'quoted' ? (
          <button type="button" className={`${home.button} w-full`} onClick={handleConfirm}>
            Swap {amount} {fromToken.symbol} for {toToken.symbol}
          </button>
        ) : (
          <button
            type="button"
            className={`${home.button} w-full disabled:cursor-not-allowed disabled:opacity-50`}
            onClick={handleReview}
            disabled={isBusy || !amount}
          >
            {phase === 'quoting' ? 'Getting a price…' : 'See the price'}
          </button>
        )
      }
    >
      <div className={styles.swap}>
        <div className={trade.leg}>
          <div className={trade.legHead}>
            <label htmlFor="swap-amount" className={trade.label}>
              You swap
            </label>
            <TokenPick
              label="Coin to swap"
              value={fromKey}
              disabled={isBusy}
              onChange={(key) => selectToken('from', key)}
            />
          </div>
          <div className={trade.amount}>
            <input
              id="swap-amount"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              value={amount}
              disabled={isBusy}
              onChange={(e) => {
                const v = e.target.value
                if (v === '' || /^\d*\.?\d*$/.test(v)) {
                  setAmount(v)
                  if (phase === 'quoted' || phase === 'error') reset()
                }
              }}
            />
          </div>
        </div>

        <button
          type="button"
          className={styles.flip}
          onClick={swapDirection}
          disabled={isBusy}
          aria-label={`Swap ${toToken.symbol} for ${fromToken.symbol} instead`}
        >
          <ArrowsUpDownIcon width={20} height={20} strokeWidth={2} aria-hidden />
        </button>

        <div className={trade.leg}>
          <div className={trade.legHead}>
            <p className={trade.label}>You receive, about</p>
            <TokenPick
              label="Coin to receive"
              value={toKey}
              disabled={isBusy}
              onChange={(key) => selectToken('to', key)}
            />
          </div>
          <p className={trade.amount}>
            {estOutputDisplay ?? (
              <span className={trade.calculating}>
                {phase === 'quoting'
                  ? 'Getting a price…'
                  : quote
                  ? 'No estimate given'
                  : 'No price yet'}
              </span>
            )}
          </p>
        </div>

        {phase === 'error' && errorText && (
          <p className={form.notice} data-tone="bad" role="alert">
            {errorText}
          </p>
        )}

        {quote && (phase === 'quoted' || isSending) && (
          <dl className={form.facts}>
            <div>
              <dt>You receive at least</dt>
              <dd>{minOutputDisplay ? `${minOutputDisplay} ${toToken.symbol}` : 'Not given'}</dd>
            </div>
            <div>
              <dt>Slippage limit</dt>
              <dd>{(slippageBps / 100).toFixed(2)}%</dd>
            </div>
            {quote.gasEstimate && (
              <div>
                <dt>Network fee</dt>
                <dd>Paid by MoonDAO</dd>
              </div>
            )}
          </dl>
        )}

        <button
          type="button"
          className={`${form.quiet} justify-self-start`}
          aria-expanded={showAdvanced}
          onClick={() => setShowAdvanced((s) => !s)}
        >
          {showAdvanced ? 'Hide the slippage limit' : 'Change the slippage limit'}
        </button>
        {showAdvanced && (
          <div>
            <label htmlFor="swap-slippage" className={form.label}>
              Slippage limit <span>(in hundredths of a percent)</span>
            </label>
            <input
              id="swap-slippage"
              type="number"
              inputMode="numeric"
              className={form.field}
              min={0}
              max={10000}
              value={slippageBps}
              disabled={isBusy}
              aria-describedby="swap-slippage-hint"
              onChange={(e) => {
                const v = Math.round(Number(e.target.value))
                if (!Number.isNaN(v)) setSlippageBps(Math.min(10000, Math.max(0, v)))
              }}
            />
            <p id="swap-slippage-hint" className={form.hint}>
              {slippageBps} means {(slippageBps / 100).toFixed(2)}%. If the price moves against you
              by more than that, the swap doesn’t go through.
            </p>
          </div>
        )}
      </div>
    </SiteDialog>
  )
}
