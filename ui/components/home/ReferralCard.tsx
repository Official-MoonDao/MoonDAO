import Link from 'next/link'
import type { ReferralOverview } from '@/lib/citizen/referralClient'
import home from '@/components/home/citizen/CitizenHome.module.css'
import InviterAvatar from '@/components/referral/InviterAvatar'
import styles from '@/components/referral/Referral.module.css'
import ReferralShare from '@/components/referral/ReferralShare'
import {
  formatDate,
  formatEth,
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
      <Link href={friendHref(referral)} className={styles.cardFriend}>
        <InviterAvatar name={name} image={referral.image} size={44} />
        <span className="min-w-0">
          <b>{name}</b>
          <span className={referral.status === 'paid' ? styles.good : styles.soft}>
            {STATUS_LABEL[referral.status]}
          </span>
        </span>
        <span className={`${styles.soft} whitespace-nowrap`}>{formatDate(referral.startedAt)}</span>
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
    <section data-testid="referral-card" className={styles.card}>
      <h2 className={home.title}>Give a free month. Get {reward ?? 'paid'}.</h2>
      <p>
        Give your friend a free month of MoonDAO. If they become a paying member, we send you{' '}
        {reward ?? 'a reward'}. Invite as many friends as you like.
      </p>

      <ReferralShare citizenId={citizenId} name={name} />

      {referrals.length > 0 && (
        <div>
          <p className="mb-3">
            {referrals.length} joined free, {joined} became{' '}
            {joined === 1 ? 'a paying member' : 'paying members'}
            {earned ? `, ${earned} earned` : ''}
          </p>
          <ul className={styles.cardFriends}>
            {shown.map((referral) => (
              <Friend key={referral.citizenId} referral={referral} />
            ))}
          </ul>
        </div>
      )}
      <div>
        <Link href="/invite" className={styles.quiet}>
          {referrals.length > FIRST_SHOWN
            ? `See all ${referrals.length} friends, your QR code, and tips`
            : 'Get your QR code and tips'}
        </Link>
      </div>
    </section>
  )
}

/** Dashboard card with a citizen's permanent invite link and what it has earned. */
export default function ReferralCard(props: ReferralCardProps) {
  const { overview, toUsd, reward } = useReferralOverview()
  const paid = Number(overview?.earnedWei) > 0 ? String(overview?.earnedWei) : null
  return (
    <ReferralCardView
      {...props}
      overview={overview}
      reward={reward}
      earned={paid && (toUsd(paid) ?? formatEth(paid))}
    />
  )
}
