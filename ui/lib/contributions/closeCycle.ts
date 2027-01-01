import ContributionsABI from 'const/abis/Contributions.json'
import { CONTRIBUTIONS_ADDRESSES } from 'const/config'
import { ethers } from 'ethers'

export const ADMIN_SAFE = '0x29B0D7d7f0C88Ce0DF1De5888b37B90A6faF75cB'
export const EXPECTED_HSM = '0xb206325E6562517532686dFeeEaD4C104D9F5d32'
export const QUEUE_URL = `https://app.safe.global/transactions/queue?safe=arb1:${ADMIN_SAFE}`

/** The schedule starts on the 24th, at most 7 days before a quarter ends. */
const DUE_DAYS_AHEAD = 8
const DAY_MS = 24 * 60 * 60 * 1000

const PAGE_LIMIT = 100
const MAX_PAGES = 20

export class CloseCycleRefusal extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CloseCycleRefusal'
  }
}

type PendingRow = { to?: string; data?: string | null }
type Page<T> = { results?: T[]; next?: string }

export type ClosePlan = {
  current: number
  next: number
  quarterEnd: string
  /** A close is already waiting in the Safe queue. With an override, only the identical one counts. */
  pending: boolean
  calldata: string
  transactionBuilder: ReturnType<typeof transactionBuilder>
  safeUrl: string
}

function rpcUrl(): string {
  return process.env.ARBITRUM_RPC_URL || 'https://arb1.arbitrum.io/rpc'
}

function requireQuarter(current: number): { year: number; quarter: number } {
  if (!Number.isInteger(current)) {
    throw new CloseCycleRefusal('cycle id must be an integer')
  }
  const year = Math.floor(current / 10)
  const quarter = current % 10
  if (quarter < 1 || quarter > 4) {
    throw new CloseCycleRefusal('quarter digit must be 1, 2, 3, or 4')
  }
  return { year, quarter }
}

export function nextQuarterId(current: number): number {
  const { year, quarter } = requireQuarter(current)
  if (quarter === 4) return (year + 1) * 10 + 1
  return year * 10 + quarter + 1
}

export function resolveNext(current: number, override?: number): number {
  if (override === undefined) return nextQuarterId(current)
  if (!Number.isInteger(override) || override <= current) {
    throw new CloseCycleRefusal('next cycle id must be greater than the current id')
  }
  return override
}

export function quarterEnd(cycleId: number): string {
  const { year, quarter } = requireQuarter(cycleId)
  const ends = ['03-31', '06-30', '09-30', '12-31']
  return `${year}-${ends[quarter - 1]}`
}

/**
 * Once a close executes, the open cycle is the new quarter, and its own close
 * is about three months away. Without this check the next daily run would
 * propose closing it.
 */
export function isCloseDue(cycleEnd: string, now: number = Date.now()): boolean {
  return Date.parse(cycleEnd) - now <= DUE_DAYS_AHEAD * DAY_MS
}

export function assertOwner(actual: string, expected: string): void {
  if (actual.toLowerCase() !== expected.toLowerCase()) {
    throw new CloseCycleRefusal('owner is not the Admin Safe')
  }
}

export function identicalPending(rows: PendingRow[], to: string, calldata: string): boolean {
  const toLower = to.toLowerCase()
  const dataLower = calldata.toLowerCase()
  return rows.some((row) => {
    if (!row.to || !row.data) return false
    return row.to.toLowerCase() === toLower && row.data.toLowerCase() === dataLower
  })
}

/** Any queued close counts, because two that both execute would also close the next quarter. */
export function closePending(rows: PendingRow[], to: string): boolean {
  const selector = encodeCloseCycle(0).slice(0, 10)
  return rows.some(
    (row) =>
      row.to?.toLowerCase() === to.toLowerCase() && !!row.data?.toLowerCase().startsWith(selector)
  )
}

export function encodeCloseCycle(next: number): string {
  const iface = new ethers.utils.Interface(['function closeCycle(uint256 nextCycleId)'])
  return iface.encodeFunctionData('closeCycle', [next])
}

export function transactionBuilder(input: {
  safe: string
  to: string
  next: number
  data: string
}) {
  return {
    version: '1.0',
    chainId: '42161',
    createdAt: 0,
    meta: {
      txBuilderVersion: '1.16.5',
      createdFromSafeAddress: input.safe,
    },
    transactions: [
      {
        to: input.to,
        value: '0',
        data: input.data,
        contractMethod: {
          inputs: [{ name: 'nextCycleId', type: 'uint256', internalType: 'uint256' }],
          name: 'closeCycle',
          payable: false,
        },
        contractInputsValues: { nextCycleId: String(input.next) },
      },
    ],
  }
}

export function planClose(input: {
  owner: string
  currentCycleId: number | bigint
  pending: PendingRow[]
  override?: number
}): ClosePlan {
  assertOwner(input.owner, ADMIN_SAFE)
  const current =
    typeof input.currentCycleId === 'bigint' ? Number(input.currentCycleId) : input.currentCycleId
  const next = resolveNext(current, input.override)
  const calldata = encodeCloseCycle(next)
  const to = CONTRIBUTIONS_ADDRESSES.arbitrum
  const end = quarterEnd(current)
  if (!/^\d{4}-/.test(end)) {
    throw new CloseCycleRefusal(`cannot read a close date from cycle ${current}`)
  }
  return {
    current,
    next,
    quarterEnd: end,
    pending:
      input.override === undefined
        ? closePending(input.pending, to)
        : identicalPending(input.pending, to, calldata),
    calldata,
    transactionBuilder: transactionBuilder({ safe: ADMIN_SAFE, to, next, data: calldata }),
    safeUrl: QUEUE_URL,
  }
}

export function assertLiveProposer(input: {
  available: boolean
  address: string
  delegates: string[]
}): void {
  if (!input.available) {
    throw new CloseCycleRefusal('HSM credentials are not available')
  }
  if (input.address.toLowerCase() !== EXPECTED_HSM.toLowerCase()) {
    throw new CloseCycleRefusal('HSM address does not match the expected signer')
  }
  const wanted = input.address.toLowerCase()
  if (!input.delegates.some((delegate) => delegate.toLowerCase() === wanted)) {
    throw new CloseCycleRefusal('HSM is not an Admin Safe delegate')
  }
}

export function proposedUrl(safeTxHash: string): string {
  return `https://app.safe.global/transactions/tx?safe=arb1:${ADMIN_SAFE}&id=multisig_${ADMIN_SAFE}_${safeTxHash}`
}

async function readAllPages<T>(fetchPage: (offset: number) => Promise<Page<T>>): Promise<T[]> {
  const rows: T[] = []
  let offset = 0
  for (let page = 0; page < MAX_PAGES; page++) {
    const response = await fetchPage(offset)
    const results = response.results ?? []
    rows.push(...results)
    if (!response.next || results.length < PAGE_LIMIT) return rows
    offset += results.length
  }
  throw new Error('Safe list did not finish within 20 pages')
}

async function safeApiKit() {
  const { default: SafeApiKit } = await import('@safe-global/api-kit')
  return new SafeApiKit({ chainId: 42161n })
}

function safeEthSign(personalSig: string, safeTxHash: string, signer: string) {
  const recovered = ethers.utils.recoverAddress(safeTxHash, personalSig)
  if (recovered.toLowerCase() === signer.toLowerCase()) return personalSig
  const v = parseInt(personalSig.slice(-2), 16) + 4
  if (v > 255) throw new Error('signature v is out of range')
  return personalSig.slice(0, -2) + v.toString(16).padStart(2, '0')
}

export async function prepareClose(input: { override?: number } = {}): Promise<ClosePlan> {
  const provider = new ethers.providers.JsonRpcProvider(rpcUrl())
  const contributions = new ethers.Contract(
    CONTRIBUTIONS_ADDRESSES.arbitrum,
    ContributionsABI,
    provider
  )
  const owner: string = await contributions.owner()
  const currentRaw = await contributions.currentCycleId()
  const currentCycleId = Number(currentRaw.toString())
  const apiKit = await safeApiKit()
  const safe = ethers.utils.getAddress(ADMIN_SAFE)
  const pending = await readAllPages<PendingRow>((offset) =>
    apiKit.getPendingTransactions(safe, { limit: PAGE_LIMIT, offset })
  )
  return planClose({
    owner,
    currentCycleId,
    pending,
    override: input.override,
  })
}

export async function proposePrepared(
  plan: ClosePlan
): Promise<{ safeTxHash: string; safeUrl: string }> {
  if (plan.pending) {
    throw new CloseCycleRefusal('a close is already pending')
  }
  const { getHSMSigner, isHSMAvailable } = await import('../google/hsm-signer')
  if (!isHSMAvailable()) {
    throw new CloseCycleRefusal('HSM credentials are not available')
  }
  const hsm = getHSMSigner()
  const hsmAddress = ethers.utils.getAddress(await hsm.getAddress())
  const apiKit = await safeApiKit()
  const safe = ethers.utils.getAddress(ADMIN_SAFE)
  const delegates = await readAllPages<{ delegate?: string }>((offset) =>
    apiKit.getSafeDelegates({ safeAddress: safe, limit: PAGE_LIMIT, offset })
  )
  assertLiveProposer({
    available: true,
    address: hsmAddress,
    delegates: delegates
      .map((row) => row.delegate)
      .filter((delegate): delegate is string => !!delegate),
  })
  const { default: Safe } = await import('@safe-global/protocol-kit')
  const protocolKit = await Safe.init({
    provider: rpcUrl(),
    signer: hsmAddress,
    safeAddress: safe,
  })
  const safeTransaction = await protocolKit.createTransaction({
    transactions: [
      {
        to: CONTRIBUTIONS_ADDRESSES.arbitrum,
        value: '0',
        data: plan.calldata,
      },
    ],
  })
  const safeTxHash = await protocolKit.getTransactionHash(safeTransaction)
  const personal = await hsm.signMessage(ethers.utils.arrayify(safeTxHash))
  const senderSignature = safeEthSign(personal, safeTxHash, hsmAddress)
  await apiKit.proposeTransaction({
    safeAddress: safe,
    safeTransactionData: safeTransaction.data,
    safeTxHash,
    senderAddress: hsmAddress,
    senderSignature,
    origin: 'contributions-quarter-close',
  })
  return { safeTxHash, safeUrl: proposedUrl(safeTxHash) }
}
