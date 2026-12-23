import Link from 'next/link'
import { useEffect, useState, type ReactNode } from 'react'
import toast from 'react-hot-toast'
import type { ReferralOverview } from '@/lib/citizen/referralClient'
import { inviteLink, REFERRAL_WINDOW_SECONDS } from '@/lib/citizen/referralTrial'
import InviteQrCode from '@/components/referral/InviteQrCode'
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

const DAY_SECONDS = 86400
/** When a friend's free month is close enough to its end to be worth a message. */
const NUDGE_DAYS = 10

const panel = 'rounded-2xl border border-white/10 bg-white/[0.04] p-5 md:p-6'
const quietButton =
  'rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-white/20'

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
    <div className="mt-3 rounded-xl border border-white/10 bg-black/30 p-4">
      <p className="break-words text-sm text-slate-200">{text}</p>
      <button type="button" onClick={copy} className={`mt-3 ${quietButton}`}>
        Copy message
      </button>
    </div>
  )
}

function Tip({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className={panel}>
      <h3 className="font-heading text-base font-semibold text-white">{title}</h3>
      <div className="mt-2 text-sm leading-relaxed text-slate-300">{children}</div>
    </li>
  )
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3 md:p-6">
      <p className="font-heading text-2xl font-semibold text-white md:text-3xl">{value}</p>
      <p className="mt-1 text-xs text-slate-300 md:text-sm">{label}</p>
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
    <li className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 border-t border-white/10 py-4 first:border-t-0 md:grid-cols-[auto_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.6fr)]">
      <InviterAvatar name={friendName(friend)} image={friend.image} size={48} />
      <Link
        href={friendHref(friend)}
        className="min-w-0 truncate font-semibold text-white underline-offset-4 hover:underline"
      >
        {friendName(friend)}
      </Link>
      <p className="col-start-2 text-sm text-slate-300 md:col-start-auto">
        Joined {formatDate(friend.startedAt, true)}
      </p>
      <div className="col-start-2 text-sm md:col-start-auto">
        <p className={friend.status === 'paid' ? 'text-emerald-300' : 'text-white'}>
          {friend.status === 'paid' && reward
            ? `Paying member, you got ${reward}`
            : STATUS_LABEL[friend.status]}
        </p>
        {friend.status === 'trial' && (
          <p className={endingSoon ? 'text-moon-gold' : 'text-slate-400'}>
            Ends {formatDate(friend.trialEndsAt)}, {daysLeft} {daysLeft === 1 ? 'day' : 'days'} left
            {endingSoon ? '. A good time to check in.' : ''}
          </p>
        )}
        {friend.status === 'ended' && (
          <p className="text-slate-400">
            Ended {formatDate(friend.trialEndsAt)}.
            {nowSeconds < friend.startedAt + REFERRAL_WINDOW_SECONDS
              ? ' You still get paid if they come back.'
              : ''}
          </p>
        )}
        {friend.status === 'paid' && (
          <p className="text-slate-400">
            {friend.paidAt ? `Paid ${formatDate(friend.paidAt, true)}` : ''}
            {friend.payoutTx && (
              <>
                {friend.paidAt ? ' · ' : ''}
                <a
                  href={`https://arbiscan.io/tx/${friend.payoutTx}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-4 hover:text-white"
                >
                  Receipt
                </a>
              </>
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
  const [link, setLink] = useState('')
  useEffect(() => {
    setLink(inviteLink(window.location.origin, { id: citizenId, name }))
  }, [citizenId, name])

  const nowSeconds = Math.floor(Date.now() / 1000)
  const friends = overview?.referrals ?? []
  const count = (n: number) => (overview ? n.toLocaleString('en-US') : '–')

  return (
    <div data-testid="invite-dashboard" className="mx-auto w-full max-w-5xl py-8 md:py-12">
      <ReferralGlowStyles />
      <h1 className="font-heading text-3xl font-semibold leading-tight text-white md:text-5xl">
        Give a free month.{' '}
        <span className="whitespace-nowrap text-moon-gold">Get {reward ?? 'paid'}.</span>
      </h1>
      <p className="mt-3 max-w-2xl text-base text-slate-200 md:text-lg">
        Every friend who joins through your link gets a free month of MoonDAO. When one becomes a
        paying member, we send you {reward ?? 'a reward'}. Your link never expires, and there is no
        limit on friends.
      </p>

      <div className="referral-glow relative mt-8 rounded-2xl p-[2px]">
        <div
          className="referral-ring absolute inset-0 overflow-hidden rounded-2xl"
          aria-hidden="true"
        />
        <section className="relative grid items-center gap-8 rounded-[14px] bg-gradient-to-b from-[#1b1740] to-[#0a0c1f] p-6 md:grid-cols-[1fr_auto] md:p-8">
          <div className="min-w-0">
            <h2 className="font-heading text-xl font-semibold text-white">Your invite link</h2>
            <p className="mb-4 mt-1 text-sm text-slate-300">
              It opens a page with your name and picture.
            </p>
            <ReferralShare citizenId={citizenId} name={name} />
            {link && (
              <Link
                href={link}
                target="_blank"
                className="mt-4 inline-block text-sm text-slate-300 underline underline-offset-4 hover:text-white"
              >
                See what your friends see
              </Link>
            )}
          </div>
          <InviteQrCode link={link} name={name} />
        </section>
      </div>

      <section className="mt-6 grid grid-cols-3 gap-2 md:gap-4" aria-label="Your results">
        <Stat value={count(friends.length)} label="Friends joined" />
        <Stat value={count(friends.filter(isPayingMember).length)} label="Became paying members" />
        <Stat value={(overview && toUsd(overview.earnedWei)) ?? '–'} label="Sent to you" />
      </section>

      <section className={`mt-6 ${panel}`}>
        <h2 className="font-heading text-xl font-semibold text-white">Your friends</h2>
        {friends.length > 0 ? (
          <ul className="mt-2">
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
          <p className="mt-3 text-sm text-slate-300">Loading your friends</p>
        ) : overview ? (
          <p className="mt-3 text-sm text-slate-300">
            No one has joined through your link yet. Send it to one person you think would love
            this, and they will show up here as soon as they join.
          </p>
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-slate-300">
            <p>We could not load your friends. Your link still works.</p>
            <button type="button" onClick={onRetry} className={quietButton}>
              Try again
            </button>
          </div>
        )}
      </section>

      <section className="mt-10">
        <h2 className="font-heading text-xl font-semibold text-white md:text-2xl">
          How to bring more friends in
        </h2>
        <ul className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <Tip title="Message one person at a time">
            Tell them why you thought of them. Start with engineers, scientists, students, founders,
            and the friend who watches every launch.
            <CopyMessage
              text={`I'm part of MoonDAO, a community that funds and builds real space projects. I can give you a free month as a member, no payment needed. I thought of you right away. ${link}`}
            />
          </Tip>
          <Tip title="Check in before their month ends">
            Memberships never renew on their own, so a friend who loves it can still forget. We mark
            the ones ending soon in your list.
            <CopyMessage text="How has your free month at MoonDAO been? It ends soon and doesn't renew on its own. If you want to stay, you can extend from your MoonDAO profile. Happy to answer anything." />
          </Tip>
          <Tip title="Help them in their first week">
            Say hello in{' '}
            <a
              href="https://moondao.com/discord"
              target="_blank"
              rel="noopener noreferrer"
              className="text-white underline underline-offset-4"
            >
              Discord
            </a>
            , bring them to the next{' '}
            <Link href="/townhall" className="text-white underline underline-offset-4">
              Town Hall
            </Link>
            , and show them a{' '}
            <Link href="/projects" className="text-white underline underline-offset-4">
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

      <section className={`mt-10 ${panel}`}>
        <h2 className="font-heading text-xl font-semibold text-white">Good to know</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-300">
          <li>
            You get paid once per friend, when they pay for a year within a year of joining. It goes
            to your MoonDAO wallet, usually within an hour or two.
          </li>
          <li>Each person gets one free month, and it has to be their first membership.</li>
          <li>People in the European Union and the United Kingdom can’t join yet.</li>
          <li>Your friend pays the same price with or without your link.</li>
        </ul>
      </section>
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
