import { classifyMintError } from '@/lib/analytics/ga4'
import { formatEthAmount } from '@/lib/subscription/citizenCheckout'

export const WALLET_NOT_READY = 'Your wallet is still connecting. Wait a few seconds and try again.'

export const priceChanged = (wei: bigint) =>
  `The price is now ${formatEthAmount(wei)} ETH. Nothing was charged. Pay again to accept it.`

/** Wallets and RPCs answer in stack traces. Those are for the console, not the buyer. */
function looksTechnical(message: string): boolean {
  return (
    message.length > 160 ||
    /0x[0-9a-f]{8,}|execution reverted|rpc|json|undefined|cannot read|is not a function|<html|HTTP \d/i.test(
      message
    )
  )
}

export function friendlyMintError(err: unknown): string {
  const kind = classifyMintError(err)
  if (kind === 'rejected') return 'You cancelled the payment, so nothing was charged.'
  if (kind === 'insufficient_funds') {
    return 'There is not quite enough in your wallet. Try again to add funds.'
  }
  const message = err instanceof Error ? err.message.trim() : ''
  if (err instanceof TypeError || (kind === 'network' && looksTechnical(message))) {
    return 'We lost the connection. Check your internet and try again.'
  }
  if (!message || looksTechnical(message)) return 'Something went wrong. Try again.'
  return message
}
