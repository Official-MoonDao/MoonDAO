import { ethers } from 'ethers'
import { useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { getContract, prepareContractCall, sendAndConfirmTransaction } from 'thirdweb'
import { walletErrorMessage } from '@/lib/deprize/walletError'
import type { Chain } from '@/lib/rpc/chains'
import { useGasPrice } from '@/lib/rpc/useGasPrice'
import { assertTxSucceeded } from '@/lib/thirdweb/assertTxSucceeded'
import { getChainSlug } from '@/lib/thirdweb/chain'
import client from '@/lib/thirdweb/client'
import { useWalletTokens } from '@/lib/tokens/hooks/useWalletTokens'
import { maxSendAmount, sendReserveWei } from '@/lib/tokens/maxSend'
import { selectedNativeToken } from '@/lib/tokens/nativeTokenSymbols'
import { formatBalance, networkName, shortAddress } from '@/lib/wallet/walletDisplay'
import SiteDialog from '../layout/SiteDialog'
import NetworkSelect from './NetworkSelect'
import home from '../home/citizen/CitizenHome.module.css'
import form from '../layout/Form.module.css'
import styles from './Wallet.module.css'

const formatReserve = (amount: number) =>
  amount.toLocaleString(undefined, { maximumSignificantDigits: 2 })

type SendModalProps = {
  account: any
  selectedChain: Chain
  setEnabled: (enabled: boolean) => void
  /** What the wallet holds on the network it is on. Undefined while it hasn't answered. */
  nativeBalance?: number
  /** The network `nativeBalance` is for. */
  walletChain?: Chain
}

export default function SendModal({
  account,
  selectedChain,
  setEnabled,
  nativeBalance,
  walletChain,
}: SendModalProps) {
  const [to, setTo] = useState<string>('')
  const [amount, setAmount] = useState<string>('')
  const [selectedToken, setSelectedToken] = useState<string>('native')
  const [isLoading, setIsLoading] = useState(false)
  const [problem, setProblem] = useState<{ field: 'to' | 'amount'; text: string } | null>(null)
  const toField = useRef<HTMLInputElement>(null)
  const amountField = useRef<HTMLInputElement>(null)

  // Picked here, so sending on one network doesn't move the rest of the site to it.
  const [sendModalChain, setSendModalChain] = useState(selectedChain)

  const sendModalChainSlug = getChainSlug(sendModalChain)

  // Fetch tokens for the selected network in SendModal
  const {
    tokens: modalTokens,
    loading: modalTokensLoading,
    error: modalTokensError,
    refetch: refetchModalTokens,
  } = useWalletTokens(account?.address, sendModalChainSlug)

  // Get native balance for selected network
  const modalNativeBalance = sendModalChain.id === selectedChain.id ? nativeBalance : 0
  const { maxFeePerGas, isLoading: gasPriceLoading } = useGasPrice(sendModalChain)

  // Create a combined list of native + ERC-20 tokens
  const allTokens = useMemo(() => {
    const nativeToken = {
      TokenAddress: 'native',
      TokenSymbol: selectedNativeToken[sendModalChainSlug] ?? 'ETH',
      TokenName: 'Native Token',
      // In wei like the tokens below, or a balance of exactly 2 ETH reads as 2 wei.
      TokenBalance: ethers.utils.parseEther(Number(modalNativeBalance || 0).toFixed(7)).toString(),
      TokenDivisor: '18',
    }

    // Convert walletTokens format to SendModal format
    const formattedTokens = Array.isArray(modalTokens)
      ? modalTokens.map((token) => ({
          TokenAddress: token.contractAddress,
          TokenSymbol: token.symbol,
          TokenName: token.name,
          TokenBalance: token.balance, // This is already the raw balance from API
          TokenDivisor: token.decimals.toString(),
        }))
      : []

    return [nativeToken, ...formattedTokens]
  }, [modalTokens, modalNativeBalance, sendModalChainSlug])

  // Reset selected token when network changes
  useEffect(() => {
    setSelectedToken('native')
    setAmount('')
    setProblem(null)
  }, [sendModalChain.id])

  // Get the currently selected token data
  const selectedTokenData = useMemo(() => {
    return allTokens.find(
      (token) =>
        token.TokenAddress === selectedToken ||
        (selectedToken === 'native' && token.TokenAddress === 'native')
    )
  }, [selectedToken, allTokens])

  // Calculate formatted balance for display
  // Get the formatted balance for display
  const formattedBalance = useMemo(() => {
    if (!selectedTokenData) return 0
    const balance = selectedTokenData.TokenBalance
    const decimals = parseInt(selectedTokenData.TokenDivisor)

    try {
      return Number(ethers.utils.formatUnits(balance, decimals))
    } catch (error) {
      console.error('Error formatting balance:', error, balance)
      return 0
    }
  }, [selectedTokenData])

  const isNative = selectedToken === 'native'
  // While it loads, `maxFeePerGas` can still be the last network's.
  const reserveWei = isNative
    ? sendReserveWei(sendModalChain.id, gasPriceLoading ? undefined : maxFeePerGas)
    : 0n
  const reserveEth = Number(reserveWei) / 1e18

  // What the Max button fills in
  const maxAmount = useMemo(() => {
    if (!selectedTokenData) return '0'
    try {
      return maxSendAmount(
        BigInt(selectedTokenData.TokenBalance),
        parseInt(selectedTokenData.TokenDivisor),
        reserveWei
      )
    } catch (error) {
      console.error('Error working out the most that can be sent:', error)
      return '0'
    }
  }, [selectedTokenData, reserveWei])

  const nativeSymbol = selectedNativeToken[sendModalChainSlug] ?? 'ETH'
  const networkLabel = networkName(sendModalChain)
  // On a network the site isn't set to, and before the wallet answers, the balance above is 0,
  // which blocks sending. When the wallet is on another network than the site, it is that
  // network's balance. None of these is what the person has here, so say why instead.
  const nativeKnown =
    nativeBalance !== undefined &&
    sendModalChain.id === selectedChain.id &&
    walletChain?.id === sendModalChain.id
  const balanceKnown = !isNative || nativeKnown
  const symbol = selectedTokenData?.TokenSymbol ?? nativeSymbol
  const amountSent = Number(amount) > 0 ? `${amount} ${symbol}` : null

  /** Says it under the field, and puts the cursor there. */
  const point = (field: 'to' | 'amount', text: string) => {
    setProblem({ field, text })
    const input = field === 'to' ? toField : amountField
    input.current?.focus()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setProblem(null)

    try {
      if (!to || !amount) {
        return to
          ? point('amount', 'Enter an amount.')
          : point('to', 'Enter the address to send to.')
      } else if (to.length !== 42 || !to.startsWith('0x')) {
        return point(
          'to',
          'That is not a wallet address. It should start with 0x and have 42 characters.'
        )
      } else if (Number(amount) <= 0) {
        return point('amount', 'Enter an amount above 0.')
      }

      if (!selectedTokenData) {
        return toast.error('Choose what to send.')
      }

      // The wallet sends native coins on the network it is on, whatever is chosen here.
      if (selectedToken === 'native' && !nativeKnown) {
        return point(
          'amount',
          walletChain && walletChain.id !== sendModalChain.id
            ? `Your wallet is on ${networkName(
                walletChain
              )}, not ${networkLabel}, so nothing was sent.`
            : `We don’t know your ${symbol} balance on ${networkLabel}, so nothing was sent.`
        )
      }

      const numAmount = Number(amount)
      if (numAmount > formattedBalance) {
        return point(
          'amount',
          `That is more than you have, which is about ${formatBalance(formattedBalance)} ${symbol}.`
        )
      }

      const decimals = parseInt(selectedTokenData.TokenDivisor)
      let formattedAmount
      try {
        formattedAmount = ethers.utils.parseUnits(amount.toString(), decimals)
      } catch {
        return point('amount', `Enter a number with ${decimals} decimal places at most.`)
      }

      let receipt
      if (selectedToken === 'native') {
        // Send native token (ETH, MATIC, etc.)
        receipt = await account?.sendTransaction({
          to,
          value: BigInt(formattedAmount.toString()),
        })
      } else {
        // Send ERC-20 token using generic contract interface
        const contract = getContract({
          client,
          address: selectedTokenData.TokenAddress,
          chain: sendModalChain,
          abi: [
            {
              name: 'transfer',
              type: 'function',
              stateMutability: 'nonpayable',
              inputs: [
                { name: 'to', type: 'address' },
                { name: 'amount', type: 'uint256' },
              ],
              outputs: [{ name: '', type: 'bool' }],
            },
          ],
        })

        const transaction = prepareContractCall({
          contract,
          method: 'transfer',
          params: [to, BigInt(formattedAmount.toString())],
        })

        receipt = await sendAndConfirmTransaction({
          transaction,
          account,
        })
        assertTxSucceeded(receipt)
      }

      if (receipt) {
        toast.success(`${amount} ${symbol} sent.`)
        setTo('')
        setAmount('')
        setEnabled(false)
      }
    } catch (err: any) {
      console.error('Transaction error:', err)
      toast.error(
        walletErrorMessage(
          err,
          'That did not go through. Check your wallet’s activity before you try again.'
        )
      )
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <SiteDialog
      id="send-modal-backdrop"
      title="Send"
      onClose={() => setEnabled(false)}
      footer={
        <button
          type="submit"
          form="send-form"
          className={`${home.button} w-full disabled:cursor-not-allowed disabled:opacity-50`}
          disabled={isLoading || !to || !amount || Number(amount) <= 0}
        >
          {isLoading ? 'Sending…' : amountSent ? `Send ${amountSent}` : 'Send'}
        </button>
      }
    >
      <form id="send-form" onSubmit={handleSubmit} className={form.form}>
        <NetworkSelect
          id="send-network"
          label="Network"
          value={sendModalChain}
          onChange={setSendModalChain}
        />

        <div>
          <label htmlFor="send-token" className={form.label}>
            What to send
          </label>
          <select
            id="send-token"
            className={form.field}
            value={selectedToken}
            onChange={({ target }) => setSelectedToken(target.value)}
          >
            {allTokens.map((token) => (
              <option key={token.TokenAddress} value={token.TokenAddress}>
                {token.TokenSymbol}
                {token.TokenAddress !== 'native' && ` (${shortAddress(token.TokenAddress)})`}
              </option>
            ))}
          </select>
          {modalTokensLoading && (
            <p className={form.hint}>Loading your other tokens on {networkLabel}…</p>
          )}
          {modalTokensError && (
            <p className={form.hint} role="status">
              Could not load your other tokens on {networkLabel}.{' '}
              <button
                type="button"
                className={form.quiet}
                onClick={() => void refetchModalTokens().catch(() => {})}
              >
                Try again
              </button>
            </p>
          )}
          {!balanceKnown && (
            <p className={form.hint} role="status">
              {nativeBalance === undefined
                ? `We haven’t been able to read your ${nativeSymbol} balance yet, so you can’t send it.`
                : sendModalChain.id !== selectedChain.id
                ? `To send ${nativeSymbol} on ${networkLabel}, close this and choose ${networkLabel} in the wallet menu first.`
                : `Your wallet is on ${
                    walletChain ? networkName(walletChain) : 'another network'
                  }, not ${networkLabel}. Close this and switch your wallet to ${networkLabel} before you send ${nativeSymbol}.`}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="send-to" className={form.label}>
            Send to
          </label>
          <input
            ref={toField}
            id="send-to"
            type="text"
            className={form.field}
            value={to}
            onChange={(e) => {
              setTo(e.target.value)
              setProblem(null)
            }}
            placeholder="0x…"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={problem?.field === 'to'}
            aria-describedby={problem?.field === 'to' ? 'send-to-error' : 'send-to-hint'}
          />
          {problem?.field === 'to' && (
            <p id="send-to-error" className={form.error} role="alert">
              {problem.text}
            </p>
          )}
          <p id="send-to-hint" className={form.hint}>
            The wallet address, on {networkLabel}. Sending can’t be undone.
          </p>
        </div>

        <div>
          <label htmlFor="send-amount" className={form.label}>
            Amount <span>({symbol})</span>
          </label>
          <div className={styles.amountField}>
            <input
              ref={amountField}
              id="send-amount"
              type="number"
              inputMode="decimal"
              className={form.field}
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value)
                setProblem(null)
              }}
              placeholder="0"
              step="any"
              min="0"
              aria-invalid={problem?.field === 'amount'}
              aria-describedby={
                problem?.field === 'amount'
                  ? 'send-amount-error'
                  : balanceKnown
                  ? 'send-available'
                  : undefined
              }
            />
            {balanceKnown && (
              <button
                type="button"
                className={form.small}
                disabled={maxAmount === '0'}
                onClick={() => {
                  setAmount(maxAmount)
                  setProblem(null)
                }}
              >
                Max
              </button>
            )}
          </div>
          {problem?.field === 'amount' && (
            <p id="send-amount-error" className={form.error} role="alert">
              {problem.text}
            </p>
          )}
          {balanceKnown && (
            <p id="send-available" className={form.hint}>
              You have {formatBalance(formattedBalance)} {symbol}.
              {isNative &&
                formattedBalance > 0 &&
                (maxAmount === '0'
                  ? ` That may only cover the network fee, so keep about ${formatReserve(
                      reserveEth
                    )} ${symbol} for it.`
                  : ` Max leaves about ${formatReserve(
                      reserveEth
                    )} ${symbol} for the network fee.`)}
            </p>
          )}
        </div>
      </form>
    </SiteDialog>
  )
}
