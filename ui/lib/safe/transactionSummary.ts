import { ethers } from 'ethers'
import {
  decodedTokenTransfer,
  isEthTransfer,
  isTokenTransfer,
  SafeTxLike,
} from './safeTransactionActions'

export type TransactionFact = { label: string; value: string }

export type TransactionSummary = {
  kind: 'send' | 'cancel' | 'change'
  /** What it does. For `send`, the amount is printed after it. */
  title: string
  /** Who or what it touches, with addresses in full. */
  facts: TransactionFact[]
}

type Parameter = { name?: string; value?: unknown }

function parametersOf(tx: SafeTxLike): Parameter[] {
  return Array.isArray(tx.dataDecoded?.parameters) ? tx.dataDecoded!.parameters! : []
}

function asText(value: unknown): string {
  if (value === null || value === undefined) return ''
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

/** What a waiting Safe transaction does, in plain words, for the people asked to sign it. */
export function summarizeTransaction(tx: SafeTxLike): TransactionSummary {
  const sent = ethers.BigNumber.from(tx.value ?? '0')

  // It sends nothing and calls nothing. All it does is use up the number.
  if ((!tx.data || tx.data === '0x') && sent.isZero()) {
    return { kind: 'cancel', title: `Cancel transaction ${tx.nonce}`, facts: [] }
  }

  if (isEthTransfer(tx)) {
    return { kind: 'send', title: 'Send', facts: [{ label: 'To', value: tx.to }] }
  }

  if (isTokenTransfer(tx)) {
    const transfer = decodedTokenTransfer(tx)
    // `transferFrom` can move tokens out of a wallet that isn't the treasury.
    const from =
      transfer?.method === 'transferFrom' ? asText(parametersOf(tx)[0]?.value) : undefined
    return {
      kind: 'send',
      title: 'Send',
      facts: [
        ...(from ? [{ label: 'From', value: from }] : []),
        transfer
          ? { label: 'To', value: transfer.recipient }
          : { label: 'Token contract', value: tx.to },
      ],
    }
  }

  const [first, second, third] = parametersOf(tx).map(({ value }) => asText(value))
  const facts = (...entries: [string, string | undefined][]) =>
    entries.flatMap(([label, value]) => (value ? [{ label, value }] : []))
  const alsoSends: [string, string | undefined] = [
    'Also sends',
    sent.gt(0) ? `${ethers.utils.formatEther(sent)} ETH` : undefined,
  ]
  const change = (title: string, ...entries: [string, string | undefined][]) => ({
    kind: 'change' as const,
    title,
    facts: facts(...entries, alsoSends),
  })

  switch (tx.dataDecoded?.method) {
    case 'addOwnerWithThreshold':
      return change('Add a signer', ['New signer', first], ['Signatures needed after this', second])
    case 'removeOwner':
      return change('Remove a signer', ['Signer', second], ['Signatures needed after this', third])
    case 'swapOwner':
      return change('Replace a signer', ['Current signer', second], ['New signer', third])
    case 'changeThreshold':
      return change('Change how many signatures are needed', [
        'Signatures needed after this',
        first,
      ])
    case 'mintHat':
      return change('Give someone a team role', ['To', second])
    case 'setHatWearerStatus':
      return third === 'false' || third === 'False'
        ? change('Take away a team role', ['From', second])
        : change('Change a team role', ['For', second])
    case undefined:
      return change('Transaction we can’t read', ['Contract', tx.to])
    default:
      return change(`Call “${tx.dataDecoded?.method}”`, ['Contract', tx.to])
  }
}

/** The raw call, for signers who check it against another source. */
export function transactionParameters(tx: SafeTxLike): TransactionFact[] {
  return parametersOf(tx).map(({ name, value }, i) => ({
    label: name || `Value ${i + 1}`,
    value: asText(value),
  }))
}

/** "1 of 3. 2 more needed." */
export function signatureStatus(signed: number, needed: number): string {
  const missing = needed - signed
  return `${signed} of ${needed}. ${missing > 0 ? `${missing} more needed.` : 'Fully signed.'}`
}

/** After asking for something: the person who asks signs it, which counts as the first. */
export function createdText(threshold: number): string {
  const missing = threshold - 1
  if (missing > 0) {
    return `Created and signed by you. It needs ${missing} more ${
      missing === 1 ? 'signature' : 'signatures'
    }.`
  }
  return missing === 0
    ? 'Created and signed by you. Execute it from the treasury to finish.'
    : 'Created and signed by you.'
}

/** Why a Safe action stopped, when it is something the person can act on. */
export function safeErrorText(error: unknown): string | null {
  const { code, message = '' } = (error ?? {}) as { code?: unknown; message?: string }
  if (
    code === 4001 ||
    code === 'ACTION_REJECTED' ||
    /user (rejected|denied|cancell?ed)|rejected the request/i.test(message)
  ) {
    return 'You cancelled it in your wallet.'
  }
  if (/^insufficient (eth|token) balance/i.test(message)) {
    return "The treasury doesn't hold that much."
  }
  if (/insufficient funds/i.test(message)) {
    return "This wallet doesn't have enough ETH for the network fee."
  }
  if (/timed out|timeout/i.test(message)) {
    return "It hasn't confirmed yet and may still go through. Check here again before you retry."
  }
  if (/not enough confirmations/i.test(message)) return 'It needs more signatures first.'
  if (/not initialized|no provider/i.test(message)) {
    return "Your wallet hasn't connected to the treasury yet. Wait a few seconds and try again."
  }
  return null
}
