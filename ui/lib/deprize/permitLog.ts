import type { Hex } from 'viem'
import type { DePrizeAttestations } from './attestations'
import { hashCompliancePermit } from './compliancePermit'
import { execCompliancePipeline } from './complianceStore'
import type { EligibilityReason } from './eligibility'
import type { ConnectionKind } from './vpnCheck'

export type PermitIssuanceRecord = {
  recordId: string
  permitHash: Hex
  wallet: string
  deprizeId: number
  chainId: number
  mintAddress: string
  issuedAt: string
  deadline: string
  /** Null only for bypassed (non-prod) permits, e.g. localhost with no geo headers. */
  country: string | null
  region: string | null
  ipHash: string
  connectionKind: ConnectionKind
  eligibilityReason: EligibilityReason
  termsVersion: string
  attestations: DePrizeAttestations
}

export function permitRecordKey(recordId: string): string {
  return `deprize:permit:record:${recordId}`
}

export function permitHistoryKey(): string {
  return 'deprize:permit:history'
}

export function permitByWalletKey(wallet: string): string {
  return `deprize:permit:by-wallet:${wallet.toLowerCase()}`
}

export function permitByHashKey(permitHash: string): string {
  return `deprize:permit:by-hash:${permitHash.toLowerCase()}`
}

export function buildPermitIssuanceRecord(args: {
  wallet: Hex
  deprizeId: bigint
  deadline: bigint
  chainId: number
  mintAddress: Hex
  issuedAt: string
  country: string | null
  region: string | null
  ipHash: string
  connectionKind: ConnectionKind
  eligibilityReason: EligibilityReason
  termsVersion: string
  attestations: DePrizeAttestations
}): PermitIssuanceRecord {
  const permitHash = hashCompliancePermit({
    wallet: args.wallet,
    deprizeId: args.deprizeId,
    deadline: args.deadline,
    chainId: args.chainId,
    mintAddress: args.mintAddress,
  })
  return {
    recordId: newRecordId(),
    permitHash,
    wallet: args.wallet,
    deprizeId: Number(args.deprizeId),
    chainId: args.chainId,
    mintAddress: args.mintAddress,
    issuedAt: args.issuedAt,
    deadline: args.deadline.toString(),
    country: args.country,
    region: args.region,
    ipHash: args.ipHash,
    connectionKind: args.connectionKind,
    eligibilityReason: args.eligibilityReason,
    termsVersion: args.termsVersion,
    attestations: args.attestations,
  }
}

export async function recordPermitIssuance(record: PermitIssuanceRecord): Promise<boolean> {
  return execCompliancePipeline((pipeline) => {
    pipeline.set(permitRecordKey(record.recordId), record)
    pipeline.lpush(permitHistoryKey(), record.recordId)
    pipeline.lpush(permitByWalletKey(record.wallet), record.recordId)
    pipeline.lpush(permitByHashKey(record.permitHash), record.recordId)
  })
}

function newRecordId(): string {
  const cryptoApi = globalThis.crypto
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID()
  }
  return `permit-${Date.now()}-${Math.random().toString(16).slice(2)}`
}
