export class TransactionRevertedError extends Error {
  constructor() {
    super('The network turned this down, so you paid only the network fee. Try again.')
    this.name = 'TransactionRevertedError'
  }
}

/** thirdweb resolves with a receipt even when the transaction was reverted. */
export function assertTxSucceeded<T>(receipt: T): T {
  if ((receipt as { status?: unknown } | null | undefined)?.status === 'reverted') {
    throw new TransactionRevertedError()
  }
  return receipt
}
