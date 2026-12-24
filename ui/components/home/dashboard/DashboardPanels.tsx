import {
  BriefcaseIcon,
  GlobeAmericasIcon,
  ShoppingBagIcon,
  UserGroupIcon,
} from '@heroicons/react/24/outline'
import {
  ANNOUNCE_PROJECT_BUDGET,
  MAX_BUDGET_USD,
  NEXT_QUARTER_BUDGET_USD,
  PROJECT_CYCLE,
} from 'const/config'
import Link from 'next/link'
import toast from 'react-hot-toast'
import { inviteLink } from '@/lib/citizen/referralTrial'
import { EVALUATE_PATH } from '@/lib/contributions/evaluateFirst'
import { communityRewardPool } from '@/lib/contributions/rewardPool'
import type { TopBuilders } from '@/lib/contributions/useTopBuilders'
import type { DashboardEvent, DashboardProposal, DashboardProps } from '@/lib/dashboard/types'
import { formatSubmissionWindowClose, getSubmissionWindowClose } from '@/lib/utils/dates'
import type { QuestProgress } from '@/lib/xp/useQuestProgress'
import useReferralOverview from '@/components/referral/useReferralOverview'
import Panel, { PanelLink } from './Panel'

const usd = (n: number) => `$${n.toLocaleString('en-US')}`

export function ContributePanel({ cycleId }: { cycleId: number | null }) {
  const pool = cycleId == null ? null : communityRewardPool(cycleId, PROJECT_CYCLE)
  const amount = pool
    ? `${pool.usd == null ? '' : `${usd(pool.usd)} and `}${Number(
        pool.mooney.toPrecision(2)
      ).toLocaleString('en-US')} vMOONEY`
    : null
  return (
    <section className="flex flex-col justify-center gap-5 rounded-2xl border border-blue-400/25 bg-gradient-to-br from-indigo-900/50 via-blue-900/30 to-purple-900/40 p-6 sm:p-8 lg:col-span-8">
      <div>
        <h2 className="text-2xl font-bold leading-tight text-white sm:text-3xl">
          Get rewarded for your space work
        </h2>
        <p className="mt-2 text-base text-white/70">
          {amount
            ? `Citizens share ${amount} this quarter.`
            : 'Citizens share a reward pool every quarter.'}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <Link
          href="/contributions"
          className="rounded-xl bg-gradient-to-r from-blue-500 to-purple-500 px-6 py-3 text-sm font-bold text-white transition hover:from-blue-400 hover:to-purple-400"
        >
          Submit a contribution
        </Link>
        <PanelLink href={EVALUATE_PATH}>Evaluate your peers →</PanelLink>
      </div>
    </section>
  )
}

export function NextEventPanel({ event }: { event: DashboardEvent | null }) {
  const start = event ? new Date(event.startAt) : null
  return (
    <Panel
      title="Next event"
      className="lg:col-span-4"
      link={
        event
          ? { href: event.url, label: 'RSVP' }
          : { href: 'https://lu.ma/moondao', label: 'See the calendar' }
      }
    >
      {event && start ? (
        <>
          <p className="line-clamp-2 text-lg font-semibold leading-snug text-white">{event.name}</p>
          <p className="mt-1 text-sm text-white/60">
            {start.toLocaleDateString(undefined, {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
            ,{' '}
            {start.toLocaleTimeString(undefined, {
              hour: 'numeric',
              minute: '2-digit',
              timeZoneName: 'short',
            })}
          </p>
        </>
      ) : (
        <p className="text-sm text-white/60">
          Join the town hall and hear what everyone is building.
        </p>
      )}
    </Panel>
  )
}

const STAGE_LABEL: Record<DashboardProposal['stage'], { text: string; className: string }> = {
  'member-vote': { text: 'Vote now', className: 'text-emerald-300' },
  review: { text: 'In review', className: 'text-amber-200/80' },
  funded: { text: 'Funded', className: 'text-white/40' },
}

export function ProposalsPanel({ proposals }: { proposals: DashboardProposal[] }) {
  return (
    <Panel title="Vote on proposals" link={{ href: '/projects', label: 'All proposals' }}>
      {proposals.length > 0 ? (
        <ul className="-mx-2">
          {proposals.map((p) => (
            <li key={p.id}>
              <Link
                href={`/project/${p.id}`}
                className="flex items-baseline justify-between gap-3 rounded-lg px-2 py-2 text-sm transition-colors hover:bg-white/[0.05]"
              >
                <span className="truncate text-white">{p.name}</span>
                <span className={`flex-shrink-0 text-xs ${STAGE_LABEL[p.stage].className}`}>
                  {STAGE_LABEL[p.stage].text}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-white/60">You help decide which projects get funded.</p>
      )}
    </Panel>
  )
}

export function FundingPanel({ activeProjects }: { activeProjects: number }) {
  const closesAt = getSubmissionWindowClose()
  const open = Date.now() < closesAt.getTime()
  return (
    <Panel
      title="Get your project funded"
      link={{ href: '/proposals', label: 'Propose a project' }}
    >
      {ANNOUNCE_PROJECT_BUDGET && (
        <p className="text-3xl font-bold tabular-nums text-white">
          {usd(NEXT_QUARTER_BUDGET_USD)}
          <span className="ml-2 text-sm font-normal text-white/60">
            for Q{PROJECT_CYCLE.quarter} {PROJECT_CYCLE.year}
          </span>
        </p>
      )}
      <p className="mt-2 text-sm text-white/60">
        {ANNOUNCE_PROJECT_BUDGET && `Up to ${usd(MAX_BUDGET_USD)} per project. `}
        {open && `Open until ${formatSubmissionWindowClose(closesAt).date}.`}
      </p>
      {activeProjects > 0 && (
        <p className="mt-2 text-sm">
          <Link href="/projects" className="text-white/60 underline-offset-4 hover:underline">
            {activeProjects} active {activeProjects === 1 ? 'project' : 'projects'}
          </Link>
        </p>
      )}
    </Panel>
  )
}

export function QuestPanel({ progress }: { progress: QuestProgress | null }) {
  const claimable = progress?.claimable ?? 0
  return (
    <Panel
      title="Earn XP with quests"
      link={{ href: '/quests', label: claimable > 0 ? 'Claim your XP' : 'All quests' }}
    >
      {progress?.next ? (
        <>
          <p className="text-xs text-white/50">
            {claimable > 0 ? `${claimable} ready to claim` : 'Next quest'}
          </p>
          <p className="mt-1 text-lg font-semibold text-white">{progress.next.title}</p>
          <p className="mt-1 line-clamp-2 text-sm text-white/60">{progress.next.description}</p>
        </>
      ) : (
        <p className="text-sm text-white/60">
          {progress
            ? "You've claimed every quest. New ones show up here."
            : 'Vote, contribute and join a team to level up.'}
        </p>
      )}
    </Panel>
  )
}

export function BuildersPanel({
  builders,
  ranked,
  className,
}: {
  builders: TopBuilders['builders']
  ranked: boolean
  className?: string
}) {
  return (
    <Panel
      title={ranked ? 'Top builders' : 'Builders'}
      className={className}
      link={{ href: '/contributions#standings', label: 'Standings' }}
    >
      {builders ? (
        <ol className="-mx-2">
          {builders.map((b, i) => (
            <li key={b.key}>
              <Link
                href={b.author.profileUrl || '/contributions#standings'}
                className="flex items-center gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-white/[0.05]"
              >
                {ranked && <span className="w-3 text-xs tabular-nums text-white/40">{i + 1}</span>}
                {b.author.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={b.author.image}
                    alt=""
                    loading="lazy"
                    className="h-8 w-8 flex-shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-white/10 text-sm font-semibold text-white">
                    {b.author.name[0]?.toUpperCase()}
                  </span>
                )}
                <span className="truncate text-sm text-white">{b.author.name}</span>
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <div className="h-48 animate-pulse rounded-lg bg-white/[0.04]" />
      )}
    </Panel>
  )
}

export function InvitePanel({
  citizenId,
  name,
  className,
}: {
  citizenId: string
  name: string
  className?: string
}) {
  const { reward } = useReferralOverview()

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(
        inviteLink(window.location.origin, { id: citizenId, name })
      )
      toast.success('Invite link copied.')
    } catch {
      toast.error('Could not copy the link. You can also find it on the invite page.')
    }
  }

  return (
    <Panel title="Invite a friend" className={className} link={{ href: '/invite', label: 'More' }}>
      <p className="text-sm text-white/70">
        They get a free month.{' '}
        {reward
          ? `You get ${reward} when they become a paying member.`
          : 'You get paid when they become a paying member.'}
      </p>
      <button
        type="button"
        onClick={copyLink}
        className="mt-4 rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/15"
      >
        Copy invite link
      </button>
    </Panel>
  )
}

/** The rest of what citizenship opens up, one line each. */
export function BenefitLinks({ counts }: { counts: DashboardProps['counts'] }) {
  const links = [
    {
      href: '/map',
      icon: GlobeAmericasIcon,
      title: counts.citizens ? `${counts.citizens} citizens` : 'Citizens',
      detail: counts.countries ? `Across ${counts.countries} countries` : 'Around the world',
    },
    {
      href: '/network?tab=teams',
      icon: UserGroupIcon,
      title: counts.teams ? `${counts.teams} teams` : 'Teams',
      detail: 'Find one to join',
    },
    {
      href: '/jobs',
      icon: BriefcaseIcon,
      title: counts.jobs
        ? `${counts.jobs} open ${counts.jobs === 1 ? 'job' : 'jobs'}`
        : 'Space jobs',
      detail: 'Work in space',
    },
    {
      href: '/marketplace',
      icon: ShoppingBagIcon,
      title: 'Marketplace',
      detail: 'At citizen prices',
    },
  ]
  return (
    <nav aria-label="Citizen benefits" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {links.map(({ href, icon: Icon, title, detail }) => (
        <Link
          key={href}
          href={href}
          className="flex min-w-0 items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 transition-colors hover:border-white/25"
        >
          <Icon className="h-6 w-6 flex-shrink-0 text-blue-300" />
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-white">{title}</span>
            <span className="block truncate text-xs text-white/50">{detail}</span>
          </span>
        </Link>
      ))}
    </nav>
  )
}
