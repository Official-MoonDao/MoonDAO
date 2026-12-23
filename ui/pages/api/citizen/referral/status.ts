import { authMiddleware } from 'middleware/authMiddleware'
import { rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { readCitizenProfiles, type CitizenProfile } from '@/lib/citizen/inviter'
import { readReferralCaller } from '@/lib/citizen/referralCaller'
import { readYearPriceWei } from '@/lib/citizen/referralSettlement'
import {
  listReferralsBy,
  referralStorageAvailable,
  rememberReferrerEmail,
} from '@/lib/citizen/referralStore'
import { referralRewardWei, summarizeReferral } from '@/lib/citizen/referralTrial'

const PRICE_ADDRESS = '0x0000000000000000000000000000000000000001'

/**
 * GET what the signed-in citizen's referral link has done: who joined, what
 * was earned, and what one yearly signup pays today. Names and pictures come from
 * the public citizen profiles.
 */
async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
  res.setHeader('Cache-Control', 'private, no-store')
  if (!referralStorageAvailable()) {
    return res.status(503).json({ error: 'Referrals are unavailable right now.' })
  }
  const caller = await readReferralCaller(req)
  if (!caller) return res.status(401).json({ error: 'Unauthorized' })

  try {
    if (caller.email) {
      await rememberReferrerEmail(caller.wallets, caller.email).catch((err) =>
        console.warn('[citizen-referral] could not store email:', err)
      )
    }
    const [yearPriceWei, ...lists] = await Promise.all([
      readYearPriceWei(PRICE_ADDRESS).catch(() => null),
      ...caller.wallets.map((wallet) => listReferralsBy(wallet)),
    ])
    const nowSeconds = Math.floor(Date.now() / 1000)
    let earnedWei = BigInt(0)
    const records = lists.flat().sort((a, b) => b.startedAt - a.startedAt)
    const profiles = await readCitizenProfiles(records.map((record) => record.tokenId)).catch(
      (err) => {
        console.warn('[citizen-referral] could not read profiles:', err)
        return new Map<string, CitizenProfile>()
      }
    )
    const referrals = records.map((record) => {
      if (record.status === 'paid') earnedWei += BigInt(record.rewardWei ?? '0')
      const profile = profiles.get(record.tokenId)
      return {
        citizenId: record.tokenId,
        name: profile?.name ?? '',
        image: profile?.image ?? '',
        startedAt: record.startedAt,
        trialEndsAt: record.trialEndsAt,
        status: summarizeReferral(record, nowSeconds),
        rewardWei: record.status === 'paid' ? record.rewardWei ?? null : null,
        payoutTx: record.payoutTx ?? null,
        paidAt: record.status === 'paid' ? record.updatedAt : null,
      }
    })
    return res.status(200).json({
      rewardWei: yearPriceWei === null ? null : referralRewardWei(yearPriceWei).toString(),
      earnedWei: earnedWei.toString(),
      referrals,
    })
  } catch (err) {
    console.error('[citizen-referral] status failed:', err)
    return res.status(503).json({ error: 'Referrals are unavailable right now.' })
  }
}

export default withMiddleware(handler, rateLimit, authMiddleware)
