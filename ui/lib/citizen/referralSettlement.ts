import CitizenABI from 'const/abis/Citizen.json'
import WhitelistABI from 'const/abis/Whitelist.json'
import {
  CITIZEN_ADDRESSES,
  CITIZEN_DISCOUNTLIST_ADDRESSES,
  DEFAULT_CHAIN_V5,
  DEPLOYED_ORIGIN,
} from 'const/config'
import { getContract, readContract } from 'thirdweb'
import { ethers5Adapter } from 'thirdweb/adapters/ethers5'
import { sendReferralNeedsReviewEmail, sendReferralPaidEmail } from '@/lib/citizen/referralEmail'
import {
  claimReferralPayout,
  keepReferralClaim,
  listOpenReferrals,
  markReferralHeld,
  readReferral,
  readReferrerEmail,
  recordReferral,
  takeDailySlot,
  takeHeldReferrals,
  writeReferral,
} from '@/lib/citizen/referralStore'
import {
  buildReferralRecord,
  decideReferral,
  MAX_REFERRAL_PAYOUTS_PER_DAY,
  type ReferralRecord,
} from '@/lib/citizen/referralTrial'
import { getHSMAddress, isHSMAvailable, sendEthFromHSM } from '@/lib/google/hsm-signer'
import { L2_GAS_BUDGET_WEI } from '@/lib/rpc/gasBudget'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { serverClient } from '@/lib/thirdweb/serverClient'

const chain = DEFAULT_CHAIN_V5
const chainSlug = getChainSlug(chain)
const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60

function citizenContract() {
  return getContract({
    client: serverClient,
    chain,
    address: CITIZEN_ADDRESSES[chainSlug],
    abi: CitizenABI as any,
  })
}

/** Treasury price of one year for a wallet. */
export async function readYearPriceWei(address: string): Promise<bigint> {
  const price: any = await readContract({
    contract: citizenContract(),
    method: 'getRenewalPrice' as string,
    params: [address, ONE_YEAR_SECONDS],
  })
  return BigInt(price)
}

/** Throws on a failed read, so an RPC error is never mistaken for an answer. */
async function readReferralState(record: ReferralRecord) {
  const listAddress = CITIZEN_DISCOUNTLIST_ADDRESSES[chainSlug]
  if (!listAddress) throw new Error('DiscountList address is not configured')
  // Listed first, expiry second. The other way around, free time added in
  // between would look like a trial that was set up as intended.
  const [onDiscountList, yearPriceWei] = await Promise.all([
    readContract({
      contract: getContract({
        client: serverClient,
        chain,
        address: listAddress,
        abi: WhitelistABI as any,
      }),
      method: 'isWhitelisted' as string,
      params: [record.address],
    }),
    readYearPriceWei(record.address),
  ])
  const expiresAt = await readContract({
    contract: citizenContract(),
    method: 'expiresAt' as string,
    params: [BigInt(record.tokenId)],
  })
  return {
    expiresAt: Number(expiresAt),
    onDiscountList: Boolean(onDiscountList),
    yearPriceWei,
  }
}

export type SettleOutcome = {
  status: ReferralRecord['status'] | 'none'
  /** Set when the reward is owed but could not be sent this time. */
  blocked?: string
}

/**
 * Bring one referral up to date and pay it if the yearly payment has landed.
 * Safe to call at any time, from anywhere: the state comes from the chain and
 * the payout is claimed once, before any ETH is sent.
 */
export async function settleReferral(address: string): Promise<SettleOutcome> {
  let record = await readReferral(address)
  if (!record) return { status: 'none' }

  if (record.status === 'open') {
    const nowSeconds = Math.floor(Date.now() / 1000)
    const decision = decideReferral({
      record,
      nowSeconds,
      ...(await readReferralState(record)),
    })
    if (decision.next === 'wait') return { status: 'open' }
    if (decision.next === 'confirm') {
      await writeReferral({ ...record, confirmedAt: nowSeconds, updatedAt: nowSeconds }, false)
      return { status: 'open' }
    }
    if (decision.next === 'close') {
      await writeReferral({ ...record, status: 'closed', updatedAt: nowSeconds }, true)
      return { status: 'closed' }
    }
    // Saved before paying, so a reward that has to wait for funds or for
    // tomorrow's limit is still owed later.
    record = {
      ...record,
      status: decision.next,
      rewardWei: decision.rewardWei.toString(),
      ...(decision.next === 'review' ? { reason: decision.reason } : {}),
      updatedAt: nowSeconds,
    }
    await writeReferral(record, decision.next === 'review')
    if (decision.next === 'review') {
      await markReferralHeld(record.address)
      await sendReferralNeedsReviewEmail({
        status: 'review',
        reason: decision.reason,
        referrer: record.referrer,
        address: record.address,
        tokenId: record.tokenId,
        rewardWei: decision.rewardWei.toString(),
      })
      return { status: 'review' }
    }
  }

  // A send that never reported back. Only a person can tell if it went out.
  if (record.status === 'sending') {
    const stuck = Math.floor(Date.now() / 1000) - record.updatedAt > 15 * 60
    return { status: 'sending', ...(stuck ? { blocked: 'payout_outcome_unknown' } : {}) }
  }
  if (record.status !== 'due' || !record.rewardWei) return { status: record.status }
  return payReferral(record, BigInt(record.rewardWei))
}

async function payReferral(record: ReferralRecord, rewardWei: bigint): Promise<SettleOutcome> {
  if (!isHSMAvailable()) return { status: 'due', blocked: 'payout_wallet_unavailable' }
  const provider = ethers5Adapter.provider.toEthers({ client: serverClient, chain })
  const balance = BigInt((await provider.getBalance(await getHSMAddress())).toString())
  if (balance < rewardWei + L2_GAS_BUDGET_WEI) {
    return { status: 'due', blocked: 'payout_wallet_needs_funds' }
  }
  if (!(await takeDailySlot('payouts', MAX_REFERRAL_PAYOUTS_PER_DAY))) {
    return { status: 'due', blocked: 'daily_payout_limit' }
  }
  if (!(await claimReferralPayout(record.address))) return { status: 'sending' }

  const stamp = () => Math.floor(Date.now() / 1000)
  await writeReferral({ ...record, status: 'sending', updatedAt: stamp() }, false)

  let payoutTx: string
  try {
    payoutTx = await sendEthFromHSM(record.referrer, rewardWei, chain.id)
  } catch (err: any) {
    const reason = String(err?.message ?? err).slice(0, 200)
    console.error(`[citizen-referral] payout for ${record.address} failed:`, err)
    await writeReferral({ ...record, status: 'failed', reason, updatedAt: stamp() }, true)
    await markReferralHeld(record.address)
    await sendReferralNeedsReviewEmail({
      status: 'failed',
      reason,
      referrer: record.referrer,
      address: record.address,
      tokenId: record.tokenId,
      rewardWei: rewardWei.toString(),
    })
    return { status: 'failed' }
  }

  await writeReferral({ ...record, status: 'paid', payoutTx, updatedAt: stamp() }, true)
  // The money has moved and is recorded. The email is a courtesy on top.
  try {
    await sendReferralPaidEmail({
      to: await readReferrerEmail(record.referrer),
      rewardWei: rewardWei.toString(),
      payoutTx,
      origin: DEPLOYED_ORIGIN,
    })
  } catch (err) {
    console.error('[citizen-referral] reward email lookup failed:', err)
  }
  return { status: 'paid' }
}

/**
 * Credit a freshly minted trial to the citizen whose link was used. Never
 * throws: the friend already has their membership, whatever happens here.
 */
export async function creditReferral(
  minted: { address: string; tokenId: string; mintedAt: number },
  referral: { referrer: string; userId: string }
): Promise<void> {
  await keepReferralClaim(referral.userId, minted.address).catch((err) =>
    console.error(`[citizen-referral] could not keep the claim for ${minted.address}:`, err)
  )
  try {
    // The first credit stands. A second request for the same wallet must not
    // replace it or reopen one that was already paid.
    if (await readReferral(minted.address)) return
    await recordReferral(buildReferralRecord({ ...minted, ...referral }))
  } catch (err) {
    // Without this record the referrer is never paid, so log enough to add it
    // by hand.
    console.error(
      `[citizen-referral] record failed: referrer=${referral.referrer} ` +
        `citizen=${minted.address} token=${minted.tokenId}`,
      err
    )
  }
}

/**
 * See a settled trial at its intended length, which a reward depends on. The
 * hourly job does it if this read fails.
 */
export async function confirmReferral(address: string): Promise<void> {
  await settleReferral(address).catch((err) =>
    console.warn(`[citizen-referral] could not confirm the referral for ${address}:`, err)
  )
}

export type SettleReport = {
  checked: number
  paid: number
  problems: { address: string; problem: string }[]
}

/** Check every open referral. Stops early when `deadlineMs` is near. */
export async function settleOpenReferrals(deadlineMs: number): Promise<SettleReport> {
  const report: SettleReport = { checked: 0, paid: 0, problems: [] }
  // Rewards held since the last run, whichever request held them. They are
  // reported once, which posts them to Discord.
  for (const address of await takeHeldReferrals()) {
    report.problems.push({ address, problem: 'reward_held_see_email_to_info@moondao.com' })
  }
  const addresses = await listOpenReferrals()
  // The set has no order, so start somewhere new each run. A run that hits its
  // deadline then cannot starve the same people every time.
  const offset = addresses.length ? Math.floor(Math.random() * addresses.length) : 0
  const queue = [...addresses.slice(offset), ...addresses.slice(0, offset)]

  // One at a time: payouts share a wallet and its nonce.
  for (const address of queue) {
    if (Date.now() >= deadlineMs) break
    try {
      const outcome = await settleReferral(address)
      report.checked++
      if (outcome.status === 'paid') report.paid++
      if (outcome.blocked) report.problems.push({ address, problem: outcome.blocked })
    } catch (err: any) {
      report.problems.push({ address, problem: String(err?.message ?? err).slice(0, 200) })
    }
  }
  return report
}
