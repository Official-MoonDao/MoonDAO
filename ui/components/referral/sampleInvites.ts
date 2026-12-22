import type { ReferralOverview } from '@/lib/citizen/referralClient'

/** Made-up friends for looking at the invite page in local development. */
export function sampleInvites(nowSeconds: number): ReferralOverview {
  const reward = '13500000000000000'
  const friend = (
    citizenId: string,
    name: string,
    joinedDaysAgo: number,
    status: ReferralOverview['referrals'][number]['status'],
    paidDaysAgo?: number
  ): ReferralOverview['referrals'][number] => {
    const startedAt = nowSeconds - joinedDaysAgo * 86400
    return {
      citizenId,
      name,
      image: '',
      startedAt,
      trialEndsAt: startedAt + 30 * 86400,
      status,
      rewardWei: status === 'paid' ? reward : null,
      paidAt: paidDaysAgo === undefined ? null : nowSeconds - paidDaysAgo * 86400,
      payoutTx: status === 'paid' ? '0xsample' : null,
    }
  }
  return {
    rewardWei: reward,
    earnedWei: String(BigInt(reward) * BigInt(2)),
    referrals: [
      friend('9001', 'Maya Sample', 2, 'trial'),
      friend('9002', 'Theo Example', 9, 'trial'),
      friend('9003', 'Priya Sample', 24, 'trial'),
      friend('9004', 'Jonas Example', 31, 'pending'),
      friend('9005', 'Lena Sample', 46, 'paid', 18),
      friend('9006', 'Marcus Example', 58, 'ended'),
      friend('9007', 'Sofia Sample', 74, 'paid', 45),
      friend('9008', 'Owen Example', 90, 'ended'),
    ],
  }
}
