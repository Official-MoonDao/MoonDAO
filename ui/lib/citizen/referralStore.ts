import { Redis } from '@upstash/redis'
import type { ReferralRecord } from '@/lib/citizen/referralTrial'

/**
 * Redis storage for the evergreen referral link. If Redis is not configured
 * the feature is off: reads return null and claims fail closed.
 */

const USER_PREFIX = 'citizen:referral:user:'
const RECORD_PREFIX = 'citizen:referral:trial:'
const PAYOUT_LOCK_PREFIX = 'citizen:referral:payout:'
const REFERRER_PREFIX = 'citizen:referral:by:'
const EMAIL_PREFIX = 'citizen:referral:email:'
const DAY_PREFIX = 'citizen:referral:day:'
/** Wallets whose referral still needs the settlement job. */
const OPEN_KEY = 'citizen:referral:open'
/** Held rewards the hourly job has not reported yet. */
const HELD_KEY = 'citizen:referral:held'

const RECORD_TTL_SECONDS = 3 * 365 * 24 * 60 * 60
/**
 * A trial that is being minted holds its claim this long. If the request dies
 * the person can try again, and the contract still refuses a second mint to
 * the same wallet.
 */
const CLAIM_TTL_SECONDS = 10 * 60
const DAY_COUNTER_TTL_SECONDS = 2 * 24 * 60 * 60
const MAX_LISTED = 500

let redis: Redis | null = null

function getRedis(): Redis | null {
  if (redis) return redis
  const url = process.env.UPSTASH_REDIS_URL
  const token = process.env.UPSTASH_REDIS_TOKEN
  if (!url || !token) return null
  redis = new Redis({ url, token })
  return redis
}

export function referralStorageAvailable(): boolean {
  return getRedis() !== null
}

export type DailyCounter = 'trials' | 'gas' | 'payouts'

/** Take one of today's slots. False when the day is full or Redis failed. */
export async function takeDailySlot(counter: DailyCounter, max: number): Promise<boolean> {
  const client = getRedis()
  if (!client) return false
  try {
    const key = `${DAY_PREFIX}${counter}:${new Date().toISOString().slice(0, 10)}`
    const count = await client.incr(key)
    if (count === 1) await client.expire(key, DAY_COUNTER_TTL_SECONDS)
    return count <= max
  } catch (err) {
    console.error(`[citizen-referral] failed to take a ${counter} slot:`, err)
    return false
  }
}

/** Whether this account has used, or is right now using, its one trial. Throws on Redis errors. */
export async function hasClaimedReferralTrial(userId: string): Promise<boolean> {
  const client = getRedis()
  if (!client) throw new Error('Referral storage is not configured')
  return (await client.exists(`${USER_PREFIX}${userId}`)) > 0
}

/** Claim this account's one trial. True only for the first caller. */
export async function claimReferralTrial(userId: string, address: string): Promise<boolean> {
  const client = getRedis()
  if (!client || !userId || !address) return false
  const wrote = await client.set(`${USER_PREFIX}${userId}`, address.toLowerCase(), {
    nx: true,
    ex: CLAIM_TTL_SECONDS,
  })
  return wrote === 'OK'
}

/** Give the trial back after a mint that did not happen. */
export async function releaseReferralTrial(userId: string): Promise<void> {
  const client = getRedis()
  if (!client || !userId) return
  try {
    await client.del(`${USER_PREFIX}${userId}`)
  } catch (err) {
    console.warn('[citizen-referral] failed to release a claim; it expires on its own:', err)
  }
}

/** Make the claim permanent. Called for every minted trial, credited or not. */
export async function keepReferralClaim(userId: string, address: string): Promise<void> {
  const client = getRedis()
  if (!client) throw new Error('Referral storage is not configured')
  await client.set(`${USER_PREFIX}${userId}`, address.toLowerCase(), { ex: RECORD_TTL_SECONDS })
}

/** Store a freshly minted trial and queue it for the settlement job. */
export async function recordReferral(record: ReferralRecord): Promise<void> {
  const client = getRedis()
  if (!client) throw new Error('Referral storage is not configured')
  await client.set(`${RECORD_PREFIX}${record.address}`, record, { ex: RECORD_TTL_SECONDS })
  await client.sadd(OPEN_KEY, record.address)
  await client.zadd(`${REFERRER_PREFIX}${record.referrer}`, {
    score: record.startedAt,
    member: record.address,
  })
}

export async function readReferral(address: string): Promise<ReferralRecord | null> {
  const client = getRedis()
  if (!client || !address) return null
  return (await client.get<ReferralRecord>(`${RECORD_PREFIX}${address.toLowerCase()}`)) ?? null
}

/** Save a new status. `done` takes the referral out of the settlement job. */
export async function writeReferral(record: ReferralRecord, done: boolean): Promise<void> {
  const client = getRedis()
  if (!client) throw new Error('Referral storage is not configured')
  await client.set(`${RECORD_PREFIX}${record.address}`, record, { ex: RECORD_TTL_SECONDS })
  if (done) await client.srem(OPEN_KEY, record.address)
}

export async function listOpenReferrals(): Promise<string[]> {
  const client = getRedis()
  if (!client) return []
  return (await client.smembers(OPEN_KEY)) ?? []
}

/** Queue a held reward for the next alert. Never throws: the email covers it too. */
export async function markReferralHeld(address: string): Promise<void> {
  try {
    await getRedis()?.sadd(HELD_KEY, address.toLowerCase())
  } catch (err) {
    console.error(`[citizen-referral] could not queue the alert for ${address}:`, err)
  }
}

/** Held rewards that have not been reported, removed as they are read. */
export async function takeHeldReferrals(): Promise<string[]> {
  const client = getRedis()
  if (!client) return []
  const addresses = (await client.smembers(HELD_KEY)) ?? []
  for (const address of addresses) await client.srem(HELD_KEY, address)
  return addresses
}

/**
 * Claim the one payout a referral can ever have. Never released, so a send
 * whose outcome is unknown cannot be repeated.
 */
export async function claimReferralPayout(address: string): Promise<boolean> {
  const client = getRedis()
  if (!client) return false
  const wrote = await client.set(
    `${PAYOUT_LOCK_PREFIX}${address.toLowerCase()}`,
    { at: Date.now() },
    { nx: true, ex: RECORD_TTL_SECONDS }
  )
  return wrote === 'OK'
}

/** People who joined through this citizen's link, newest first. */
export async function listReferralsBy(referrer: string): Promise<ReferralRecord[]> {
  const client = getRedis()
  if (!client || !referrer) return []
  const addresses = await client.zrange<string[]>(
    `${REFERRER_PREFIX}${referrer.toLowerCase()}`,
    0,
    MAX_LISTED - 1,
    { rev: true }
  )
  if (!addresses?.length) return []
  const rows = await client.mget<(ReferralRecord | null)[]>(
    ...addresses.map((address) => `${RECORD_PREFIX}${address}`)
  )
  return rows.filter((row): row is ReferralRecord => Boolean(row))
}

/** Remember where to tell a citizen they were paid. Written when they open their card. */
export async function rememberReferrerEmail(
  wallets: readonly string[],
  email: string
): Promise<void> {
  const client = getRedis()
  if (!client || !email) return
  await Promise.all(
    wallets.map((wallet) =>
      client.set(`${EMAIL_PREFIX}${wallet.toLowerCase()}`, email, { ex: RECORD_TTL_SECONDS })
    )
  )
}

export async function readReferrerEmail(wallet: string): Promise<string | null> {
  const client = getRedis()
  if (!client || !wallet) return null
  return (await client.get<string>(`${EMAIL_PREFIX}${wallet.toLowerCase()}`)) ?? null
}
