import { ArrowRightIcon } from '@heroicons/react/24/outline'
import { OVERVIEW_FLIGHT_RAISE_CLOSED } from 'const/config'
import { getMissionTagline } from 'const/missionMilestones'
import Link from 'next/link'
import useSWR from 'swr'
import { formatUsdCompact } from '@/lib/mission/milestoneProgress'
import useMissionRaisedProgress from '@/lib/mission/useMissionRaisedProgress'
import type { LeaderboardEntry } from '@/lib/overview-delegate/leaderboard'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'
import IPFSRenderer from '@/components/layout/IPFSRenderer'
import type { RecentDonation } from '@/pages/api/mission/recent-donations'

export const FRANK_MISSION_ID = 4
const MISSION_HREF = `/mission/${FRANK_MISSION_ID}`
const LEADERBOARD_HREF = '/frank?tab=leaderboard'
/** The citizens who advance to Round 2. */
const ADVANCING = 25
const SHOWN = 5

const MEDAL = ['bg-amber-400 text-black', 'bg-slate-300 text-black', 'bg-orange-400 text-black']

function whole(n: number): string {
  return n.toLocaleString('en-US', { maximumFractionDigits: 0 })
}

function ago(ms: number): string {
  const mins = Math.floor((Date.now() - ms) / 60_000)
  if (mins < 60) return mins <= 1 ? 'just now' : `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

async function loadDonations(url: string): Promise<RecentDonation[]> {
  const res = await fetch(url)
  if (!res.ok) return []
  const body = await res.json()
  return (body.donations ?? []).filter(
    (d: RecentDonation) => String(d.missionId) === String(FRANK_MISSION_ID)
  )
}

/** Where this Citizen stands in the contest, in one line. */
function standingLine(leaderboard: LeaderboardEntry[], myIndex: number): string {
  const cutoff =
    leaderboard.length >= ADVANCING ? leaderboard[ADVANCING - 1].totalDelegated : 0
  if (myIndex < 0) {
    return cutoff > 0
      ? `You’re not on the board yet. It takes more than ${whole(cutoff)} $OVERVIEW in backing to reach the top ${ADVANCING}.`
      : `You’re not on the board yet. Fewer than ${ADVANCING} Citizens are ranked, so any backing puts you in the running.`
  }
  const me = leaderboard[myIndex]
  const backers = `${me.delegatorCount} backer${me.delegatorCount === 1 ? '' : 's'}`
  if (myIndex < ADVANCING) {
    return `You’re #${myIndex + 1} with ${whole(me.totalDelegated)} $OVERVIEW from ${backers}. The top ${ADVANCING} advance.`
  }
  const gap = Math.max(0, cutoff - me.totalDelegated)
  return `You’re #${myIndex + 1} with ${backers}. ${whole(gap)} more $OVERVIEW puts you in the top ${ADVANCING}.`
}

/**
 * The Fly with Frank campaign: the raise toward a second seat, the contest
 * for it, and where this Citizen stands. It is the one thing here that could
 * put the reader in near space, so it sits right under For You.
 */
export default function FlyWithFrank({
  leaderboard,
  projectId,
  address,
  citizenId,
}: {
  /** The whole $OVERVIEW leaderboard, best first. */
  leaderboard: LeaderboardEntry[]
  /** Juicebox project behind the mission; undefined if the lookup failed. */
  projectId?: number
  address?: string
  citizenId?: number | string
}) {
  const {
    milestoneFunding,
    milestoneProgressPercent,
    milestoneCaption,
    isLoading: raiseLoading,
  } = useMissionRaisedProgress({
    projectId,
    missionId: FRANK_MISSION_ID,
    subgraphVolume: undefined,
  })
  const { data: donations } = useSWR('/api/mission/recent-donations', loadDonations, {
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  })

  // With the raise closed and nobody ranked there is nothing live to show.
  if (OVERVIEW_FLIGHT_RAISE_CLOSED && leaderboard.length === 0) return null

  const me = address?.toLowerCase()
  const myIndex = leaderboard.findIndex(
    (entry) =>
      (me && entry.delegateeAddress?.toLowerCase() === me) ||
      (citizenId != null && String(entry.citizenId) === String(citizenId))
  )
  const tagline = getMissionTagline(FRANK_MISSION_ID, undefined)
  const combinedUsd = milestoneFunding?.combinedUsd ?? null
  const goalUsd = milestoneFunding?.segment?.segmentEndUsd
  const latest = donations?.[0]

  return (
    <section
      aria-labelledby="fly-with-frank-heading"
      className="relative overflow-hidden mt-6 rounded-2xl border border-indigo-400/25 bg-gradient-to-br from-indigo-900/50 via-purple-900/30 to-slate-900/60"
    >
      <div className="absolute -top-24 -right-24 w-80 h-80 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none" />
      <div className="relative grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 p-5 sm:p-6 lg:p-8">
        {/* The campaign */}
        <div className="min-w-0 flex flex-col">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-indigo-200/80">
            Open to every Citizen
          </p>
          <h2
            id="fly-with-frank-heading"
            className="text-white text-2xl sm:text-3xl font-bold leading-tight mt-1"
          >
            Fly to near space with Frank White
          </h2>
          <p className="text-indigo-100/80 text-sm leading-relaxed mt-2">
            {tagline ??
              'We are raising to send a member of this community to near space alongside Frank White.'}{' '}
            Contributions earn $OVERVIEW, the vote for who goes. The {ADVANCING} most-backed
            Citizens advance to Round 2.
          </p>

          {!OVERVIEW_FLIGHT_RAISE_CLOSED && (
            <div className="mt-4">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-white text-xl font-bold tabular-nums">
                  {combinedUsd != null
                    ? `≈$${whole(combinedUsd)}`
                    : raiseLoading
                    ? 'Loading the total…'
                    : // The on-chain balance could not be read; show what is known.
                      `$${whole(milestoneFunding?.committedUsd ?? 0)}+ committed`}
                </span>
                {goalUsd ? (
                  <span className="text-indigo-200/70 text-xs">
                    toward {formatUsdCompact(goalUsd)} for a second seat
                  </span>
                ) : null}
              </div>
              <div className="mt-1.5 h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-purple-400 transition-all duration-700"
                  style={{ width: `${Math.min(100, milestoneProgressPercent ?? 0)}%` }}
                />
              </div>
              {milestoneCaption && (
                <p className="text-indigo-200/60 text-[11px] mt-1.5">{milestoneCaption}</p>
              )}
            </div>
          )}

          {latest && (
            <p className="text-indigo-100/70 text-xs mt-3">
              Latest contribution: {(Number(latest.amountWei) / 1e18).toFixed(4)} ETH from{' '}
              {latest.from.slice(0, 6)}…{latest.from.slice(-4)}, {ago(latest.timestamp)}
            </p>
          )}

          <div className="flex flex-wrap gap-2 mt-5 lg:mt-auto lg:pt-5">
            <Link
              href={MISSION_HREF}
              className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-indigo-500 to-purple-500 hover:from-indigo-400 hover:to-purple-400 text-white text-sm font-bold rounded-xl shadow-lg shadow-indigo-500/30 transition-all"
            >
              {OVERVIEW_FLIGHT_RAISE_CLOSED ? 'See the mission' : 'Contribute and earn $OVERVIEW'}
              <ArrowRightIcon className="w-4 h-4" />
            </Link>
            <Link
              href={LEADERBOARD_HREF}
              className="inline-flex items-center gap-2 px-4 py-2 bg-white/5 hover:bg-white/10 border border-white/15 text-white/90 text-sm font-semibold rounded-xl transition-colors"
            >
              Back a candidate
            </Link>
          </div>
        </div>

        {/* The contest */}
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-3 mb-2">
            <h3 className="text-white text-sm font-semibold">Who’s in the lead</h3>
            <Link
              href={LEADERBOARD_HREF}
              className="text-xs font-medium text-indigo-200/80 hover:text-white transition-colors"
            >
              Full leaderboard →
            </Link>
          </div>
          {leaderboard.length === 0 ? (
            <p className="rounded-xl bg-black/20 border border-white/10 p-4 text-sm text-indigo-100/70">
              No one has been backed yet. Contribute, then pledge your $OVERVIEW to the Citizen you
              want to send.
            </p>
          ) : (
            <ol className="space-y-1.5">
              {leaderboard.slice(0, SHOWN).map((entry, index) => {
                const name = entry.citizenName || `Citizen #${entry.citizenId}`
                const href = entry.citizenName
                  ? `/citizen/${generatePrettyLinkWithId(entry.citizenName, entry.citizenId)}`
                  : `/citizen/${entry.citizenId}`
                return (
                  <li key={entry.delegateeAddress}>
                    <Link
                      href={href}
                      className={`flex items-center gap-3 rounded-xl border px-3 py-2 transition-colors hover:border-indigo-300/40 ${
                        index === myIndex
                          ? 'bg-indigo-400/15 border-indigo-300/40'
                          : 'bg-black/20 border-white/[0.08]'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold flex-shrink-0 ${
                          MEDAL[index] ?? 'bg-white/10 text-white/70'
                        }`}
                      >
                        {index + 1}
                      </span>
                      <span className="w-8 h-8 rounded-full overflow-hidden flex-shrink-0 bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-xs font-bold">
                        {entry.citizenImage ? (
                          <IPFSRenderer
                            src={entry.citizenImage}
                            alt={name}
                            width={32}
                            height={32}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          name[0]?.toUpperCase()
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-white text-sm font-medium truncate">{name}</span>
                        <span className="block text-white/45 text-[11px]">
                          {entry.delegatorCount} backer{entry.delegatorCount === 1 ? '' : 's'}
                        </span>
                      </span>
                      <span className="text-right flex-shrink-0">
                        <span className="block text-white text-sm font-semibold tabular-nums">
                          {whole(entry.totalDelegated)}
                        </span>
                        <span className="block text-white/40 text-[10px] uppercase tracking-wide">
                          $OVERVIEW
                        </span>
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ol>
          )}
          {address && leaderboard.length > 0 && (
            <p className="mt-3 rounded-xl border border-indigo-300/20 bg-indigo-400/10 px-3 py-2 text-xs text-indigo-50/90 leading-snug">
              {standingLine(leaderboard, myIndex)}
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
