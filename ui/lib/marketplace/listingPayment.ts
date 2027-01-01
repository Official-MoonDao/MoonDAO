import { waitForReceipt } from 'thirdweb'
import { assertTxSucceeded } from '@/lib/thirdweb/assertTxSucceeded'

/**
 * Payments that left the wallet for an order that isn't finished yet. Kept
 * outside the pop-up, so closing and opening it can't ask for a second payment.
 */
const unfinished = new Map<string, string>()

const orderKey = (wallet: string, listingId: string | number) =>
  `${wallet.toLowerCase()}:${listingId}`

export function unfinishedPayment(wallet: string | undefined, listingId: string | number) {
  return wallet ? unfinished.get(orderKey(wallet, listingId)) : undefined
}

export function rememberPayment(wallet: string, listingId: string | number, hash: string) {
  unfinished.set(orderKey(wallet, listingId), hash)
}

export function forgetPayment(wallet: string, listingId: string | number) {
  unfinished.delete(orderKey(wallet, listingId))
}

/**
 * Waits for the network to take the payment. Throws only when it was turned
 * down. If the wait itself fails the payment may still be on its way, and the
 * purchase route waits for it too.
 */
export async function confirmPayment(
  options: Parameters<typeof waitForReceipt>[0],
  wait: (options: Parameters<typeof waitForReceipt>[0]) => Promise<unknown> = waitForReceipt
): Promise<void> {
  const receipt = await wait(options).catch((err) => {
    console.warn('Could not confirm the payment from here', err)
    return null
  })
  assertTxSucceeded(receipt)
}
