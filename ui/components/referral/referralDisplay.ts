import type { ReferralOverview } from '@/lib/citizen/referralClient'
import type { ReferralSummaryStatus } from '@/lib/citizen/referralTrial'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'

export type ReferredFriend = ReferralOverview['referrals'][number]

export const STATUS_LABEL: Record<ReferralSummaryStatus, string> = {
  trial: 'On their free month',
  ended: 'Free month ended',
  pending: 'Paying member, your reward is on the way',
  paid: 'Paying member, you got paid',
}

export function friendName(friend: ReferredFriend): string {
  return friend.name || 'New Citizen'
}

export function friendHref(friend: ReferredFriend): string {
  return `/citizen/${
    friend.name ? generatePrettyLinkWithId(friend.name, friend.citizenId) : friend.citizenId
  }`
}

export function formatDate(seconds: number, withYear = false): string {
  return new Date(seconds * 1000).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(withYear ? { year: 'numeric' } : {}),
  })
}

export function isPayingMember(friend: ReferredFriend): boolean {
  return friend.status === 'paid' || friend.status === 'pending'
}

/** For when today's ETH price didn't load, so an amount never shows as unknown. */
export function formatEth(wei: string): string {
  return `${Number((Number(wei) / 1e18).toFixed(4))} ETH`
}
