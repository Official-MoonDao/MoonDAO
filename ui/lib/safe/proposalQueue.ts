import { ethers } from 'ethers'

/**
 * Reads scripts/safe-proposal-queue.json, checks each transaction against the
 * chain, and proposes the ready ones to their Safes. Proposing moves nothing:
 * the Safe's owners still confirm and execute every transaction.
 */

export type QueueChain = 'arbitrum' | 'ethereum' | 'base'

export type QueueCall = {
  to: string
  /** Human-readable ABI, so the file can be reviewed without decoding calldata. */
  method: string
  args: unknown[]
  value?: string
}

/** A view call that must return `equals` for the transaction to still be needed. */
export type QueueCheck = {
  to: string
  method: string
  args: unknown[]
  /** Name of the return value to compare. Defaults to the first one. */
  output?: string
  equals: string
  /** What it means when the value is different. */
  otherwise: string
}

export type QueueEntry = {
  id: string
  title: string
  chain: QueueChain
  safe: string
  status: 'ready' | 'hold'
  /** Why a held entry can't go yet. */
  reason?: string
  calls: QueueCall[]
  checks: QueueCheck[]
}

export type SafeTx = {
  to: string
  value: string
  data: string
  operation: 0 | 1
  safeTxGas: string
  baseGas: string
  gasPrice: string
  gasToken: string
  refundReceiver: string
  nonce: number
}

type PendingRow = {
  to: string
  value: string
  data: string | null
  operation: number
  nonce: number | string
}

export const CHAINS: Record<
  QueueChain,
  { chainId: number; service: string; safePrefix: string; rpc: () => string }
> = {
  arbitrum: {
    chainId: 42161,
    service: 'arb1',
    safePrefix: 'arb1',
    rpc: () => process.env.ARBITRUM_RPC_URL || 'https://arb1.arbitrum.io/rpc',
  },
  ethereum: {
    chainId: 1,
    service: 'eth',
    safePrefix: 'eth',
    rpc: () => process.env.ETHEREUM_RPC_URL || 'https://ethereum-rpc.publicnode.com',
  },
  base: {
    chainId: 8453,
    service: 'base',
    safePrefix: 'base',
    rpc: () => process.env.BASE_RPC_URL || 'https://mainnet.base.org',
  },
}

/** MultiSendCallOnly v1.4.1. It can only make plain calls, never delegate calls. */
export const MULTI_SEND = '0x9641d764fc13c8B624c04430C7356C1C7C8102e2'

const ZERO = ethers.constants.AddressZero
const SAFE_ABI = new ethers.utils.Interface([
  'function nonce() view returns (uint256)',
  'function getTransactionHash(address to, uint256 value, bytes data, uint8 operation, uint256 safeTxGas, uint256 baseGas, uint256 gasPrice, address gasToken, address refundReceiver, uint256 _nonce) view returns (bytes32)',
  'function simulateAndRevert(address targetContract, bytes calldataPayload)',
])
const MULTI_SEND_ABI = new ethers.utils.Interface([
  'function multiSend(bytes transactions) payable',
])

export const SAFE_TX_TYPES = {
  SafeTx: [
    { type: 'address', name: 'to' },
    { type: 'uint256', name: 'value' },
    { type: 'bytes', name: 'data' },
    { type: 'uint8', name: 'operation' },
    { type: 'uint256', name: 'safeTxGas' },
    { type: 'uint256', name: 'baseGas' },
    { type: 'uint256', name: 'gasPrice' },
    { type: 'address', name: 'gasToken' },
    { type: 'address', name: 'refundReceiver' },
    { type: 'uint256', name: 'nonce' },
  ],
}

function functionOf(method: string) {
  const abi = new ethers.utils.Interface([method])
  const [fragment] = Object.values(abi.functions)
  if (!fragment) throw new Error(`not a function: ${method}`)
  return { abi, fragment }
}

export function encodeCall(call: Pick<QueueCall, 'method' | 'args'>): string {
  const { abi, fragment } = functionOf(call.method)
  return abi.encodeFunctionData(fragment, call.args)
}

export function validateQueue(entries: QueueEntry[]): QueueEntry[] {
  const ids = new Set<string>()
  for (const entry of entries) {
    const fail = (message: string): never => {
      throw new Error(`${entry.id || 'entry without an id'}: ${message}`)
    }
    if (!entry.id || ids.has(entry.id)) fail('the id must be present and unique')
    ids.add(entry.id)
    if (!CHAINS[entry.chain]) fail(`unknown chain ${entry.chain}`)
    if (entry.safe !== ethers.utils.getAddress(entry.safe))
      fail('the Safe address is not checksummed')
    if (entry.status !== 'ready' && entry.status !== 'hold') fail(`unknown status ${entry.status}`)
    if (entry.status === 'hold' && !entry.reason) fail('a held entry needs a reason')
    if (entry.status === 'ready' && entry.calls.length === 0) fail('a ready entry needs a call')
    // Without a check, a second run could queue a transaction that already executed.
    if (entry.status === 'ready' && entry.checks.length === 0) fail('a ready entry needs a check')
    for (const call of entry.calls) {
      if (call.to !== ethers.utils.getAddress(call.to)) fail('a call address is not checksummed')
      encodeCall(call)
    }
    for (const check of entry.checks) encodeCall(check)
  }
  return entries
}

export function encodeMultiSend(calls: QueueCall[]): string {
  const packed = calls.map((call) => {
    const data = encodeCall(call)
    return ethers.utils.solidityPack(
      ['uint8', 'address', 'uint256', 'uint256', 'bytes'],
      [0, call.to, call.value ?? '0', ethers.utils.hexDataLength(data), data]
    )
  })
  return MULTI_SEND_ABI.encodeFunctionData('multiSend', [ethers.utils.hexConcat(packed)])
}

export function buildSafeTx(calls: QueueCall[], nonce: number): SafeTx {
  const inner =
    calls.length === 1
      ? {
          to: calls[0].to,
          value: calls[0].value ?? '0',
          data: encodeCall(calls[0]),
          operation: 0 as const,
        }
      : { to: MULTI_SEND, value: '0', data: encodeMultiSend(calls), operation: 1 as const }
  return {
    ...inner,
    safeTxGas: '0',
    baseGas: '0',
    gasPrice: '0',
    gasToken: ZERO,
    refundReceiver: ZERO,
    nonce,
  }
}

export function safeTxHash(chainId: number, safe: string, tx: SafeTx): string {
  return ethers.utils._TypedDataEncoder.hash(
    { chainId, verifyingContract: safe },
    SAFE_TX_TYPES,
    tx
  )
}

export function isQueued(rows: PendingRow[], tx: SafeTx): boolean {
  return rows.some(
    (row) =>
      row.to.toLowerCase() === tx.to.toLowerCase() &&
      (row.data ?? '0x').toLowerCase() === tx.data.toLowerCase() &&
      String(row.value) === tx.value &&
      Number(row.operation) === tx.operation
  )
}

/** The first nonce after everything executed or waiting. */
export function nextNonce(onChain: number, rows: PendingRow[]): number {
  return rows.reduce((next, row) => Math.max(next, Number(row.nonce) + 1), onChain)
}

export function transactionBuilderFile(entry: QueueEntry) {
  return {
    version: '1.0',
    chainId: String(CHAINS[entry.chain].chainId),
    createdAt: 0,
    meta: {
      name: entry.title,
      description: entry.id,
      txBuilderVersion: '1.16.5',
      createdFromSafeAddress: entry.safe,
    },
    transactions: entry.calls.map((call) => ({
      to: call.to,
      value: call.value ?? '0',
      data: encodeCall(call),
      contractMethod: null,
      contractInputsValues: null,
    })),
  }
}

export type FetchJson = (
  url: string,
  init?: { method: string; body: string }
) => Promise<{ status: number; json: any }>

export const fetchJson: FetchJson = async (url, init) => {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (init) headers['Content-Type'] = 'application/json'
  const isService = url.startsWith('https://api.safe.global/')
  if (isService && process.env.SAFE_API_KEY) {
    headers.Authorization = `Bearer ${process.env.SAFE_API_KEY}`
  }
  const response = await fetch(url, { ...init, headers })
  const text = await response.text()
  let json: any = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    json = text
  }
  return { status: response.status, json }
}

export class QueueClient {
  private readonly chain: (typeof CHAINS)[QueueChain]

  constructor(chain: QueueChain, private readonly request: FetchJson = fetchJson) {
    this.chain = CHAINS[chain]
  }

  private async rpc(method: string, params: unknown[]) {
    const { json } = await this.request(this.chain.rpc(), {
      method: 'POST',
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    })
    if (!json || typeof json !== 'object') throw new Error(`${method}: the RPC gave no answer`)
    return json as { result?: string; error?: { message?: string; data?: unknown } }
  }

  async call(to: string, data: string, from?: string, value?: string): Promise<string> {
    const tx: Record<string, string> = { to, data }
    if (from) tx.from = from
    if (value && value !== '0') tx.value = ethers.utils.hexValue(ethers.BigNumber.from(value))
    const { result, error } = await this.rpc('eth_call', [tx, 'latest'])
    if (error || !result) throw new Error(error?.message || 'the call returned nothing')
    return result
  }

  async assertChain() {
    const { result } = await this.rpc('eth_chainId', [])
    if (Number(result) !== this.chain.chainId) {
      throw new Error(`the RPC is chain ${Number(result)}, expected ${this.chain.chainId}`)
    }
  }

  /** Returns why the transaction is no longer needed, or null when every check holds. */
  async staleReason(entry: QueueEntry): Promise<string | null> {
    for (const check of entry.checks) {
      const { abi, fragment } = functionOf(check.method)
      const raw = await this.call(check.to, abi.encodeFunctionData(fragment, check.args))
      const value = abi.decodeFunctionResult(fragment, raw)[check.output ?? 0]
      if (String(value).toLowerCase() !== check.equals.toLowerCase()) {
        return `${check.otherwise} (${check.output ?? fragment.name} is ${value}, expected ${
          check.equals
        })`
      }
    }
    return null
  }

  /** Runs the whole batch as the Safe against current state. Throws when it would fail. */
  async simulate(entry: QueueEntry): Promise<void> {
    const data = SAFE_ABI.encodeFunctionData('simulateAndRevert', [
      MULTI_SEND,
      encodeMultiSend(entry.calls),
    ])
    const { error } = await this.rpc('eth_call', [{ to: entry.safe, data }, 'latest'])
    const revert = revertData(error?.data)
    // simulateAndRevert always reverts, with the success flag as its first word.
    if (!revert || ethers.utils.hexDataLength(revert) < 64) {
      throw new Error(`no simulation result: ${error?.message ?? 'the call did not revert'}`)
    }
    if (ethers.BigNumber.from(ethers.utils.hexDataSlice(revert, 0, 32)).eq(1)) return
    for (const call of entry.calls) {
      await this.call(call.to, encodeCall(call), entry.safe, call.value)
    }
    throw new Error('the batch fails as a whole, though each call passes alone')
  }

  async safeNonce(safe: string): Promise<number> {
    return Number(await this.call(safe, SAFE_ABI.encodeFunctionData('nonce')))
  }

  async onChainHash(safe: string, tx: SafeTx): Promise<string> {
    return this.call(
      safe,
      SAFE_ABI.encodeFunctionData('getTransactionHash', [
        tx.to,
        tx.value,
        tx.data,
        tx.operation,
        tx.safeTxGas,
        tx.baseGas,
        tx.gasPrice,
        tx.gasToken,
        tx.refundReceiver,
        tx.nonce,
      ])
    )
  }

  private async service(path: string, init?: { method: string; body: string }) {
    const url = path.startsWith('https://')
      ? path
      : `https://api.safe.global/tx-service/${this.chain.service}/api${path}`
    const { status, json } = await this.request(url, init)
    if (status < 200 || status >= 300) {
      throw new Error(`Safe service ${status}: ${JSON.stringify(json)?.slice(0, 300)}`)
    }
    return json
  }

  async pending(safe: string, fromNonce: number): Promise<PendingRow[]> {
    const rows: PendingRow[] = []
    let next:
      | string
      | null = `/v2/safes/${safe}/multisig-transactions/?executed=false&nonce__gte=${fromNonce}&limit=100`
    for (let page = 0; next; page++) {
      if (page === 20) throw new Error('the Safe queue did not finish within 20 pages')
      const body: { results: PendingRow[]; next: string | null } = await this.service(next)
      rows.push(...body.results)
      next = body.next
    }
    return rows
  }

  async canPropose(safe: string, proposer: string): Promise<boolean> {
    const body = await this.service(`/v2/delegates/?safe=${safe}&delegate=${proposer}`)
    return (body.results as { delegate: string; expiryDate?: string | null }[]).some(
      (row) =>
        row.delegate.toLowerCase() === proposer.toLowerCase() &&
        (!row.expiryDate || Date.parse(row.expiryDate) > Date.now())
    )
  }

  async propose(safe: string, tx: SafeTx, wallet: ethers.Wallet, origin: string): Promise<string> {
    const hash = safeTxHash(this.chain.chainId, safe, tx)
    const expected = await this.onChainHash(safe, tx)
    if (expected.toLowerCase() !== hash.toLowerCase()) {
      throw new Error('the Safe computes a different transaction hash')
    }
    const signature = await wallet._signTypedData(
      { chainId: this.chain.chainId, verifyingContract: safe },
      SAFE_TX_TYPES,
      tx
    )
    await this.service(`/v2/safes/${safe}/multisig-transactions/`, {
      method: 'POST',
      body: JSON.stringify({
        safe,
        ...tx,
        contractTransactionHash: hash,
        sender: wallet.address,
        signature,
        origin,
      }),
    })
    return hash
  }

  queueUrl(safe: string): string {
    return `https://app.safe.global/transactions/queue?safe=${this.chain.safePrefix}:${safe}`
  }
}

/** RPCs put revert data in `error.data`, as a hex string or nested one level down. */
export function revertData(data: unknown): string | null {
  if (typeof data === 'string') {
    const hex = data.match(/0x[0-9a-fA-F]*/)?.[0]
    return hex && ethers.utils.isHexString(hex) ? hex : null
  }
  if (data && typeof data === 'object') {
    return revertData((data as { data?: unknown }).data)
  }
  return null
}
