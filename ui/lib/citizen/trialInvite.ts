/**
 * Pure helpers for free-trial citizen invites.
 *
 * MoonDAOCitizen.mintTo always grants 365 days, so a trial is a sponsored
 * mint followed by three relayer calls on the live contract:
 *   1. cancelSubscription(tokenId)  expiry -> 0 (needs the recipient's
 *      setApprovalForAll for the relayer, signed before the mint)
 *   2. renewSubscription(tokenId, trialDays)  free while on the DiscountList
 *   3. DiscountList.removeFromWhitelist(recipient)
 * Step 3 matters most: renewSubscription has no caller check, so anyone left
 * on the DiscountList can renew for free forever.
 */

export const TRIAL_DAY_PRESETS = [30] as const

export type TrialDays = (typeof TRIAL_DAY_PRESETS)[number]

export const DAY_SECONDS = 24 * 60 * 60
export const MINT_TERM_SECONDS = 365 * DAY_SECONDS

/** Clock and block-time drift allowed when matching an expiry to the mint. */
export const EXPIRY_SLACK_SECONDS = 6 * 60 * 60

export function isTrialDays(value: number): value is TrialDays {
  return (TRIAL_DAY_PRESETS as readonly number[]).includes(value)
}

/**
 * Read a stored invite term. Missing means a regular one-year invite (null).
 * Anything else that is not a preset is corrupt.
 */
export function resolveTrialDays(value: unknown): TrialDays | null | 'invalid' {
  if (value === undefined || value === null || value === '') return null
  const numeric = typeof value === 'number' ? value : Number(value)
  if (!Number.isInteger(numeric) || !isTrialDays(numeric)) return 'invalid'
  return numeric
}

export function trialSeconds(days: TrialDays): number {
  return days * DAY_SECONDS
}

/** Redis hash of token id to the unix second its free month ends. Kept for good. */
export const TRIAL_ENDS_KEY = 'citizen:trial:ends'

/** A retried setup can end a little later than recorded. Far below a paid year. */
const FREE_MONTH_SLACK_SECONDS = 3 * DAY_SECONDS

/**
 * Whether the current term is still the free month. Paying for a year moves
 * the expiry well past the recorded end, so the member counts as paid again.
 */
export function isFreeMonthTerm(expiresAt: number, trialEndsAt: number | undefined): boolean {
  return Boolean(trialEndsAt) && expiresAt <= Number(trialEndsAt) + FREE_MONTH_SLACK_SECONDS
}

export function trialOfferLabel(days: number): string {
  return days === 30 ? '1-month free trial' : `${days}-day free trial`
}

export type TrialChainState = {
  /** Current `expiresAt(tokenId)` in seconds. */
  expiresAt: number
  /** Whether the recipient is still on the DiscountList. */
  onDiscountList: boolean
  /** Whether the recipient still lets the relayer manage their citizen NFT. */
  operatorApproved: boolean
}

export type TrialPlan = {
  cancel: boolean
  renew: boolean
  removeFromDiscountList: boolean
  /**
   * Set when the longer term is left in place: the recipient paid to extend it
   * after leaving the DiscountList, or revoked the relayer's approval so it
   * cannot be cancelled.
   */
  skippedReason?: 'expiry_changed' | 'approval_revoked'
}

/**
 * Decide which trial steps still have to run. Idempotent, so a retry after a
 * partial failure only sends what is missing.
 *
 * While the recipient is still on the DiscountList, renewSubscription is free
 * and has no caller check, so a longer expiry is not a paid extension. Reset
 * that term to the trial when the relayer is still approved. Leave a longer
 * term alone only after the wallet is already off the list, or when the
 * approval the cancel needs is gone. Always clear a remaining DiscountList
 * entry so free renewals still end.
 */
export function planTrialSettlement(input: {
  state: TrialChainState
  mintedAtSeconds: number
  trialDays: TrialDays
  nowSeconds?: number
}): TrialPlan {
  const { state, mintedAtSeconds, trialDays } = input
  const nowSeconds = input.nowSeconds ?? mintedAtSeconds
  const removeFromDiscountList = state.onDiscountList
  if (state.expiresAt === 0) {
    return { cancel: false, renew: true, removeFromDiscountList }
  }
  // A retry renews the trial from its own send time, so a term that ends
  // within one trial of now is already short enough. Cancelling it again
  // would roll the trial forward on every retry while the delist keeps failing.
  const trialEnd = Math.max(mintedAtSeconds, nowSeconds) + trialSeconds(trialDays)
  if (state.expiresAt <= trialEnd + EXPIRY_SLACK_SECONDS) {
    return { cancel: false, renew: false, removeFromDiscountList }
  }
  const freeYearEnd = mintedAtSeconds + MINT_TERM_SECONDS
  const stillFreeYear = Math.abs(state.expiresAt - freeYearEnd) <= EXPIRY_SLACK_SECONDS
  // A paid renewal can only happen after the trial wallet is off the list.
  // While listed, any longer expiry was free and must be shortened.
  if (!stillFreeYear && !state.onDiscountList) {
    return { cancel: false, renew: false, removeFromDiscountList, skippedReason: 'expiry_changed' }
  }
  if (!state.operatorApproved) {
    return {
      cancel: false,
      renew: false,
      removeFromDiscountList,
      skippedReason: 'approval_revoked',
    }
  }
  return { cancel: true, renew: true, removeFromDiscountList }
}

const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'

/**
 * Token id from the citizen `Transfer` mint log to `to`, or null. Reading it
 * from the receipt avoids an RPC read that can lag right after the mint.
 */
export function mintedTokenIdFromReceipt(
  receipt: { logs?: Array<{ address?: string; topics?: readonly string[] }> } | null | undefined,
  citizenAddress: string,
  to: string
): bigint | null {
  const toTopic = `0x${to.toLowerCase().replace(/^0x/, '').padStart(64, '0')}`
  const log = (receipt?.logs ?? []).find(
    (l) =>
      l.address?.toLowerCase() === citizenAddress.toLowerCase() &&
      l.topics?.length === 4 &&
      l.topics[0]?.toLowerCase() === TRANSFER_TOPIC &&
      l.topics[1] === `0x${'0'.repeat(64)}` &&
      l.topics[2]?.toLowerCase() === toTopic
  )
  return log?.topics ? BigInt(log.topics[3]) : null
}

export function trialPlanIsDone(plan: TrialPlan): boolean {
  return !plan.cancel && !plan.renew && !plan.removeFromDiscountList
}
