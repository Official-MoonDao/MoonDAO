import { Redis } from '@upstash/redis'
import CitizenABI from 'const/abis/Citizen.json'
import WhitelistABI from 'const/abis/Whitelist.json'
import { CITIZEN_ADDRESSES, CITIZEN_DISCOUNTLIST_ADDRESSES, DEFAULT_CHAIN_V5 } from 'const/config'
import { getContract, prepareContractCall, readContract, sendAndConfirmTransaction } from 'thirdweb'
import {
  planTrialSettlement,
  resolveTrialDays,
  TRIAL_ENDS_KEY,
  trialPlanIsDone,
  trialSeconds,
  type TrialChainState,
  type TrialDays,
  type TrialPlan,
} from '@/lib/citizen/trialInvite'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { serverClient } from '@/lib/thirdweb/serverClient'

/**
 * Server side of the free-trial invite. See `trialInvite.ts` for the steps.
 *
 * Each redemption is recorded in Redis before the steps run and cleared once
 * they all land, so `/api/cron/citizen-trial-settle` can finish any trial
 * whose follow-up calls failed after the mint.
 */

const PENDING_KEY = 'citizen:trial:pending'
const TRIAL_GAS_PREFIX = 'citizen:trial:gas:'
const TRIAL_GAS_TTL_SECONDS = 90 * 24 * 60 * 60

export type PendingTrial = {
  address: string
  tokenId: string
  trialDays: TrialDays
  mintedAt: number
  attempts: number
  lastError?: string
}

let redis: Redis | null = null

function getRedis(): Redis | null {
  if (redis) return redis
  const url = process.env.UPSTASH_REDIS_URL
  const token = process.env.UPSTASH_REDIS_TOKEN
  if (!url || !token) return null
  redis = new Redis({ url, token })
  return redis
}

function citizenContract() {
  const chainSlug = getChainSlug(DEFAULT_CHAIN_V5)
  return getContract({
    client: serverClient,
    address: CITIZEN_ADDRESSES[chainSlug],
    abi: CitizenABI as any,
    chain: DEFAULT_CHAIN_V5,
  })
}

function discountListContract() {
  const address = CITIZEN_DISCOUNTLIST_ADDRESSES[getChainSlug(DEFAULT_CHAIN_V5)]
  if (!address) return null
  return getContract({
    client: serverClient,
    address,
    abi: WhitelistABI as any,
    chain: DEFAULT_CHAIN_V5,
  })
}

/** The relayer can only cancel the free year if the recipient approved it first. */
export async function hasTrialApproval(owner: string, operator: string): Promise<boolean> {
  const approved = await readContract({
    contract: citizenContract(),
    method: 'isApprovedForAll' as string,
    params: [owner, operator],
  })
  return Boolean(approved)
}

export async function ownedCitizenTokenId(address: string): Promise<bigint> {
  const tokenId: any = await readContract({
    contract: citizenContract(),
    method: 'getOwnedToken' as string,
    params: [address],
  })
  return BigInt(tokenId)
}

/**
 * Remember when a free month ends, so the renewal job does not treat it as a
 * paid year that is running out. Never throws: the trial matters more.
 */
async function rememberTrialEnd(trial: PendingTrial, startedAt: number): Promise<void> {
  try {
    await getRedis()?.hset(TRIAL_ENDS_KEY, {
      [trial.tokenId]: startedAt + trialSeconds(trial.trialDays),
    })
  } catch (err) {
    console.error(`[citizen-trial] could not store the end of trial ${trial.tokenId}:`, err)
  }
}

/** When this citizen's free month ends, or null if they were never on one. Throws if unreadable. */
export async function readTrialEnd(tokenId: string): Promise<number | null> {
  const client = getRedis()
  if (!client) throw new Error('Trial storage is not configured')
  const endsAt = Number(await client.hget(TRIAL_ENDS_KEY, tokenId))
  return Number.isFinite(endsAt) && endsAt > 0 ? endsAt : null
}

export async function recordPendingTrial(trial: PendingTrial): Promise<void> {
  const client = getRedis()
  if (!client) throw new Error('Trial storage is not configured')
  await client.hset(PENDING_KEY, { [trial.address.toLowerCase()]: trial })
  await rememberTrialEnd(trial, trial.mintedAt)
}

async function clearPendingTrial(address: string): Promise<void> {
  const client = getRedis()
  if (!client) return
  await client.hdel(PENDING_KEY, address.toLowerCase())
}

export async function listPendingTrials(): Promise<PendingTrial[]> {
  const client = getRedis()
  if (!client) return []
  const all = await client.hgetall<Record<string, PendingTrial>>(PENDING_KEY)
  return Object.values(all ?? {}).filter((t) => {
    const days = resolveTrialDays(t?.trialDays)
    return Boolean(t?.address && t?.tokenId) && days !== null && days !== 'invalid'
  })
}

async function readTrialState(trial: PendingTrial, operator: string): Promise<TrialChainState> {
  const list = discountListContract()
  const [expiresAt, onDiscountList, operatorApproved] = await Promise.all([
    readContract({
      contract: citizenContract(),
      method: 'expiresAt' as string,
      params: [BigInt(trial.tokenId)],
    }),
    list
      ? readContract({
          contract: list,
          method: 'isWhitelisted' as string,
          params: [trial.address],
        })
      : Promise.resolve(false),
    hasTrialApproval(trial.address, operator),
  ])
  return {
    expiresAt: Number(expiresAt),
    onDiscountList: Boolean(onDiscountList),
    operatorApproved,
  }
}

/**
 * Claim the one gas top-up an invite gets so a new wallet can sign the trial
 * approval. True only for the first caller; null when Redis is unavailable.
 */
export async function reserveTrialApprovalGas(inviteToken: string): Promise<boolean | null> {
  const client = getRedis()
  if (!client || !inviteToken) return null
  try {
    const wrote = await client.set(
      `${TRIAL_GAS_PREFIX}${inviteToken}`,
      { at: Date.now() },
      { nx: true, ex: TRIAL_GAS_TTL_SECONDS }
    )
    return wrote === 'OK'
  } catch (err) {
    console.error('[citizen-trial] gas reservation failed:', err)
    return null
  }
}

export async function releaseTrialApprovalGas(inviteToken: string): Promise<void> {
  const client = getRedis()
  if (!client || !inviteToken) return
  try {
    await client.del(`${TRIAL_GAS_PREFIX}${inviteToken}`)
  } catch {
    // The reservation expires on its own.
  }
}

export type TrialSettleResult =
  | { settled: true; plan: TrialPlan }
  | { settled: false; error: string }

/**
 * The mint receipt wait can throw after the citizen NFT is already minted.
 * Look up the token, record the trial, and settle it so the recipient is not
 * left with a free year on the DiscountList and no cron retry.
 */
export async function settleTrialAfterUnconfirmedMint(
  address: string,
  trialDays: TrialDays,
  account: any,
  /** Runs once the token is known, before the trial is settled. Must not throw. */
  onRecorded?: (pending: PendingTrial) => Promise<void>
): Promise<TrialSettleResult> {
  const tokenId = await ownedCitizenTokenId(address)
  const pending: PendingTrial = {
    address,
    tokenId: tokenId.toString(),
    trialDays,
    mintedAt: Math.floor(Date.now() / 1000),
    attempts: 0,
  }
  await recordPendingTrial(pending)
  await onRecorded?.(pending)
  return settleTrial(pending, account)
}

/**
 * Bring one trial to its final state: expiry at about `trialDays` from now and
 * the recipient off the DiscountList. Safe to call repeatedly.
 */
export async function settleTrial(trial: PendingTrial, account: any): Promise<TrialSettleResult> {
  try {
    const operator = String(account.address)
    const plan = planTrialSettlement({
      state: await readTrialState(trial, operator),
      mintedAtSeconds: trial.mintedAt,
      trialDays: trial.trialDays,
      nowSeconds: Math.floor(Date.now() / 1000),
    })
    const citizen = citizenContract()
    const tokenId = BigInt(trial.tokenId)

    if (plan.cancel) {
      await sendAndConfirmTransaction({
        transaction: prepareContractCall({
          contract: citizen,
          method: 'cancelSubscription' as string,
          params: [tokenId],
        }),
        account,
      })
    }
    if (plan.renew) {
      // Free only while the recipient is still on the DiscountList, so this
      // must run before the removal below.
      await sendAndConfirmTransaction({
        transaction: prepareContractCall({
          contract: citizen,
          method: 'renewSubscription' as string,
          params: [tokenId, BigInt(trialSeconds(trial.trialDays))],
          value: BigInt(0),
        }),
        account,
      })
      // A retry can run days after the mint, and the month counts from here.
      await rememberTrialEnd(trial, Math.floor(Date.now() / 1000))
    }
    if (plan.removeFromDiscountList) {
      const list = discountListContract()
      if (!list) throw new Error('DiscountList address is not configured')
      await sendAndConfirmTransaction({
        transaction: prepareContractCall({
          contract: list,
          method: 'removeFromWhitelist' as string,
          params: [trial.address],
        }),
        account,
      })
    }

    const after = planTrialSettlement({
      state: await readTrialState(trial, operator),
      mintedAtSeconds: trial.mintedAt,
      trialDays: trial.trialDays,
      nowSeconds: Math.floor(Date.now() / 1000),
    })
    if (!trialPlanIsDone(after)) {
      throw new Error('Trial state did not settle after sending every step')
    }
    if (plan.skippedReason) {
      console.warn(
        `[citizen-trial] ${trial.address} token ${trial.tokenId}: ${
          plan.skippedReason === 'approval_revoked'
            ? 'relayer approval was revoked, so the free year stays'
            : 'expiry changed since the mint'
        }; left as is`
      )
    }
    await clearPendingTrial(trial.address)
    return { settled: true, plan }
  } catch (err: any) {
    const error = String(err?.message ?? err).slice(0, 300)
    try {
      await recordPendingTrial({ ...trial, attempts: trial.attempts + 1, lastError: error })
    } catch (storeErr) {
      console.error('[citizen-trial] could not update pending record:', storeErr)
    }
    return { settled: false, error }
  }
}
