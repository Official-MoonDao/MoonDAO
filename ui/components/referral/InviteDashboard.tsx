import Link from 'next/link'
import { useEffect, useState, type ReactNode } from 'react'
import toast from 'react-hot-toast'
import {
  FREE_MONTHS_OPEN,
  FREE_MONTHS_PAUSED_MESSAGE,
  inviteOffer,
} from '@/lib/citizen/inviteOffer'
import type { ReferralOverview } from '@/lib/citizen/referralClient'
import { inviteLink, REFERRAL_WINDOW_SECONDS } from '@/lib/citizen/referralTrial'
import DirectoryShell from '@/components/directory/DirectoryShell'
import home from '@/components/home/citizen/CitizenHome.module.css'
import campaign from '@/components/join/Campaign.module.css'
import InviteQrCode from '@/components/referral/InviteQrCode'
import InviterAvatar from '@/components/referral/InviterAvatar'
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
import styles from './Referral.module.css'

const DAY_SECONDS = 86400
/** When a friend's free month is close enough to its end to be worth a message. */
const NUDGE_DAYS = 10

function CopyMessage({ text }: { text: string }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      toast.success('Message copied.')
    } catch {
      toast.error('Could not copy. Select the message and copy it by hand.')
    }
  }
  return (
    <div className={styles.message}>
      <p>{text}</p>
      <button type="button" onClick={copy} className={styles.quiet}>
        Copy message
      </button>
    </div>
  )
}

function Tip({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className={campaign.topic}>
      <h3 className={campaign.topicName}>{title}</h3>
      <div className={campaign.topicText}>{children}</div>
    </li>
  )
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className={styles.stat}>
      <dt>{label}</dt>
      <dd className={home.figure}>{value}</dd>
    </div>
  )
}

function FriendRow({
  friend,
  nowSeconds,
  toUsd,
}: {
  friend: ReferredFriend
  nowSeconds: number
  toUsd: (wei: string | null | undefined) => string | null
}) {
  const daysLeft = Math.max(0, Math.ceil((friend.trialEndsAt - nowSeconds) / DAY_SECONDS))
  const endingSoon = friend.status === 'trial' && daysLeft <= NUDGE_DAYS
  const reward = toUsd(friend.rewardWei)
  return (
    <li className={styles.friend}>
      <InviterAvatar name={friendName(friend)} image={friend.image} size={48} />
      <Link href={friendHref(friend)} className={styles.name}>
        {friendName(friend)}
      </Link>
      <p className={styles.soft}>Joined {formatDate(friend.startedAt, true)}</p>
      <div>
        <p className={friend.status === 'paid' ? styles.good : undefined}>
          {friend.status === 'paid' && reward
            ? `Paying member, you got ${reward}`
            : STATUS_LABEL[friend.status]}
        </p>
        {friend.status === 'trial' && (
          <p className={endingSoon ? styles.soon : styles.soft}>
            {daysLeft === 0
              ? `Ends ${formatDate(friend.trialEndsAt)}`
              : `Ends ${formatDate(friend.trialEndsAt)}, ${daysLeft} ${
                  daysLeft === 1 ? 'day' : 'days'
                } left`}
            {endingSoon ? '. A good time to check in.' : ''}
          </p>
        )}
        {friend.status === 'ended' && (
          <p className={styles.soft}>
            Ended {formatDate(friend.trialEndsAt)}.
            {nowSeconds < friend.startedAt + REFERRAL_WINDOW_SECONDS
              ? ' You still get paid if they come back.'
              : ''}
          </p>
        )}
        {friend.status === 'paid' && (friend.paidAt || friend.payoutTx) && (
          <p className={styles.soft}>
            {friend.paidAt ? `Paid ${formatDate(friend.paidAt, true)}. ` : ''}
            {friend.payoutTx && (
              <a
                href={`https://arbiscan.io/tx/${friend.payoutTx}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Receipt
              </a>
            )}
          </p>
        )}
      </div>
    </li>
  )
}

export type InviteDashboardViewProps = {
  citizenId: string
  name: string
  overview: ReferralOverview | null
  loading: boolean
  onRetry: () => void
  reward: string | null
  toUsd: (wei: string | null | undefined) => string | null
}

/** The page itself, apart from loading its numbers. */
export function InviteDashboardView({
  citizenId,
  name,
  overview,
  loading,
  onRetry,
  reward,
  toUsd,
}: InviteDashboardViewProps) {
  const offer = inviteOffer()
  const [link, setLink] = useState('')
  useEffect(() => {
    setLink(inviteLink(window.location.origin, { id: citizenId, name }))
  }, [citizenId, name])

  const nowSeconds = Math.floor(Date.now() / 1000)
  const friends = overview?.referrals ?? []
  const count = (n: number) => (overview ? n.toLocaleString('en-US') : '–')

  return (
    <div data-testid="invite-dashboard">
      <DirectoryShell
        title={offer.shareTitle(reward)}
        intro={offer.shareIntro(reward)}
        artwork="/assets/home-print/city-dusk.webp"
        focus="50% 100%"
      >
        <section className={styles.invite}>
          <div className="min-w-0">
            <h2 className={home.title}>Your invite link</h2>
            <p className={styles.hint}>
              It opens a page with your name and picture.{' '}
              {link && (
                <Link href={link} target="_blank" className={styles.inline}>
                  See what your friends see
                </Link>
              )}
            </p>
            <ReferralShare citizenId={citizenId} name={name} />
          </div>
          <InviteQrCode link={link} name={name} />
        </section>

        {(overview || loading) && (
          <dl className={styles.stats} aria-label="Your results">
            <Stat value={count(friends.length)} label="Friends joined" />
            <Stat
              value={count(friends.filter(isPayingMember).length)}
              label="Became paying members"
            />
            <Stat
              value={overview ? toUsd(overview.earnedWei) ?? formatEth(overview.earnedWei) : '–'}
              label="Sent to you"
            />
          </dl>
        )}

        <section className={styles.section}>
          <h2 className={home.title}>Your friends</h2>
          {friends.length > 0 ? (
            <ul className={styles.friends}>
              {friends.map((friend) => (
                <FriendRow
                  key={friend.citizenId}
                  friend={friend}
                  nowSeconds={nowSeconds}
                  toUsd={toUsd}
                />
              ))}
            </ul>
          ) : loading ? (
            <p className={styles.none} role="status">
              Loading your friends…
            </p>
          ) : overview ? (
            <p className={styles.none}>{offer.nobodyYet}</p>
          ) : (
            <div className={styles.none} role="alert">
              <p>We couldn&apos;t load your friends. Your link still works.</p>
              <button type="button" onClick={onRetry} className={styles.quiet}>
                Try again
              </button>
            </div>
          )}
        </section>

        <section className={styles.section}>
          <h2 className={home.title}>How to bring more friends in</h2>
          <ul className={campaign.topics}>
            <Tip title="Message one person at a time">
              Tell them why you thought of them. Start with engineers, scientists, students,
              founders, and the friend who watches every launch.
              <CopyMessage text={`${offer.personalMessage} ${link}`} />
            </Tip>
            {(FREE_MONTHS_OPEN || friends.length > 0) && (
              <Tip title="Check in before their month ends">
                Memberships never renew on their own, so a friend who loves it can still forget. We
                mark the ones ending soon in your list.
                <CopyMessage text="How has your free month at MoonDAO been? It ends soon and doesn't renew on its own. If you want to stay, you can extend from your MoonDAO profile. Happy to answer anything." />
              </Tip>
            )}
            <Tip title="Help them in their first week">
              Say hello in{' '}
              <a
                href="https://moondao.com/discord"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.inline}
              >
                Discord
              </a>
              , bring them to the next{' '}
              <Link href="/townhall" className={styles.inline}>
                Town Hall
              </Link>
              , and show them a{' '}
              <Link href="/projects" className={styles.inline}>
                project
              </Link>{' '}
              that fits what they do.
            </Tip>
            <Tip title="Use your QR code in person">
              Keep it on your phone for meetups, conferences, and launch parties. You can also print
              it on a badge, a slide, or a flyer.
            </Tip>
          </ul>
        </section>

        <section className={`${styles.section} ${styles.goodToKnow}`}>
          <h2 className={home.title}>Good to know</h2>
          <ul className={styles.facts}>
            <li>Your link never expires, and there is no limit on friends.</li>
            {FREE_MONTHS_OPEN ? (
              <>
                <li>
                  You get paid once per friend, when they pay for a year within a year of joining.
                  It goes to your MoonDAO wallet, usually within an hour or two.
                </li>
                <li>Each person gets one free month, and it has to be their first membership.</li>
              </>
            ) : (
              <>
                <li>
                  You get paid once per friend, when they join. It goes straight to your MoonDAO
                  wallet.
                </li>
                <li>{FREE_MONTHS_PAUSED_MESSAGE} Anyone already on one keeps it.</li>
              </>
            )}
            <li>People in the European Union and the United Kingdom can’t join yet.</li>
            <li>Your friend pays the same price with or without your link.</li>
          </ul>
        </section>
      </DirectoryShell>
    </div>
  )
}

/** Everything about a citizen's invites: link, QR code, results, and tips. */
export default function InviteDashboard(props: { citizenId: string; name: string }) {
  const { overview, loading, reload, reward, toUsd } = useReferralOverview()
  return (
    <InviteDashboardView
      {...props}
      overview={overview}
      loading={loading}
      onRetry={reload}
      reward={reward}
      toUsd={toUsd}
    />
  )
}
