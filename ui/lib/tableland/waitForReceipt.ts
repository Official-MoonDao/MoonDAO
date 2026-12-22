import { tablelandGateway } from './endpoint'

export type TablelandWriteResult =
  | { status: 'saved' }
  | { status: 'rejected'; error: string }
  /** No answer before the timeout. The write may still land. */
  | { status: 'pending' }

type WaitForReceiptOptions = {
  chainId: number
  transactionHash: string
  pollInterval?: number // milliseconds
  timeout?: number // milliseconds
}

/**
 * Wait for the Tableland validator's verdict on a write.
 *
 * A confirmed transaction only means the SQL was emitted as an event. The
 * validator runs it afterward and can still reject it (duplicate id, text over
 * the size limit, malformed SQL) without reverting anything on-chain. Its
 * receipt 404s until the block is processed, then carries an `error` if the
 * statement failed.
 */
export async function waitForReceipt({
  chainId,
  transactionHash,
  pollInterval = 2000,
  timeout = 90000,
}: WaitForReceiptOptions): Promise<TablelandWriteResult> {
  const url = `${tablelandGateway(chainId)}/api/v1/receipt/${chainId}/${transactionHash}`
  const deadline = Date.now() + timeout

  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, {
        cache: 'no-store',
        signal: AbortSignal.timeout(Math.max(1, Math.min(10000, deadline - Date.now()))),
      })
      if (response.ok) {
        const receipt = await response.json()
        if (receipt?.error) return { status: 'rejected', error: String(receipt.error) }
        if (receipt?.transaction_hash) return { status: 'saved' }
      }
    } catch (error) {
      // A network blip says nothing about the write, so keep polling.
      console.warn('Failed to read the Tableland receipt:', error)
    }
    await new Promise((resolve) => setTimeout(resolve, pollInterval))
  }

  return { status: 'pending' }
}
