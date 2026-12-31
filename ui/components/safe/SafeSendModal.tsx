import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { useSafeBalances } from '@/lib/nance/SafeHooks'
import { formatTokenAmount } from '@/lib/safe/safeTransactionActions'
import { createdText, safeErrorText } from '@/lib/safe/transactionSummary'
import { SafeData } from '@/lib/safe/useSafe'
import useNetworkMismatch from '@/lib/thirdweb/hooks/useNetworkMismatch'
import { formatUnits } from 'ethers/lib/utils'
import SiteDialog from '../layout/SiteDialog'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import SafeAddress, { shortAddress } from './SafeAddress'
import SafeNetworkMismatch from './SafeNetworkMismatch'
import form from '../layout/Form.module.css'
import styles from './Safe.module.css'

type SafeModalProps = {
  safeData: SafeData
  safeAddress: string
  setEnabled: (enabled: boolean) => void
}

type SafeBalanceUsdResponse = {
  tokenAddress: string | null
  token: {
    symbol: string
    decimals: number
  } | null
  balance: string
}

export default function SafeSendModal({ safeData, safeAddress, setEnabled }: SafeModalProps) {
  const [amount, setAmount] = useState('')
  const [to, setTo] = useState('')
  const [leftAddress, setLeftAddress] = useState(false)
  const [selectedToken, setSelectedToken] = useState<string>('native')
  const isNetworkMismatch = useNetworkMismatch()

  const { data: safeBalances, isLoading } = useSafeBalances(
    safeAddress,
    !!safeAddress,
    process.env.NEXT_PUBLIC_CHAIN === 'mainnet' ? 'arbitrum' : 'sepolia'
  )

  useEffect(() => {
    setAmount('')
  }, [selectedToken])

  const isAddressValid = to.length === 42 && to.startsWith('0x')
  const isValid = isAddressValid && Number(amount) > 0

  // The same token `handleSend` picks.
  const selected: SafeBalanceUsdResponse | undefined =
    selectedToken === 'native'
      ? safeBalances?.find((b: SafeBalanceUsdResponse) => !b.tokenAddress)
      : safeBalances?.find(
          (b: SafeBalanceUsdResponse) => b.token?.symbol?.toLowerCase() === selectedToken
        )
  const symbol = selected?.token?.symbol || 'ETH'

  const handleSend = async () => {
    if (!to || !amount) {
      return toast.error('Fill in the address and the amount.')
    } else if (to.length !== 42 || !to.startsWith('0x')) {
      return toast.error("That isn't a wallet address.")
    } else if (Number(amount) <= 0) {
      return toast.error('Enter an amount above 0.')
    }

    try {
      if (selectedToken === 'native') {
        await safeData.sendFunds(to, (Number(amount) * 1e18).toString())
      } else {
        const token = safeBalances?.find(
          (b: SafeBalanceUsdResponse) => b.token?.symbol?.toLowerCase() === selectedToken
        )
        if (!token) {
          return toast.error("That token isn't in the treasury any more.")
        }
        await safeData.sendFunds(
          to,
          (Number(amount) * 10 ** (token?.token?.decimals || 18)).toString(),
          token?.tokenAddress || ''
        )
      }
      setTo('')
      setAmount('')
      toast.success(createdText(safeData.threshold))
      setEnabled(false)
    } catch (error: any) {
      console.error(error?.message)
      toast.error(safeErrorText(error) ?? "The transaction wasn't created. Try again.")
    }
  }

  return (
    <SiteDialog
      id="safe-modal"
      title="Send funds"
      intro={
        safeData.threshold > 1
          ? `This creates a transaction for the signers. Nothing leaves the treasury until ${safeData.threshold} of them sign and one executes it.`
          : 'This creates a transaction. Nothing leaves the treasury until it is signed and executed.'
      }
      onClose={() => setEnabled(false)}
      footer={
        isNetworkMismatch ? undefined : (
          <>
            {isValid && (
              <p className={styles.summary}>
                Send{' '}
                <strong>
                  {amount} {symbol}
                </strong>{' '}
                to {shortAddress(to)}
              </p>
            )}
            <PrivyWeb3Button
              dataTestId="send-button"
              className={styles.wide}
              label="Create transaction"
              type="button"
              action={handleSend}
              isDisabled={!isValid}
            />
          </>
        )
      }
    >
      <div data-testid="safe-modal-content" className={form.form}>
        {isNetworkMismatch ? (
          <SafeNetworkMismatch />
        ) : (
          <>
            <SafeAddress safeAddress={safeAddress} />

            <div className={form.form} data-testid="safe-send-form">
              <div>
                <label className={form.label} htmlFor="send-token">
                  Token
                </label>
                <select
                  id="send-token"
                  data-testid="token-select"
                  className={form.field}
                  onChange={({ target }) => setSelectedToken(target.value)}
                  value={selectedToken}
                  aria-describedby="send-balance"
                >
                  {!safeBalances?.some((b: SafeBalanceUsdResponse) => !b.token?.symbol) && (
                    <option value="native">ETH</option>
                  )}
                  {safeBalances?.map((balance: SafeBalanceUsdResponse) => (
                    <option
                      key={balance.tokenAddress || 'native'}
                      value={balance.token?.symbol?.toLowerCase() || 'native'}
                    >
                      {balance.token?.symbol || 'ETH'}
                    </option>
                  ))}
                </select>
                <p id="send-balance" className={form.hint} role="status">
                  {isLoading
                    ? 'Loading the balance…'
                    : !safeBalances
                    ? "The balance didn't load, so check that the treasury holds enough."
                    : `The treasury holds ${formatTokenAmount(
                        selected?.balance || '0',
                        selected?.token?.decimals ?? 18
                      )} ${symbol}.`}
                  {selected?.tokenAddress && ` Token contract: ${selected.tokenAddress}`}
                </p>
              </div>

              <div>
                <label className={form.label} htmlFor="send-to">
                  Send to
                </label>
                <input
                  id="send-to"
                  data-testid="recipient-address"
                  type="text"
                  className={form.field}
                  value={to}
                  onChange={(e) => setTo(e.target.value.trim())}
                  onBlur={() => setLeftAddress(true)}
                  placeholder="0x…"
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={leftAddress && !!to && !isAddressValid}
                  aria-describedby="send-to-note"
                />
                <div id="send-to-note" aria-live="polite">
                  {leftAddress && to && !isAddressValid && (
                    <p className={form.error}>
                      Enter the full wallet address: 0x and 40 more characters.
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className={form.label} htmlFor="send-amount">
                  Amount <span>({symbol})</span>
                </label>
                <input
                  id="send-amount"
                  data-testid="amount-input"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  className={form.field}
                  value={amount}
                  onChange={({ target }) => {
                    const value = target.value

                    // Allow empty input for backspacing
                    if (value === '') {
                      setAmount('')
                      return
                    }

                    // Only allow numbers and decimal point
                    if (!/^\d*\.?\d*$/.test(value)) {
                      return
                    }

                    const maxAmount = selected?.balance
                      ? Number(formatUnits(selected.balance, selected.token?.decimals || 18))
                      : 0

                    // If there's no balance (maxAmount is 0), allow any amount
                    if (maxAmount === 0) {
                      setAmount(value)
                      return
                    }

                    // Otherwise, validate against maxAmount
                    if (Number(value) <= maxAmount) {
                      setAmount(value)
                    } else {
                      setAmount(maxAmount.toString())
                    }
                  }}
                  placeholder="0.0"
                />
              </div>
            </div>
          </>
        )}
      </div>
    </SiteDialog>
  )
}
