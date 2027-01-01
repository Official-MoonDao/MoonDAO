import { utils } from 'ethers'
import { isEmailAddress } from '@/lib/citizen/referralTrial'
import { getETHPrice } from '@/lib/etherscan'
import { createMoonDaoGmailTransport, opEmail } from '@/lib/nodemailer/nodemailer'

/**
 * Emails about referral rewards: one to the citizen who was paid, one to
 * MoonDAO when a reward needs a person. Sending never throws, so a mail
 * problem cannot change what happened to the reward.
 */

function formatEth(wei: string): string {
  return Number(utils.formatEther(wei)).toLocaleString('en-US', { maximumFractionDigits: 5 })
}

/** Dollars, or the exact ETH amount when no price is available. */
async function formatReward(wei: string): Promise<string> {
  const price = await getETHPrice().catch(() => 0)
  const usd = Math.round(Number(utils.formatEther(wei)) * price)
  return usd > 0 ? `$${usd}` : `${formatEth(wei)} ETH`
}

export async function sendReferralPaidEmail(input: {
  to: string | null
  rewardWei: string
  /** Missing when the checkout paid it, as part of the new member's own payment. */
  payoutTx?: string
  origin: string
}): Promise<boolean> {
  if (!isEmailAddress(input.to)) return false
  try {
    const amount = await formatReward(input.rewardWei)
    await createMoonDaoGmailTransport().sendMail({
      from: opEmail,
      to: input.to,
      subject: `Your friend became a MoonDAO member. We sent you ${amount}.`,
      text: [
        'Someone who joined with your link just became a paying member.',
        '',
        `We sent ${amount} to your MoonDAO account as a thank you.`,
        ...(input.payoutTx ? [`Receipt: https://arbiscan.io/tx/${input.payoutTx}`] : []),
        '',
        `Your link never expires and works for as many people as you like. Copy it again from your invite page: ${input.origin}/invite`,
        '',
        'MoonDAO',
      ].join('\n'),
    })
    return true
  } catch (err: any) {
    console.error('[citizen-referral] reward email failed:', err?.message || err)
    return false
  }
}

export async function sendReferralNeedsReviewEmail(input: {
  status: 'review' | 'failed'
  reason: string
  referrer: string
  address: string
  tokenId: string
  rewardWei: string
}): Promise<boolean> {
  try {
    await createMoonDaoGmailTransport().sendMail({
      from: opEmail,
      to: opEmail,
      subject: `Referral reward needs a look (${input.status})`,
      text: [
        'A citizen referral reward was not paid automatically.',
        '',
        `Status: ${input.status}`,
        `Reason: ${input.reason}`,
        `Citizen to pay: ${input.referrer}`,
        `New citizen: ${input.address} (token ${input.tokenId})`,
        `Amount: ${formatEth(input.rewardWei)} ETH`,
        '',
        input.status === 'failed'
          ? 'The send threw, so it may or may not have gone out. Check the server wallet before paying by hand.'
          : 'Nothing was sent. Pay by hand if it is owed.',
      ].join('\n'),
    })
    return true
  } catch (err: any) {
    console.error('[citizen-referral] review email failed:', err?.message || err)
    return false
  }
}
