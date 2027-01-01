import { ethers } from 'ethers'

const EXECUTION_FAILURE = ethers.utils.id('ExecutionFailure(bytes32,uint256)')

type Receipt = { logs?: { address: string; topics: string[] }[] } | null | undefined

/**
 * A Safe can run a transaction whose action then fails. The receipt still says
 * it succeeded, and only this event tells them apart.
 */
export function safeActionFailed(receipt: Receipt, safeAddress: string): boolean {
  return Boolean(
    receipt?.logs?.some(
      (log) =>
        log.address.toLowerCase() === safeAddress.toLowerCase() &&
        log.topics[0]?.toLowerCase() === EXECUTION_FAILURE
    )
  )
}

export class SafeActionFailedError extends Error {
  constructor() {
    super(
      'The Safe ran this transaction, but the action inside it failed, so nothing was sent or changed. It can’t be run again. Create a new one to try again.'
    )
    this.name = 'SafeActionFailedError'
  }
}
