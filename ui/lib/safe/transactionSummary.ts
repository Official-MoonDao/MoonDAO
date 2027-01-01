import { HATS_ADDRESS } from 'const/config'
import { ethers } from 'ethers'
import { SafeActionFailedError } from './executionResult'
import { knownErc20Meta, SafeTxLike } from './safeTransactionActions'

/** What the summary needs on top of what the buttons do. The Safe service sends all of it. */
export type SummarizedTx = SafeTxLike & {
  safe?: string
  operation?: number
  gasPrice?: string | null
  gasToken?: string | null
  refundReceiver?: string | null
}

export type TransactionFact = { label: string; value: string }

export type TransactionSummary = {
  kind: 'send' | 'cancel' | 'change'
  /** What it does. For `send`, the amount is printed after it. */
  title: string
  /** Who or what it touches, with addresses in full. */
  facts: TransactionFact[]
}

type Entry = [label: string, value: string | undefined]

// Read from the call itself, which is what runs. The service's own reading of it can be missing,
// and other contracts have functions with these names that do something else.
const KNOWN_CALLS = new ethers.utils.Interface([
  'function transfer(address to, uint256 value)',
  'function transferFrom(address from, address to, uint256 value)',
  'function addOwnerWithThreshold(address owner, uint256 threshold)',
  'function removeOwner(address prevOwner, address owner, uint256 threshold)',
  'function swapOwner(address prevOwner, address oldOwner, address newOwner)',
  'function changeThreshold(uint256 threshold)',
  'function mintHat(uint256 hatId, address wearer)',
  'function setHatWearerStatus(uint256 hatId, address wearer, bool eligible, bool standing)',
])
const SIGNER_CALLS = ['addOwnerWithThreshold', 'removeOwner', 'swapOwner', 'changeThreshold']
const HAT_CALLS = ['mintHat', 'setHatWearerStatus']

const same = (a?: string | null, b?: string | null) => !!a && a.toLowerCase() === b?.toLowerCase()
const isSet = (address?: string | null) => !!address && !same(address, ethers.constants.AddressZero)

function readKnownCall(tx: SummarizedTx) {
  try {
    const { name, args } = KNOWN_CALLS.parseTransaction({ data: tx.data! })
    // These names only mean this on the treasury itself and on the roles contract.
    if (SIGNER_CALLS.includes(name) && !same(tx.to, tx.safe)) return null
    if (HAT_CALLS.includes(name) && !same(tx.to, HATS_ADDRESS)) return null
    return { name, args }
  } catch {
    return null
  }
}

/** A role's number the way the Hats app writes it, like "39.1.2". */
export function roleNumber(hatId: string): string {
  const hex = ethers.utils.hexZeroPad(ethers.BigNumber.from(hatId).toHexString(), 32).slice(2)
  const levels = (hex.slice(8).match(/.{4}/g) ?? []).map((level) => parseInt(level, 16))
  while (levels.length && !levels[levels.length - 1]) levels.pop()
  return [parseInt(hex.slice(0, 8), 16), ...levels].join('.')
}

/**
 * What a waiting Safe transaction does, in plain words, for the people asked to sign it. When it
 * isn't certain, it says so instead of guessing.
 */
export function summarizeTransaction(tx: SummarizedTx): TransactionSummary {
  const sent = ethers.BigNumber.from(tx.value ?? '0')
  const hasCall = !!tx.data && tx.data !== '0x'
  const isDelegateCall = Number(tx.operation ?? 0) !== 0
  const pays: Entry[] = [
    [
      'Also sends',
      // A delegate call sends no ETH by itself, whatever its value says.
      hasCall && !isDelegateCall && sent.gt(0)
        ? `${ethers.utils.formatEther(sent)} ETH to ${tx.to}`
        : undefined,
    ],
    [
      'Also pays',
      tx.gasPrice && ethers.BigNumber.from(tx.gasPrice).gt(0)
        ? // Whoever wrote the transaction sets the price and the gas it is charged for.
          `A gas refund from the treasury to ${
            isSet(tx.refundReceiver) ? tx.refundReceiver : 'whoever executes it'
          }, in ${
            isSet(tx.gasToken) ? `the token ${tx.gasToken}` : 'ETH'
          }. It can be more than the network fee, so check the amount in the Safe app.`
        : undefined,
    ],
  ]
  const summary = (kind: TransactionSummary['kind'], title: string, ...entries: Entry[]) => ({
    kind,
    title,
    facts: [...entries, ...pays].flatMap(([label, value]) => (value ? [{ label, value }] : [])),
  })
  const method = tx.dataDecoded?.method
  const otherCall = method ? `Call “${method}”` : 'Transaction we can’t read'

  // A delegate call runs the contract's code as the treasury, whatever the call is named.
  if (isDelegateCall) {
    return summary(
      'change',
      otherCall,
      ['Contract', tx.to],
      ['Take care', 'This contract’s code runs as the treasury, so it can do anything with it.']
    )
  }

  if (!hasCall) {
    if (!sent.isZero()) return summary('send', 'Send', ['To', tx.to])
    // To the treasury itself, all it does is use up the number. Another contract can act on it.
    return tx.safe && !same(tx.to, tx.safe)
      ? summary('change', 'Send 0 ETH', ['To', tx.to])
      : summary('cancel', `Cancel transaction ${tx.nonce}`)
  }

  const call = readKnownCall(tx)
  switch (call?.name) {
    case 'transfer':
    case 'transferFrom':
      return summary(
        'send',
        'Send',
        // `transferFrom` can move tokens out of a wallet that isn't the treasury.
        ['From', call.name === 'transferFrom' ? call.args.from : undefined],
        ['To', call.args.to],
        // Any contract can call its token "USDC".
        ['Token contract', knownErc20Meta(tx.to) ? undefined : tx.to]
      )
    case 'addOwnerWithThreshold':
      return summary(
        'change',
        'Add a signer',
        ['New signer', call.args.owner],
        ['Signatures needed after this', call.args.threshold.toString()]
      )
    case 'removeOwner':
      return summary(
        'change',
        'Remove a signer',
        ['Signer', call.args.owner],
        ['Signatures needed after this', call.args.threshold.toString()]
      )
    case 'swapOwner':
      return summary(
        'change',
        'Replace a signer',
        ['Current signer', call.args.oldOwner],
        ['New signer', call.args.newOwner]
      )
    case 'changeThreshold':
      return summary('change', 'Change how many signatures are needed', [
        'Signatures needed after this',
        call.args.threshold.toString(),
      ])
    case 'mintHat':
      return summary(
        'change',
        'Give someone a role',
        ['To', call.args.wearer],
        ['Role number', roleNumber(call.args.hatId.toString())]
      )
    case 'setHatWearerStatus': {
      const role: Entry = ['Role number', roleNumber(call.args.hatId.toString())]
      // The contract takes the role away when either one is false.
      return call.args.eligible && call.args.standing
        ? summary('change', 'Let someone hold a role', ['For', call.args.wearer], role)
        : summary('change', 'Take away a role', ['From', call.args.wearer], role)
    }
    default:
      return summary('change', otherCall, ['Contract', tx.to])
  }
}

/** The raw call, for signers who check it against another source. */
export function transactionParameters(tx: SafeTxLike): TransactionFact[] {
  const parameters = Array.isArray(tx.dataDecoded?.parameters) ? tx.dataDecoded!.parameters! : []
  // A batch comes with its own calls read out in `valueDecoded`.
  return parameters.map(({ name, value, valueDecoded }, i) => ({
    label: name || `Value ${i + 1}`,
    value: asText(valueDecoded ?? value),
  }))
}

function asText(value: unknown): string {
  if (value === null || value === undefined) return ''
  return typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value)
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
  if (error instanceof SafeActionFailedError) return error.message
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
  if (/invalid BigNumber/i.test(message)) {
    return "This amount can't be sent from here. Try a rounder one, or use the Safe app."
  }
  if (/^transaction failed$/i.test(message)) {
    return 'It failed on the blockchain, so nothing changed. Your wallet still paid the network fee.'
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
