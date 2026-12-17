import {
  CITIZEN_ADDRESSES,
  CITIZEN_TABLE_ADDRESSES,
  COMPETITOR_TABLE_ADDRESSES,
  CONTRIBUTIONS_ADDRESSES,
  DISTRIBUTION_TABLE_ADDRESSES,
  FORECASTS_TABLE_ADDRESSES,
  JOBS_TABLE_ADDRESSES,
  MARKETPLACE_TABLE_ADDRESSES,
  MISSION_TABLE_ADDRESSES,
  NON_PROJECT_PROPOSAL_ADDRESSES,
  PROJECT_ADDRESSES,
  PROJECT_TABLE_ADDRESSES,
  PROPOSALS_ADDRESSES,
  TEAM_ADDRESSES,
  TEAM_TABLE_ADDRESSES,
  VOTES_TABLE_ADDRESSES,
  VOTING_ESCROW_DEPOSITOR_ADDRESSES,
  XP_MANAGER_ADDRESSES,
} from 'const/config'
import { forecastGasBudgetWei, forecastGasTopUpWei } from '@/lib/deprize/forecastGas'

/**
 * Gas for MoonDAO's own onchain actions is paid by the HSM wallet.
 *
 * The contracts read `msg.sender`, so the HSM cannot send these calls for a
 * user. It pays in two steps around the user's own transaction instead:
 *   1. Before: a wallet below the gas budget is topped up to it.
 *   2. After: the fee the wallet paid is sent back to it.
 * Both only apply to zero-value calls to the contracts listed here.
 */

/** Chains the HSM can send on, by the slug `const/config` keys addresses with. */
export const SPONSORED_CHAIN_SLUGS: Record<number, string> = {
  42161: 'arbitrum',
  11155111: 'sepolia',
  421614: 'arbitrum-sepolia',
}

// MoonDAO-owned contracts only. Shared third-party contracts (Hats, Safe,
// Juicebox, Uniswap) and token contracts stay out: a refund there would pay
// for calls that have nothing to do with this site.
const SPONSORED_ADDRESS_MAPS: Record<string, string>[] = [
  CITIZEN_ADDRESSES,
  CITIZEN_TABLE_ADDRESSES,
  TEAM_ADDRESSES,
  TEAM_TABLE_ADDRESSES,
  JOBS_TABLE_ADDRESSES,
  MARKETPLACE_TABLE_ADDRESSES,
  CONTRIBUTIONS_ADDRESSES,
  FORECASTS_TABLE_ADDRESSES,
  VOTES_TABLE_ADDRESSES,
  PROPOSALS_ADDRESSES,
  NON_PROJECT_PROPOSAL_ADDRESSES,
  PROJECT_ADDRESSES,
  PROJECT_TABLE_ADDRESSES,
  DISTRIBUTION_TABLE_ADDRESSES,
  COMPETITOR_TABLE_ADDRESSES,
  MISSION_TABLE_ADDRESSES,
  XP_MANAGER_ADDRESSES,
  VOTING_ESCROW_DEPOSITOR_ADDRESSES,
]

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/

const contractsByChain = new Map<number, Set<string>>()

/** Lowercased contract addresses whose calls are sponsored on `chainId`. */
export function sponsoredContracts(chainId: number): Set<string> {
  const cached = contractsByChain.get(chainId)
  if (cached) return cached
  const slug = SPONSORED_CHAIN_SLUGS[chainId]
  const set = new Set<string>()
  if (slug) {
    for (const map of SPONSORED_ADDRESS_MAPS) {
      const address = map?.[slug]
      // Some config entries are placeholders, not addresses.
      if (typeof address === 'string' && ADDRESS_RE.test(address)) set.add(address.toLowerCase())
    }
  }
  contractsByChain.set(chainId, set)
  return set
}

function isZeroValue(value: unknown): boolean {
  if (value === undefined || value === null || value === '' || value === '0x') return true
  try {
    return BigInt(value as any) === 0n
  } catch {
    return false
  }
}

/** True for a zero-value call to a sponsored contract. Payments are never sponsored. */
export function isSponsoredCall(input: { chainId: number; to?: unknown; value?: unknown }): boolean {
  if (typeof input.to !== 'string' || !ADDRESS_RE.test(input.to)) return false
  if (!isZeroValue(input.value)) return false
  return sponsoredContracts(input.chainId).has(input.to.toLowerCase())
}

export const gasBudgetWei = forecastGasBudgetWei
export const gasTopUpWei = forecastGasTopUpWei

/** Top-ups one wallet can receive per chain per day. */
export const GAS_TOPUPS_PER_DAY = 10
/** Refunds one wallet can receive per chain per day. */
export const GAS_REFUNDS_PER_DAY = 30
export const GAS_COUNTER_TTL_SECONDS = 24 * 60 * 60
/** A refund is only paid for a transaction mined this recently. */
export const GAS_REFUND_MAX_AGE_SECONDS = 60 * 60
/** How long a refunded transaction hash is remembered. Far longer than the age limit. */
export const GAS_REFUND_DEDUPE_TTL_SECONDS = 7 * 24 * 60 * 60

const GAS_DAILY_BUDGETS = 200n

/**
 * Most the HSM sends per chain per day, top-ups and refunds together.
 * Default: 200 gas budgets (0.05 ETH on Arbitrum). `GAS_SPONSOR_DAILY_CAP_WEI` overrides.
 */
export function gasDailyCapWei(chainId: number, override?: string): bigint {
  if (override && /^\d+$/.test(override.trim())) return BigInt(override.trim())
  return gasBudgetWei(chainId) * GAS_DAILY_BUDGETS
}

/** UTC day, so caps reset at one moment for every server instance. */
export function gasDay(now: Date): string {
  return now.toISOString().slice(0, 10)
}

export function gasTopUpKey(chainId: number, wallet: string, day: string): string {
  return `gas:topup:${chainId}:${day}:${wallet.toLowerCase()}`
}

export function gasRefundCountKey(chainId: number, wallet: string, day: string): string {
  return `gas:refund:${chainId}:${day}:${wallet.toLowerCase()}`
}

export function gasRefundTxKey(chainId: number, txHash: string): string {
  return `gas:refund-tx:${chainId}:${txHash.toLowerCase()}`
}

export function gasSpendKey(chainId: number, day: string): string {
  return `gas:spend-gwei:${chainId}:${day}`
}

const GWEI = 10n ** 9n

/** Spend is counted in gwei, rounded up, so the counter stays a safe integer. */
export function weiToGweiCeil(wei: bigint): number {
  if (wei <= 0n) return 0
  return Number((wei + GWEI - 1n) / GWEI)
}

export type RefundDecision =
  | { refund: true; wei: bigint }
  | { refund: false; reason: RefundRefusal }

export type RefundRefusal =
  | 'wrong-sender'
  | 'not-sponsored'
  | 'failed'
  | 'too-old'
  | 'no-fee'

/**
 * Decides a refund from what is onchain. The fee is `gasUsed * effectiveGasPrice`
 * (on Arbitrum `gasUsed` already includes the L1 data share), capped at one
 * gas budget so a deliberately overpriced call cannot drain the wallet.
 */
export function decideRefund(input: {
  chainId: number
  wallet: string
  from: string
  to: string | null | undefined
  value: bigint
  succeeded: boolean
  gasUsed: bigint
  effectiveGasPrice: bigint
  minedAtSeconds: number
  nowSeconds: number
}): RefundDecision {
  if (input.from.toLowerCase() !== input.wallet.toLowerCase()) {
    return { refund: false, reason: 'wrong-sender' }
  }
  if (!isSponsoredCall({ chainId: input.chainId, to: input.to, value: input.value })) {
    return { refund: false, reason: 'not-sponsored' }
  }
  if (!input.succeeded) return { refund: false, reason: 'failed' }
  if (input.nowSeconds - input.minedAtSeconds > GAS_REFUND_MAX_AGE_SECONDS) {
    return { refund: false, reason: 'too-old' }
  }
  const fee = input.gasUsed * input.effectiveGasPrice
  if (fee <= 0n) return { refund: false, reason: 'no-fee' }
  const cap = gasBudgetWei(input.chainId)
  return { refund: true, wei: fee > cap ? cap : fee }
}
