import { GiftIcon } from '@heroicons/react/24/solid'
import Link from 'next/link'
import type { ReferralOverview } from '@/lib/citizen/referralClient'
import InviterAvatar from '@/components/referral/InviterAvatar'
import ReferralGlowStyles from '@/components/referral/ReferralGlowStyles'
import ReferralShare from '@/components/referral/ReferralShare'
import {
  formatDate,
  friendHref,
  friendName,
  isPayingMember,
  STATUS_LABEL,
  type ReferredFriend,
} from '@/components/referral/referralDisplay'
import useReferralOverview from '@/components/referral/useReferralOverview'

const FIRST_SHOWN = 3

function Friend({ referral }: { referral: ReferredFriend }) {
  const name = friendName(referral)
  return (
    <li>
      <Link
        href={friendHref(referral)}
        className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-white/[0.06]"
      >
        <InviterAvatar name={name} image={referral.image} size={40} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-white">{name}</span>
          <span
            className={`block text-xs ${
              referral.status === 'paid' ? 'text-emerald-300' : 'text-slate-300'
            }`}
          >
            {STATUS_LABEL[referral.status]}
          </span>
        </span>
        <span className="whitespace-nowrap text-xs text-slate-400">
          {formatDate(referral.startedAt)}
        </span>
      </Link>
    </li>
  )
}

type ReferralCardProps = { citizenId: string; name: string }

/** The card itself, apart from loading its numbers. */
export function ReferralCardView({
  citizenId,
  name,
  overview,
  reward,
  earned,
}: ReferralCardProps & {
  overview: ReferralOverview | null
  reward: string | null
  earned: string | null
}) {
  const referrals = overview?.referrals ?? []
  const joined = referrals.filter(isPayingMember).length
  const shown = referrals.slice(0, FIRST_SHOWN)

  return (
    <div data-testid="referral-card" className="referral-glow relative rounded-2xl p-[2px]">
      <ReferralGlowStyles />
      <div
        className="referral-ring absolute inset-0 overflow-hidden rounded-2xl"
        aria-hidden="true"
      />

      <div className="relative flex flex-col gap-4 rounded-[14px] bg-gradient-to-b from-[#1b1740] to-[#0a0c1f] p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-moon-gold/15">
            <GiftIcon className="h-6 w-6 text-moon-gold" aria-hidden="true" />
          </div>
          <h3 className="font-heading text-xl font-semibold leading-tight text-white">
            Give a free month.
            <br />
            <span className="text-moon-gold">Get {reward ?? 'paid'}.</span>
          </h3>
        </div>
        <p className="text-sm text-slate-200">
          Give your friend a free month of MoonDAO. If they become a paying member, we send you{' '}
          {reward ?? 'a reward'}. Invite as many friends as you like.
        </p>

        <ReferralShare citizenId={citizenId} name={name} />

        {referrals.length > 0 && (
          <div className="border-t border-white/10 pt-3">
            <p className="text-sm text-slate-200">
              {referrals.length} joined free, {joined} became paying{' '}
              {joined === 1 ? 'member' : 'members'}
              {earned ? `, ${earned} earned` : ''}
            </p>
            <ul className="-mx-2 mt-2 flex flex-col">
              {shown.map((referral) => (
                <Friend key={referral.citizenId} referral={referral} />
              ))}
            </ul>
          </div>
        )}
        <Link
          href="/invite"
          className="text-sm text-slate-200 underline underline-offset-4 hover:text-white"
        >
          {referrals.length > FIRST_SHOWN
            ? `See all ${referrals.length} friends, your QR code, and tips`
            : 'Get your QR code and tips'}
        </Link>
      </div>
    </div>
  )
}

/** Dashboard card with a citizen's permanent invite link and what it has earned. */
export default function ReferralCard(props: ReferralCardProps) {
  const { overview, toUsd, reward } = useReferralOverview()
  return (
    <ReferralCardView
      {...props}
      overview={overview}
      reward={reward}
      earned={toUsd(overview?.earnedWei)}
    />
  )
}
