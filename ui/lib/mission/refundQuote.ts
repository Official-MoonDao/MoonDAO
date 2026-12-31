/**
 * The refund a mission-token holder would get by cashing out right now.
 *
 * A quote is only usable for the exact wallet and token amount it was made
 * for. A quote of zero, or one that failed to load, must never be submitted:
 * cashing out burns the tokens whether or not any ETH comes back.
 */
export type RefundQuote = {
  owner: string
  tokenAmount: bigint
  refundWei: bigint
}

export type RefundQuoteStatus = 'loading' | 'ready' | 'unavailable'

/** Slippage allowed between the quote and the transaction, in percent. */
const REFUND_SLIPPAGE_PERCENT = 5n

function toBigInt(value: unknown): bigint {
  if (value === null || value === undefined) return 0n
  try {
    return BigInt((value as { toString(): string }).toString())
  } catch {
    return 0n
  }
}

/**
 * Tokens to cash out: the ERC-20 balance if there is one, else unclaimed
 * credits. A zero balance falls through to credits, including a zero that is
 * still an object (BigNumber), which is truthy.
 */
export function refundTokenAmount(tokenBalance: unknown, tokenCredit: unknown): bigint {
  const balance = toBigInt(tokenBalance)
  if (balance > 0n) return balance
  const credit = toBigInt(tokenCredit)
  return credit > 0n ? credit : 0n
}

/**
 * The minimum ETH to demand from the terminal, or null when the refund must
 * not be sent: no quote, a zero quote, or a quote for another wallet or
 * another token amount.
 */
export function refundMinimumWei(
  quote: RefundQuote | null | undefined,
  owner: string | null | undefined,
  tokenAmount: bigint
): bigint | null {
  if (!quote || !owner || tokenAmount <= 0n) return null
  if (quote.owner.toLowerCase() !== owner.toLowerCase()) return null
  if (quote.tokenAmount !== tokenAmount) return null
  if (quote.refundWei <= 0n) return null
  const minimum = (quote.refundWei * (100n - REFUND_SLIPPAGE_PERCENT)) / 100n
  return minimum > 0n ? minimum : 1n
}

export function refundButtonLabel(status: RefundQuoteStatus, refundEth: string): string {
  if (status === 'loading') return 'Calculating refund…'
  if (status === 'unavailable') return 'Refund not available right now'
  return `Redeem ${refundEth} ETH`
}
