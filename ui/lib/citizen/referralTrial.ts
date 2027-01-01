/**
 * Pure rules for the evergreen referral link.
 *
 * Every citizen has one permanent link. Whoever joins through it gets a free
 * one-month citizenship, minted on chain by the same path as an operator trial
 * invite. If that person then pays for a year, the citizen who referred them
 * gets a reward in ETH: what CitizenCheckoutV3 sets once it is open, and half
 * of the treasury price of a year until then. V3 usually pays it itself.
 *
 * The link is an invite token that is never used up: `ref-<wallet>`. It is not
 * a secret. What limits it is one trial per account, one citizenship per
 * wallet (enforced by the contract) and a daily cap.
 *
 * Nothing here touches Redis or a chain, so every rule can be unit tested.
 */
import { DAY_SECONDS, trialSeconds, type TrialDays } from '@/lib/citizen/trialInvite'
import { isIdOnlyLink } from '@/lib/subscription/pretty-links'

export const REFERRAL_TRIAL_DAYS: TrialDays = 30

/** How long after the trial starts a yearly payment still pays the referrer. */
export const REFERRAL_WINDOW_SECONDS = 365 * DAY_SECONDS

/**
 * Coverage that counts as "paid for a year". Slightly under 365 days so a
 * settlement job that is down for two weeks does not lose anyone's reward. It
 * stays above 335 days, which is what a trial has left over when the recipient
 * revokes the relayer approval and keeps the free year.
 */
export const PAID_YEAR_SECONDS = 350 * DAY_SECONDS

/**
 * How far past the planned end a trial may be when it is confirmed. Covers a
 * trial that a retry finished setting up a little late.
 */
export const TRIAL_END_SLACK_SECONDS = 3 * DAY_SECONDS

/** Referrer's share of the treasury price, in parts per ten thousand. */
export const REFERRAL_REWARD_BPS = 5000
const BPS_DENOMINATOR = 10000

/** Ceilings on what this feature may spend from the server wallet. */
export const MAX_REFERRAL_REWARD_WEI = BigInt('50000000000000000') // 0.05 ETH
export const MAX_REFERRAL_PAYOUTS_PER_DAY = 20
export const MAX_REFERRAL_TRIALS_PER_DAY = 50
/** Gas top-ups happen before the mint, so they need their own cap. */
export const MAX_REFERRAL_GAS_TOPUPS_PER_DAY = 100

const TOKEN_PATTERN = /^ref-(0x(?!0{40}$)[a-fA-F0-9]{40})$/

export function referralToken(wallet: string): string {
  return `ref-${wallet}`
}

/** The referrer in an evergreen token, lowercase, or null for any other invite. */
export function referrerFromToken(token: unknown): string | null {
  if (typeof token !== 'string') return null
  return TOKEN_PATTERN.exec(token.trim())?.[1].toLowerCase() ?? null
}

/** `ryan-42`. Only the id matters; the name is there for people to read. */
export function inviteSlug(citizen: { id: string | number; name: string }): string {
  if (isIdOnlyLink(citizen.id)) return String(citizen.id)
  const name = citizen.name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40)
    .replace(/^-+|-+$/g, '')
  return name ? `${name}-${citizen.id}` : String(citizen.id)
}

export function citizenIdFromSlug(slug: string): number | null {
  const id = /(?:^|-)(\d{1,9})$/.exec(slug)?.[1]
  return id === undefined ? null : Number(id)
}

/** The link a citizen shares. It opens their personal invite page. */
export function inviteLink(origin: string, citizen: { id: string | number; name: string }): string {
  return `${origin.replace(/\/$/, '')}/invite/${inviteSlug(citizen)}`
}

export type ReferralStatus =
  /** On the free month, or lapsed but still inside the window. */
  | 'open'
  /** Paid for a year. The reward is owed and not sent yet. */
  | 'due'
  /** Claimed and about to be sent. Also what a crashed send leaves behind. */
  | 'sending'
  | 'paid'
  /** The send threw. The outcome is unknown, so it is never retried. */
  | 'failed'
  /** Owed, but the amount needs a person to look at it. */
  | 'review'
  /** The window ended without a yearly payment. */
  | 'closed'

export type ReferralRecord = {
  /** Wallet that received the trial citizenship, lowercase. */
  address: string
  tokenId: string
  /** Citizen who shared the link, lowercase. */
  referrer: string
  /** Privy user id of the person on the trial. */
  userId: string
  /** Unix seconds. */
  startedAt: number
  trialEndsAt: number
  status: ReferralStatus
  /**
   * When the trial was seen in its final state: about 30 days long and off the
   * DiscountList. From then on the contract only adds time that is paid for in
   * full. Nothing is paid out without it.
   */
  confirmedAt?: number
  rewardWei?: string
  payoutTx?: string
  reason?: string
  updatedAt: number
}

export function buildReferralRecord(input: {
  address: string
  tokenId: string
  referrer: string
  userId: string
  mintedAt: number
}): ReferralRecord {
  return {
    address: input.address.toLowerCase(),
    tokenId: input.tokenId,
    referrer: input.referrer.toLowerCase(),
    userId: input.userId,
    startedAt: input.mintedAt,
    trialEndsAt: input.mintedAt + trialSeconds(REFERRAL_TRIAL_DAYS),
    status: 'open',
    updatedAt: input.mintedAt,
  }
}

/** Half of the treasury share, truncated the way Solidity would. */
export function referralRewardWei(yearPriceWei: bigint): bigint {
  if (yearPriceWei <= BigInt(0)) return BigInt(0)
  return (yearPriceWei * BigInt(REFERRAL_REWARD_BPS)) / BigInt(BPS_DENOMINATOR)
}

/**
 * Whether the trial member has bought a year since the trial.
 *
 * The contract only extends an expiry when the full price for that time is
 * paid, unless the wallet is on the DiscountList. So for a confirmed trial,
 * time beyond both the trial and now is proof of payment, whichever page,
 * token or wallet paid.
 * Counting from now stops a tiny late renewal from looking like a year.
 */
export function hasPaidForYear(input: {
  expiresAt: number
  trialEndsAt: number
  nowSeconds: number
  onDiscountList: boolean
}): boolean {
  if (input.onDiscountList) return false
  const from = Math.max(input.nowSeconds, input.trialEndsAt)
  return input.expiresAt - from >= PAID_YEAR_SECONDS
}

export type ReferralDecision =
  | { next: 'wait' }
  /** The trial is set up as intended. Remember that, then wait. */
  | { next: 'confirm' }
  | { next: 'close' }
  | { next: 'due'; rewardWei: bigint }
  | { next: 'review'; rewardWei: bigint; reason: string }

/** What to do with one open referral, given its state on chain. */
export function decideReferral(input: {
  record: Pick<ReferralRecord, 'startedAt' | 'trialEndsAt' | 'confirmedAt'>
  nowSeconds: number
  expiresAt: number
  onDiscountList: boolean
  yearPriceWei: bigint
  /** The reward CitizenCheckoutV3 sets, when this person paid through it. */
  checkoutRewardWei?: bigint
  /**
   * The same reward, whoever this person paid. With the price lock on, half of
   * the NFT contract's own price is twice as much as V3 pays.
   */
  maxRewardWei?: bigint
}): ReferralDecision {
  const paid = hasPaidForYear({
    expiresAt: input.expiresAt,
    trialEndsAt: input.record.trialEndsAt,
    nowSeconds: input.nowSeconds,
    onDiscountList: input.onDiscountList,
  })
  if (!paid) {
    const asIntended =
      !input.onDiscountList &&
      input.expiresAt > 0 &&
      input.expiresAt <= input.record.trialEndsAt + TRIAL_END_SLACK_SECONDS
    if (asIntended && !input.record.confirmedAt) return { next: 'confirm' }
    return input.nowSeconds > input.record.startedAt + REFERRAL_WINDOW_SECONDS
      ? { next: 'close' }
      : { next: 'wait' }
  }
  const half = referralRewardWei(input.yearPriceWei)
  const max = input.maxRewardWei ?? half
  const rewardWei = input.checkoutRewardWei ?? (half > max ? max : half)
  if (rewardWei <= BigInt(0)) return { next: 'review', rewardWei, reason: 'price_unavailable' }
  // While a trial is being set up the wallet can add time for free, so an
  // expiry that was already long the first time we looked proves nothing.
  if (!input.record.confirmedAt) return { next: 'review', rewardWei, reason: 'trial_not_confirmed' }
  if (rewardWei > MAX_REFERRAL_REWARD_WEI) {
    return { next: 'review', rewardWei, reason: 'reward_above_ceiling' }
  }
  return { next: 'due', rewardWei }
}

/** What a referrer sees for one person. */
export type ReferralSummaryStatus = 'trial' | 'ended' | 'pending' | 'paid'

export function summarizeReferral(
  record: Pick<ReferralRecord, 'status' | 'trialEndsAt'>,
  nowSeconds: number
): ReferralSummaryStatus {
  if (record.status === 'paid') return 'paid'
  if (record.status === 'closed') return 'ended'
  if (record.status !== 'open') return 'pending'
  return nowSeconds < record.trialEndsAt ? 'trial' : 'ended'
}

const EMAIL_PATTERN = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/

export function isEmailAddress(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 254 && EMAIL_PATTERN.test(value)
}

/**
 * The email a person signed in to Privy with, if any. An email login wins over
 * one that came along with a social login. Wallet-only accounts have none.
 */
export function emailFromPrivyRecord(record: unknown): string | null {
  const accounts = (record as { linked_accounts?: unknown } | null)?.linked_accounts
  if (!Array.isArray(accounts)) return null
  let social: string | null = null
  for (const account of accounts) {
    if (!account || typeof account !== 'object') continue
    const item = account as { type?: unknown; address?: unknown; email?: unknown }
    if (item.type === 'email' && isEmailAddress(item.address)) {
      return item.address.trim().toLowerCase()
    }
    if (!social && typeof item.type === 'string' && item.type.endsWith('_oauth')) {
      if (isEmailAddress(item.email)) social = item.email.trim().toLowerCase()
    }
  }
  return social
}

/**
 * Whose link starts a free month: anyone who has held a citizenship, lapsed or
 * on a trial included. A new paying member is worth it whoever brought them.
 */
export function canRefer(status: 'citizen' | 'expired' | 'none' | 'error'): boolean {
  return status === 'citizen' || status === 'expired'
}
