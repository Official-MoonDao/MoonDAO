import {
  ArrowRightIcon,
  BoltIcon,
  CalendarDaysIcon,
  CheckBadgeIcon,
  DocumentTextIcon,
  HandRaisedIcon,
  PaperAirplaneIcon,
  RocketLaunchIcon,
  ScaleIcon,
  TrophyIcon,
} from '@heroicons/react/24/outline'
import { PROJECT_CYCLE } from 'const/config'
import Link from 'next/link'
import { useState, type ComponentType, type SVGProps } from 'react'
import useSWR from 'swr'
import { quarterCodeAt, type HistoryPage } from '@/lib/contributions/history'
import { communityRewardPool } from '@/lib/contributions/rewardPool'
import { useRaceSnapshots } from '@/lib/dashboard/useRaceSnapshots'
import { useLivePhase } from '@/lib/operator/useLivePhase'
import type { LeaderboardEntry } from '@/lib/overview-delegate/leaderboard'
import type { LumaCalendarEvent } from '@/lib/townhall/luma'
import type { MatchupStatus } from '@/components/home/DashboardMatchupPreview'
import type { ContributorRow } from '@/pages/api/contributions/matchup-standings'

const DAY_MS = 24 * 60 * 60 * 1000
/** Cards shown before "Show more". */
const SHOWN = 3

export type CheckInStatus = {
  /** Holds vMOONEY on at least one chain, so a check-in earns a share. */
  eligible: boolean
  checkedIn: boolean
  /** This wallet's estimated share of the week's pool, in ETH. */
  estimatedEth: string | null
}

type Tone = 'amber' | 'purple' | 'emerald' | 'blue' | 'pink' | 'cyan' | 'indigo' | 'slate'

const TONES: Record<Tone, { icon: string; kicker: string; ring: string }> = {
  amber: { icon: 'from-amber-500 to-orange-600', kicker: 'text-amber-300', ring: 'hover:border-amber-400/40' },
  purple: { icon: 'from-purple-500 to-fuchsia-600', kicker: 'text-purple-300', ring: 'hover:border-purple-400/40' },
  emerald: { icon: 'from-emerald-500 to-green-600', kicker: 'text-emerald-300', ring: 'hover:border-emerald-400/40' },
  blue: { icon: 'from-blue-500 to-indigo-600', kicker: 'text-blue-300', ring: 'hover:border-blue-400/40' },
  pink: { icon: 'from-pink-500 to-rose-600', kicker: 'text-pink-300', ring: 'hover:border-pink-400/40' },
  cyan: { icon: 'from-cyan-500 to-sky-600', kicker: 'text-cyan-300', ring: 'hover:border-cyan-400/40' },
  indigo: { icon: 'from-indigo-500 to-violet-600', kicker: 'text-indigo-300', ring: 'hover:border-indigo-400/40' },
  slate: { icon: 'from-slate-500 to-slate-700', kicker: 'text-slate-300', ring: 'hover:border-slate-300/40' },
}

type Item = {
  key: string
  tone: Tone
  icon: ComponentType<SVGProps<SVGSVGElement>>
  /** The clock or the stake, in a few words. */
  kicker: string
  title: string
  detail: string
  cta: string
  href: string
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

function daysLeftLabel(days: number): string {
  if (days <= 0) return 'Closes today'
  return days === 1 ? '1 day left' : `${days} days left`
}

/** "Thu, Dec 19, 2:00 PM" in the visitor's own time zone. */
function eventTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

async function fetchHistory(url: string): Promise<HistoryPage> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`history ${res.status}`)
  return res.json()
}

/**
 * The top of the dashboard: what this Citizen can act on right now, each with
 * its own clock. Every card is about this wallet or a deadline, and a card
 * with nothing to say is left out, so the strip changes from visit to visit.
 *
 * Cards are built in priority order and the first three show, with the rest
 * one click away: what resets weekly or daily first, then the standing ways
 * to take part. One-time setup lives in the welcome checklist instead.
 */
export default function ForYou({
  address,
  claimableQuests,
  checkIn,
  contributors,
  nextEvent,
  hasMoonbase,
  matchup,
  frankLeaderboard,
  citizenId,
}: {
  address?: string
  claimableQuests: number | null
  /** Null until the weekly pool has read the chain. */
  checkIn: CheckInStatus | null
  /** The full contributor standings; null while loading. */
  contributors: ContributorRow[] | null
  nextEvent: LumaCalendarEvent | null
  /** Whether this browser has a saved My Moonbase; null before it is known. */
  hasMoonbase: boolean | null
  /** Null or undefined when there is no contribution matchup to judge. */
  matchup: MatchupStatus | null | undefined
  frankLeaderboard: LeaderboardEntry[]
  citizenId?: number | string
}) {
  const [expanded, setExpanded] = useState(false)
  const { phase } = useLivePhase()
  const { races } = useRaceSnapshots(address)
  const { data: history } = useSWR(
    address ? `/api/contributions/history?wallet=${address}&limit=50` : null,
    fetchHistory,
    { revalidateOnFocus: false, shouldRetryOnError: false }
  )

  const now = Date.now()
  const items: Item[] = []

  // ── Weekly check-in: resets every week, so it leads when it is open.
  if (checkIn?.eligible && !checkIn.checkedIn) {
    const estimate = Number(checkIn.estimatedEth)
    items.push({
      key: 'check-in',
      tone: 'purple',
      icon: BoltIcon,
      kicker: 'This week',
      title: 'Check in for your weekly reward',
      detail:
        estimate > 0
          ? `About ${estimate.toFixed(4)} ETH is set aside for you. Check in to receive it.`
          : 'Check in to receive your share of this week’s fee pool.',
      cta: 'Check in',
      href: '#weekly-rewards',
    })
  }

  if (claimableQuests !== null && claimableQuests > 0) {
    items.push({
      key: 'quests',
      tone: 'amber',
      icon: TrophyIcon,
      kicker: 'Ready now',
      title: `${plural(claimableQuests, 'quest')} to claim`,
      detail: 'You already did the work. Claim the XP for it.',
      cta: 'Claim XP',
      href: '/quests',
    })
  }

  // ── Contributions: the quarter's clock, and where this Citizen stands in it.
  let contributionItem: Item
  const nowSec = Math.floor(now / 1000)
  const cycleId = quarterCodeAt(nowSec)
  const quarter = cycleId % 10
  const year = Math.floor(cycleId / 10)
  const quarterEnd = Date.UTC(year, quarter * 3, 1)
  const daysLeft = Math.ceil((quarterEnd - now) / DAY_MS)
  const pool = communityRewardPool(cycleId, PROJECT_CYCLE)
  const mine = history
    ? history.entries.filter((e) => (e.cycleId ?? quarterCodeAt(e.createdAt)) === cycleId).length
    : null
  // The habit is weekly: nothing logged in seven days moves this card up.
  const loggedThisWeek = history
    ? history.entries.some((e) => e.createdAt * 1000 > now - 7 * DAY_MS)
    : false
  const me = address?.toLowerCase()
  const rankIndex = me && contributors ? contributors.findIndex((c) => c.key === me) : -1
  const myRow = rankIndex >= 0 && contributors ? contributors[rankIndex] : null
  {
    const poolLine = pool?.usd ? `$${pool.usd.toLocaleString('en-US')} pool this quarter.` : ''
    let detail: string
    if (myRow && contributors) {
      const share =
        myRow.share !== null && myRow.share > 0 ? `, ${(myRow.share * 100).toFixed(1)}% of the pool` : ''
      detail = `You’re #${rankIndex + 1} of ${contributors.length} builders${share}. ${
        mine ? `${plural(mine, 'contribution')} logged this quarter.` : 'Log this quarter’s work to hold your place.'
      }`
    } else if (mine) {
      detail = `${plural(mine, 'contribution')} logged this quarter. ${poolLine}`
    } else {
      detail = `You haven’t logged any work this quarter. ${poolLine}`
    }
    contributionItem = {
      key: 'contributions',
      tone: 'emerald',
      icon: HandRaisedIcon,
      kicker: `Q${quarter} ${year} · ${daysLeftLabel(daysLeft)}`,
      title: loggedThisWeek
        ? 'Add more of this week’s work'
        : mine
        ? 'Log what you did this week'
        : 'Log your work to earn rewards',
      detail: detail.trim(),
      cta: 'Submit a contribution',
      href: '/contributions',
    }
  }

  if (!loggedThisWeek) items.push(contributionItem)

  // ── Judge contributions: a daily allowance, so it comes back every day.
  if (matchup?.hasPair && matchup.votesToday < matchup.maxVotesPerDay) {
    const left = matchup.maxVotesPerDay - matchup.votesToday
    items.push({
      key: 'evaluate',
      tone: 'emerald',
      icon: ScaleIcon,
      kicker: 'Today',
      title:
        matchup.votesToday > 0 ? 'Keep judging contributions' : 'Judge this week’s contributions',
      detail: `${plural(left, 'pick')} left today. Your picks decide how the builder reward pool is split.`,
      cta: 'Pick the better one',
      href: '#evaluate',
    })
  }

  // ── Free predictions on the open races.
  if (races && races.length > 0) {
    const open = races.filter((r) => !r.myPick)
    const lead = races.find((r) => r.leader)
    if (open.length > 0) {
      items.push({
        key: 'predict',
        tone: 'cyan',
        icon: RocketLaunchIcon,
        kicker: 'Free to play',
        title:
          open.length === races.length
            ? `Call the ${plural(races.length, 'race')} to the Moon`
            : `${plural(open.length, 'race')} you haven’t called`,
        detail: lead?.leader
          ? `Citizens have ${lead.leader.label} at ${Math.round(lead.leader.share * 100)}% in ${lead.title}. Agree?`
          : 'Predict which team gets there first. No ETH needed.',
        cta: 'Make a prediction',
        href: open[0].href,
      })
    } else if (hasMoonbase === false) {
      items.push({
        key: 'moonbase',
        tone: 'cyan',
        icon: RocketLaunchIcon,
        kicker: 'Unlocked',
        title: 'Build your moonbase',
        detail: 'Your predictions unlocked the hardware. Lay out a base and get a score.',
        cta: 'Start building',
        href: '/moonbase/mine',
      })
    }
  }

  if (loggedThisWeek) items.push(contributionItem)

  // ── Project cycle: one card for whichever phase is live; none when idle.
  const cycle = `Q${PROJECT_CYCLE.quarter} ${PROJECT_CYCLE.year}`
  if (phase === 'intake') {
    items.push({
      key: 'governance',
      tone: 'blue',
      icon: DocumentTextIcon,
      kicker: `Due ${PROJECT_CYCLE.submissionDeadline}`,
      title: `Pitch a project for ${cycle}`,
      detail: `$${PROJECT_CYCLE.budgetUSD.toLocaleString('en-US')} is budgeted for projects. The Senate votes ${PROJECT_CYCLE.votingDate}.`,
      cta: 'Start a proposal',
      href: '/proposals',
    })
  } else if (phase === 'member') {
    items.push({
      key: 'governance',
      tone: 'blue',
      icon: CheckBadgeIcon,
      kicker: 'Vote open',
      title: `Vote on the ${cycle} projects`,
      detail: 'The member vote is open. Split your voting power across the projects you back.',
      cta: 'Cast your vote',
      href: '/projects',
    })
  } else if (phase === 'senate') {
    items.push({
      key: 'governance',
      tone: 'blue',
      icon: DocumentTextIcon,
      kicker: 'Senate voting',
      title: `${cycle} proposals are with the Senate`,
      detail: 'Read what was proposed before the member vote opens.',
      cta: 'See proposals',
      href: '/projects',
    })
  }

  // ── The next event, when it is within a week.
  if (nextEvent) {
    const until = new Date(nextEvent.startAt).getTime() - now
    if (until > 0 && until < 7 * DAY_MS) {
      const days = Math.floor(until / DAY_MS)
      items.push({
        key: 'event',
        tone: 'pink',
        icon: CalendarDaysIcon,
        kicker: days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`,
        title: nextEvent.name,
        detail: `${eventTime(nextEvent.startAt)}${
          nextEvent.guestCount ? ` · ${nextEvent.guestCount} going` : ''
        }`,
        cta: 'RSVP',
        href: nextEvent.url,
      })
    }
  }

  // ── Fly with Frank: always open, so it fills a slot when little else is due.
  if (frankLeaderboard.length > 0) {
    const rank = frankLeaderboard.findIndex(
      (entry) =>
        (me && entry.delegateeAddress?.toLowerCase() === me) ||
        (citizenId != null && String(entry.citizenId) === String(citizenId))
    )
    items.push({
      key: 'frank',
      tone: 'indigo',
      icon: PaperAirplaneIcon,
      kicker: 'Open to every Citizen',
      title: rank >= 0 ? `You’re #${rank + 1} to fly with Frank` : 'Get in the running to fly with Frank',
      detail:
        rank >= 0
          ? 'The 25 most-backed Citizens advance. Ask for backing to hold your place.'
          : `${plural(frankLeaderboard.length, 'Citizen')} have backing so far. The top 25 advance to Round 2.`,
      cta: 'See the contest',
      href: '/frank?tab=leaderboard',
    })
  }

  if (items.length === 0) return null

  return (
    <section aria-labelledby="for-you-heading" className="mt-2">
      <h2 id="for-you-heading" className="text-white text-lg font-bold mb-3">
        For you
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {(expanded ? items : items.slice(0, SHOWN)).map((item) => {
          const tone = TONES[item.tone]
          const Icon = item.icon
          const className = `group flex gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4 transition-colors ${tone.ring} hover:bg-white/[0.07]`
          const body = (
            <>
              <span
                className={`w-10 h-10 rounded-xl bg-gradient-to-br ${tone.icon} flex items-center justify-center flex-shrink-0`}
              >
                <Icon className="w-5 h-5 text-white" />
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block text-[10px] font-semibold uppercase tracking-wider ${tone.kicker}`}>
                  {item.kicker}
                </span>
                <span className="block text-white text-sm font-semibold leading-snug mt-0.5">
                  {item.title}
                </span>
                <span className="block text-white/55 text-xs leading-snug mt-1">{item.detail}</span>
                <span className="inline-flex items-center gap-1 text-white/80 group-hover:text-white text-xs font-semibold mt-2">
                  {item.cta}
                  <ArrowRightIcon className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </span>
            </>
          )
          if (item.href.startsWith('http')) {
            return (
              <a key={item.key} href={item.href} target="_blank" rel="noreferrer" className={className}>
                {body}
              </a>
            )
          }
          if (item.href.startsWith('#')) {
            return (
              <a key={item.key} href={item.href} className={className}>
                {body}
              </a>
            )
          }
          return (
            <Link key={item.key} href={item.href} className={className}>
              {body}
            </Link>
          )
        })}
      </div>
      {items.length > SHOWN && (
        <button
          type="button"
          onClick={() => setExpanded((open) => !open)}
          aria-expanded={expanded}
          className="mt-2.5 text-xs font-medium text-white/50 hover:text-white transition-colors"
        >
          {expanded ? 'Show fewer' : `Show ${items.length - SHOWN} more`}
        </button>
      )}
    </section>
  )
}
