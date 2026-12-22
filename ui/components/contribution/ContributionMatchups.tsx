import { getAccessToken, usePrivy } from '@privy-io/react-auth'
import { PROJECT_CYCLE } from 'const/config'
import Link from 'next/link'
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { useActiveAccount } from 'thirdweb/react'
import type { MatchupAuthor } from '@/lib/contributions/matchupAuthors'
import {
  FLAG_REASONS,
  MAX_AREAS_SHOWN,
  type FlagReason,
  type MatchupCard,
  type Standing,
} from '@/lib/contributions/matchups'
import { cycleLabel } from '@/lib/contributions/onchain'
import { communityRewardPool, type CommunityRewardPool } from '@/lib/contributions/rewardPool'
import type { MatchupResponse, PickResponse } from '@/pages/api/contributions/matchup'
import type { ContributorRow, StandingsResponse } from '@/pages/api/contributions/matchup-standings'

const QUESTION = 'Which contribution was more impactful?'
type Choice = string | 'neither'
type LastPick = {
  /** The matchup this pick answered; null in preview mode. */
  id: string | null
  cards: [MatchupCard, MatchupCard]
  choice: Choice
  authors: PickResponse['authors']
}

type Gate = 'sign-in' | 'not-citizen'

// Requests carry the Privy session so the server can check who is voting.
export async function authFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const accessToken = await getAccessToken().catch(() => null)
  return fetch(url, {
    ...init,
    headers: {
      ...(init.headers || {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
  })
}

class GateError extends Error {
  constructor(message: string, readonly gate: Gate) {
    super(message)
  }
}

function formatDate(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

function AreaChips({ areas }: { areas: string[] }) {
  const shown = areas.slice(0, MAX_AREAS_SHOWN)
  const extra = areas.length - shown.length
  return (
    <>
      {shown.map((area) => (
        <span
          key={area}
          className="px-2.5 py-1 rounded-full bg-blue-500/15 text-blue-300 text-xs font-medium"
        >
          {area}
        </span>
      ))}
      {extra > 0 && (
        <span
          className="px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-300/80 text-xs"
          title={areas.slice(MAX_AREAS_SHOWN).join(', ')}
        >
          +{extra}
        </span>
      )}
    </>
  )
}

function FlagControl({
  flagged,
  disabled,
  onFlag,
}: {
  flagged: boolean
  disabled: boolean
  onFlag: (reason: FlagReason) => void
}) {
  const [open, setOpen] = useState(false)

  if (flagged) {
    return <p className="text-amber-300/80 text-xs">Flagged for Senate review</p>
  }
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={disabled}
        className="text-gray-500 hover:text-gray-300 text-xs disabled:opacity-50"
      >
        ⚑ Flag
      </button>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {(Object.keys(FLAG_REASONS) as FlagReason[]).map((reason) => (
        <button
          key={reason}
          type="button"
          onClick={() => {
            setOpen(false)
            onFlag(reason)
          }}
          className="px-2.5 py-1 rounded-full border border-amber-400/30 text-amber-200 hover:bg-amber-500/10 text-xs"
        >
          {FLAG_REASONS[reason]}
        </button>
      ))}
      <button
        type="button"
        onClick={() => setOpen(false)}
        className="text-gray-500 hover:text-gray-300 text-xs"
      >
        Cancel
      </button>
    </div>
  )
}

function ContributionCard({
  card,
  side,
  disabled,
  flagged,
  canFlag,
  onPick,
  onFlag,
}: {
  card: MatchupCard
  side: 'left' | 'right'
  disabled: boolean
  flagged: boolean
  canFlag: boolean
  onPick: () => void
  onFlag: (reason: FlagReason) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const long = card.description.length > 420

  return (
    <div
      className={`flex flex-col bg-white/5 border rounded-2xl p-5 md:p-6 transition-all duration-200 min-w-0 border-white/10 hover:border-blue-400/60`}
    >
      <div className="flex flex-col flex-1">
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <AreaChips areas={card.areas} />
          {card.submittedAt && (
            <span className="text-gray-500 text-xs ml-auto">{formatDate(card.submittedAt)}</span>
          )}
        </div>

        {card.title && (
          <h3 className="text-white font-semibold text-base leading-snug mb-2 break-words">
            {card.title}
          </h3>
        )}
        <p
          className={`text-gray-200 text-sm leading-relaxed whitespace-pre-line break-words ${
            long && !expanded ? 'line-clamp-[10]' : ''
          }`}
        >
          {card.description}
        </p>
        {long && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="self-start text-blue-400 hover:text-blue-300 text-xs mt-2"
          >
            {expanded ? 'Show less' : 'Show more'}
          </button>
        )}

        {card.links.length > 0 && (
          <div className="flex flex-col gap-1 mt-4">
            {card.links.map((link) => (
              <a
                key={link}
                href={link}
                target="_blank"
                rel="noreferrer noopener"
                className="text-blue-400 hover:text-blue-300 text-xs underline truncate"
              >
                {hostOf(link)} ↗
              </a>
            ))}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onPick}
        disabled={disabled}
        className="mt-auto pt-5 w-full"
        aria-label={`Pick the ${side} contribution`}
      >
        <span
          className={`block w-full px-4 py-3 rounded-xl bg-blue-500 hover:bg-blue-400 text-white font-semibold text-sm transition-colors ${
            disabled ? 'opacity-50' : ''
          }`}
        >
          {side === 'left' ? '← This one' : 'This one →'}
        </span>
      </button>

      {canFlag && (
        <div className="pt-3 min-h-[28px]">
          <FlagControl flagged={flagged} disabled={disabled} onFlag={onFlag} />
        </div>
      )}
    </div>
  )
}

function AuthorChip({ author, pending }: { author: MatchupAuthor | undefined; pending: boolean }) {
  if (!author) {
    // Holds the row's height while the pick is being saved.
    return pending ? (
      <span className="flex items-center gap-2">
        <span className="w-7 h-7 rounded-full bg-white/10 animate-pulse" />
        <span className="h-3 w-24 rounded bg-white/10 animate-pulse" />
      </span>
    ) : null
  }
  const initial = author.name.trim().charAt(0).toUpperCase() || '?'
  const body = (
    <>
      {author.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={author.image}
          alt=""
          className="w-7 h-7 rounded-full object-cover flex-shrink-0 bg-white/10"
        />
      ) : (
        <span className="w-7 h-7 rounded-full bg-white/10 text-gray-300 text-xs font-semibold flex items-center justify-center flex-shrink-0">
          {initial}
        </span>
      )}
      <span className="truncate">{author.name}</span>
    </>
  )
  return author.profileUrl ? (
    <Link
      href={author.profileUrl}
      target="_blank"
      className="flex items-center gap-2 min-w-0 text-white text-sm font-medium hover:text-blue-300"
    >
      {body}
    </Link>
  ) : (
    <span className="flex items-center gap-2 min-w-0 text-white text-sm font-medium">{body}</span>
  )
}

// The previous matchup, in the same left/right order as its cards were shown.
function LastPickRecap({ pick }: { pick: LastPick }) {
  const neither = pick.choice === 'neither'
  const side = (card: MatchupCard) => {
    const picked = card.id === pick.choice
    return (
      <div
        className={`flex flex-col gap-1.5 min-w-0 rounded-xl border px-4 py-3 ${
          picked ? 'border-emerald-400/60 bg-emerald-500/10' : 'border-white/5 opacity-50'
        }`}
      >
        <p className="text-[11px] uppercase tracking-wide text-gray-500">
          {picked ? <span className="text-emerald-300">✓ Your pick</span> : 'Not picked'}
        </p>
        <p className="text-gray-200 text-sm line-clamp-1 break-words">
          {card.title || card.description}
        </p>
        <AuthorChip author={pick.authors?.[card.id]} pending={!pick.authors && !!pick.id} />
      </div>
    )
  }
  return (
    <div>
      <p className="text-gray-500 text-[11px] uppercase tracking-wide mb-2">
        {neither ? 'Last matchup · you picked neither' : 'Last matchup'}
      </p>
      <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-2 md:gap-5 items-stretch">
        {side(pick.cards[0])}
        <span className="hidden md:flex items-center font-bold text-gray-600 text-xs invisible">
          VS
        </span>
        {side(pick.cards[1])}
      </div>
    </div>
  )
}

function Avatar({ author, size = 'w-9 h-9' }: { author: MatchupAuthor; size?: string }) {
  return author.image ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={author.image}
      alt=""
      loading="lazy"
      className={`${size} rounded-full object-cover flex-shrink-0 bg-white/10`}
    />
  ) : (
    <span
      className={`${size} rounded-full bg-white/10 text-gray-300 text-sm font-semibold flex items-center justify-center flex-shrink-0`}
    >
      {author.name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  )
}

type Minimums = { matchups: number; voters: number }

// What an unranked entry is still missing: matchups first, then voters.
function needsLabel(s: Standing, min: Minimums): string {
  const matchups = min.matchups - s.matchups
  if (matchups > 0) return `Needs ${matchups} more`
  const voters = Math.max(1, min.voters - s.voters)
  return `Needs ${voters} more ${voters === 1 ? 'voter' : 'voters'}`
}

function minimumsOf(data: { minMatchups: number; minVoters?: number }): Minimums {
  return { matchups: data.minMatchups, voters: data.minVoters ?? 3 }
}

function EntryStatus({ s, minimums }: { s: Standing; minimums: Minimums }) {
  if (s.status === 'needs-votes') {
    return (
      <span className="text-amber-300/80 text-xs whitespace-nowrap">{needsLabel(s, minimums)}</span>
    )
  }
  return (
    <span
      className={`text-xs tabular-nums whitespace-nowrap ${
        s.status === 'cut' ? 'text-gray-500' : 'text-gray-300'
      }`}
    >
      {Math.round((s.winRate ?? 0) * 100)}% won · {s.matchups} matchups
      {s.status === 'cut' && ' · below cutoff'}
    </span>
  )
}

const PODIUM = [
  'bg-amber-400/20 text-amber-200 border-amber-300/50',
  'bg-slate-300/15 text-slate-100 border-slate-300/40',
  'bg-orange-500/15 text-orange-200 border-orange-400/40',
]

// Position on the leaderboard. The top three get podium colors once they
// have a score; before that the order is provisional, so the number is dim.
function RankBadge({ rank, scored }: { rank: number; scored: boolean }) {
  const tone = !scored
    ? 'bg-white/[0.03] text-gray-500 border-white/10'
    : PODIUM[rank - 1] ?? 'bg-white/5 text-gray-200 border-white/15'
  return (
    <span
      aria-label={`Rank ${rank}`}
      className={`w-9 h-9 flex-shrink-0 flex items-center justify-center rounded-full border font-bold text-sm tabular-nums ${tone}`}
    >
      {rank}
    </span>
  )
}

export function RewardPool({ cycleId }: { cycleId: number }) {
  const pool = communityRewardPool(cycleId, PROJECT_CYCLE)
  if (!pool) return null
  const mooney = Number(pool.mooney.toPrecision(3)).toLocaleString('en-US')
  return (
    <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-xl border border-emerald-400/25 bg-emerald-500/[0.07] px-4 py-2">
      <span className="text-emerald-200/80 text-xs uppercase tracking-wider">
        {cycleLabel(cycleId)} reward pool
      </span>
      <span className="text-white font-semibold text-base">
        {pool.usd != null && <>${pool.usd.toLocaleString('en-US')} USDC + </>}
        {mooney} vMOONEY
      </span>
      <span className="text-gray-400 text-xs">
        10% of the quarter’s budget. The Senate decides the final split.
      </span>
    </span>
  )
}

// A contributor's share of the cycle's reward pool, in tokens. Rounded like
// the pool banner, since it moves with every pick.
function estimateFor(share: number, pool: CommunityRewardPool | null) {
  if (!pool || share <= 0) return null
  return {
    usd: pool.usd == null ? null : Math.round(share * pool.usd).toLocaleString('en-US'),
    mooney: Number((share * pool.mooney).toPrecision(2)).toLocaleString('en-US'),
  }
}

const ESTIMATE_NOTE = 'Subject to final Senate approval and distribution.'

function ContributorItem({
  rank,
  row,
  entries,
  minimums,
  pool,
}: {
  rank: number
  row: ContributorRow
  entries: Standing[]
  minimums: Minimums
  pool: CommunityRewardPool | null
}) {
  const [open, setOpen] = useState(false)
  const counted = entries.filter((e) => e.status === 'paid').length
  const estimate = row.share ? estimateFor(row.share, pool) : null
  const estimateText = estimate
    ? `${estimate.usd != null ? `$${estimate.usd} + ` : ''}${estimate.mooney} vMOONEY`
    : null
  const identity = (
    <>
      <Avatar author={row.author} />
      <span className="min-w-0">
        <span className="block text-white font-medium text-sm truncate group-hover/profile:underline">
          {row.author.name}
        </span>
        <span className="block text-gray-500 text-xs">
          {entries.length} contribution{entries.length === 1 ? '' : 's'}
          {row.rankedEntries > 0 && ` · ${counted} above cutoff`}
        </span>
      </span>
    </>
  )
  return (
    <li className="border-b border-white/5">
      {/* The whole row toggles the entry list; the name and the share sit
          above that button so they can link out and show the estimate. */}
      <div className="relative flex items-center gap-3 py-3 px-1 hover:bg-white/[0.03]">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={`${open ? 'Hide' : 'Show'} ${row.author.name}'s contributions`}
          className="absolute inset-0 w-full"
        />
        <span className="relative pointer-events-none">
          <RankBadge rank={rank} scored={!!row.share} />
        </span>
        <span className="min-w-0 flex-1 flex">
          {row.author.profileUrl ? (
            <Link
              href={row.author.profileUrl}
              title={`View ${row.author.name}'s profile`}
              className="group/profile relative z-10 min-w-0 flex items-center gap-3"
            >
              {identity}
            </Link>
          ) : (
            <span className="relative min-w-0 flex items-center gap-3 pointer-events-none">
              {identity}
            </span>
          )}
        </span>
        <span className="text-right whitespace-nowrap tabular-nums">
          {row.share === null ? (
            <span className="relative pointer-events-none text-amber-300/80 text-xs">
              Needs more votes
            </span>
          ) : row.share > 0 ? (
            <span
              tabIndex={estimateText ? 0 : undefined}
              aria-label={
                estimateText
                  ? `${(row.share * 100).toFixed(
                      1
                    )}%. Current estimate: ${estimateText}. ${ESTIMATE_NOTE}`
                  : undefined
              }
              className="group/share relative z-10 inline-block text-emerald-300 font-semibold text-sm cursor-help outline-none"
            >
              {(row.share * 100).toFixed(1)}%
              {estimateText && (
                <span
                  role="tooltip"
                  className="pointer-events-none absolute right-0 bottom-full mb-2 w-60 rounded-lg border border-emerald-400/25 bg-[#0b0d1f] px-3 py-2 text-left font-normal shadow-xl opacity-0 translate-y-1 transition group-hover/share:opacity-100 group-hover/share:translate-y-0 group-focus/share:opacity-100 group-focus/share:translate-y-0"
                >
                  <span className="block text-gray-400 text-[11px] uppercase tracking-wider">
                    Current estimate
                  </span>
                  <span className="block text-white text-sm font-semibold whitespace-normal">
                    {estimateText}
                  </span>
                  <span className="block mt-1 text-gray-500 text-[11px] whitespace-normal">
                    {ESTIMATE_NOTE}
                  </span>
                </span>
              )}
            </span>
          ) : (
            <span className="relative pointer-events-none text-gray-500 text-xs">Below cutoff</span>
          )}
        </span>
        <span
          className={`relative pointer-events-none text-gray-500 text-xs transition-transform ${
            open ? 'rotate-90' : ''
          }`}
        >
          ▸
        </span>
      </div>
      {open && (
        <div className="pl-10 pr-1 pb-4">
          {estimateText && (
            <p className="mb-3 text-xs text-gray-400">
              Current estimate:{' '}
              <span className="text-emerald-300 font-semibold">{estimateText}</span>
              <span className="text-gray-500"> · {ESTIMATE_NOTE}</span>
            </p>
          )}
          <ol className="flex flex-col gap-2">
            {entries.map((e, i) => (
              <li
                key={e.card.id}
                className={`flex items-start gap-3 rounded-lg bg-white/[0.03] border border-white/5 px-3 py-2 ${
                  e.status === 'cut' ? 'opacity-60' : ''
                }`}
              >
                <span className="text-gray-500 text-xs tabular-nums pt-0.5">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-gray-200 text-sm line-clamp-1 break-words">
                    {e.card.title || e.card.description}
                  </span>
                  <span className="block text-gray-500 text-xs line-clamp-1 break-words">
                    {e.card.areas.slice(0, MAX_AREAS_SHOWN).join(' · ')}
                  </span>
                </span>
                <EntryStatus s={e} minimums={minimums} />
              </li>
            ))}
          </ol>
          {row.author.profileUrl && (
            <Link
              href={row.author.profileUrl}
              target="_blank"
              className="inline-block mt-3 text-blue-400 hover:text-blue-300 text-xs underline"
            >
              View profile ↗
            </Link>
          )}
        </div>
      )}
    </li>
  )
}

function Contributors({ data }: { data: StandingsResponse | null }) {
  if (!data) {
    return <p className="text-gray-500 text-sm">Loading standings…</p>
  }
  if (data.contributors.length === 0) {
    return <p className="text-gray-500 text-sm">No contributions in the last 90 days yet.</p>
  }
  const byId = new Map(data.standings.map((s) => [s.card.id, s]))
  const pool = data.cycleId == null ? null : communityRewardPool(data.cycleId, PROJECT_CYCLE)
  return (
    <ol>
      {data.contributors.map((row, i) => (
        <ContributorItem
          key={row.key}
          rank={i + 1}
          row={row}
          entries={row.entryIds.map((id) => byId.get(id)).filter((s): s is Standing => !!s)}
          minimums={minimumsOf(data)}
          pool={pool}
        />
      ))}
    </ol>
  )
}

function Standings({ data }: { data: StandingsResponse | null }) {
  if (!data) {
    return <p className="text-gray-500 text-sm">Loading standings…</p>
  }
  if (data.standings.length === 0) {
    return <p className="text-gray-500 text-sm">No contributions in the last 90 days yet.</p>
  }

  return (
    <div>
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="text-gray-500 text-xs uppercase tracking-wide border-b border-white/10">
            <th className="py-2 px-1 font-medium">#</th>
            <th className="py-2 px-1 font-medium">Contribution</th>
            <th className="py-2 px-1 font-medium text-right hidden sm:table-cell">Matchups</th>
            <th className="py-2 px-1 font-medium text-right hidden sm:table-cell">Win rate</th>
            <th className="py-2 px-1 font-medium text-right">Share</th>
          </tr>
        </thead>
        <tbody>
          {data.standings.map((s: Standing, i) => (
            <tr key={s.card.id} className="border-b border-white/5 align-top">
              <td className="py-3 px-1 text-gray-500 tabular-nums">{i + 1}</td>
              <td className="py-3 px-1 max-w-[420px]">
                <span className="flex flex-wrap items-center gap-x-2 mb-0.5">
                  {s.card.areas.length > 0 && (
                    <span className="text-blue-300 text-xs">
                      {s.card.areas.slice(0, MAX_AREAS_SHOWN).join(' · ')}
                      {s.card.areas.length > MAX_AREAS_SHOWN &&
                        ` +${s.card.areas.length - MAX_AREAS_SHOWN}`}
                    </span>
                  )}
                  {s.flags > 0 && (
                    <span className="text-amber-300/80 text-xs">
                      ⚑ {s.flags} flag{s.flags === 1 ? '' : 's'}
                    </span>
                  )}
                </span>
                <span className="text-gray-200 font-medium line-clamp-1 break-words">
                  {s.card.title}
                </span>
                <span className="text-gray-400 line-clamp-2 break-words">{s.card.description}</span>
                <span className="sm:hidden block text-gray-500 text-xs mt-1 tabular-nums">
                  {s.matchups} matchups
                  {s.winRate === null ? '' : ` · ${Math.round(s.winRate * 100)}% won`}
                </span>
              </td>
              <td className="py-3 px-1 text-right text-gray-300 tabular-nums hidden sm:table-cell">
                {s.matchups}
              </td>
              <td className="py-3 px-1 text-right text-gray-300 tabular-nums hidden sm:table-cell">
                {s.winRate === null ? '—' : `${Math.round(s.winRate * 100)}%`}
              </td>
              <td className="py-3 pl-3 pr-1 text-right tabular-nums whitespace-nowrap">
                {s.status === 'paid' && (
                  <span className="text-emerald-300 font-semibold">
                    {((s.share ?? 0) * 100).toFixed(1)}%
                  </span>
                )}
                {s.status === 'cut' && <span className="text-gray-500">Below cutoff</span>}
                {s.status === 'needs-votes' && (
                  <span className="text-amber-300/80 text-xs">
                    {needsLabel(s, minimumsOf(data))}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export type MatchupProgress = {
  /** This voter's evaluations since the submission gate went live; null until known. */
  evaluations: number | null
  /** Every evaluation this voter has made, all time; null until known. */
  picksTotal: number | null
  /** The open cycle, for the reward pool; null until standings load. */
  cycleId: number | null
}

// The evaluation half of /contributions: a head-to-head matchup, then the
// standings those picks produce. `onProgress` reports the voter's evaluation
// count so the page can gate submissions on it. `submissions` is the full list
// of submissions, shown in place of the standings from its own tab.
export default function ContributionMatchups({
  onProgress,
  submissions,
}: {
  onProgress?: (progress: MatchupProgress) => void
  submissions?: ReactNode
}) {
  const { ready, authenticated, login } = usePrivy()
  const account = useActiveAccount()
  // Voting is for signed-in Citizens; the server checks both.
  const voter = authenticated && account?.address ? account.address.toLowerCase() : null
  const [gate, setGate] = useState<Gate | null>(null)
  const [matchup, setMatchup] = useState<MatchupResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [lastPick, setLastPick] = useState<LastPick | null>(null)
  const [sessionPicks, setSessionPicks] = useState(0)
  const [flagged, setFlagged] = useState<Record<string, boolean>>({})
  // Local-testing escape hatch for the daily limit; ignored by a deployed build.
  const [ignoreLimit, setIgnoreLimit] = useState(false)
  const [standings, setStandings] = useState<StandingsResponse | null>(null)
  const [view, setView] = useState<'people' | 'entries' | 'submissions'>('people')
  // The pair after the one on screen, fetched while the voter reads, so a
  // pick can move on without waiting for the network.
  const upcoming = useRef<{ after: string; promise: Promise<MatchupResponse> } | null>(null)

  const loadStandings = useCallback(async () => {
    try {
      const res = await fetch('/api/contributions/matchup-standings')
      if (res.ok) setStandings(await res.json())
    } catch {
      // standings are secondary; keep the last good copy
    }
  }, [])

  const fetchMatchup = useCallback(
    async (exclude: string[] = []): Promise<MatchupResponse> => {
      const params = new URLSearchParams({ voter: voter || '' })
      if (exclude.length > 0) params.set('exclude', exclude.join(','))
      const res = await authFetch(`/api/contributions/matchup?${params}`)
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        const message = body?.message || 'Could not load a matchup'
        if (body?.reason === 'sign-in' || body?.reason === 'not-citizen') {
          throw new GateError(message, body.reason)
        }
        throw new Error(message)
      }
      return body
    },
    [voter]
  )

  // `ahead` is a pair fetched earlier; `exclude` keeps the cards just judged
  // out of a fresh fetch, whose pick may not be saved yet; `minVotes` covers
  // a count read before that pick was saved.
  const loadMatchup = useCallback(
    async (
      options: {
        ahead?: Promise<MatchupResponse>
        exclude?: string[]
        minVotes?: number
        minPicks?: number
        minSkips?: number
      } = {}
    ) => {
      if (!voter) return
      setLoading(true)
      setError(null)
      setGate(null)
      try {
        let body: MatchupResponse
        try {
          body = await (options.ahead ?? fetchMatchup(options.exclude))
        } catch (err) {
          if (!options.ahead) throw err
          body = await fetchMatchup(options.exclude)
        }
        const next = {
          ...body,
          votesToday: Math.max(body.votesToday, options.minVotes ?? 0),
          picksTotal: Math.max(body.picksTotal, options.minPicks ?? 0),
          // A pick still being saved counts here as it does in the total.
          gateEvaluations:
            body.gateEvaluations + Math.max(0, (options.minPicks ?? 0) - body.picksTotal),
          skipsToday: Math.max(body.skipsToday, options.minSkips ?? 0),
        }
        setMatchup(next)
        upcoming.current = null
        if (next.cards && next.matchupId) {
          const promise = fetchMatchup(next.cards.map((c) => c.id))
          promise.catch(() => {}) // surfaced when it's used
          upcoming.current = { after: next.matchupId, promise }
        }
      } catch (err) {
        if (err instanceof GateError) {
          setGate(err.gate)
          setMatchup(null)
        } else setError(err instanceof Error ? err.message : 'Could not load a matchup')
      } finally {
        setLoading(false)
      }
    },
    [voter, fetchMatchup]
  )

  useEffect(() => {
    if (voter) loadMatchup()
    else if (ready) {
      // Signed out: nothing to load, and no pair left over from another account.
      setMatchup(null)
      setLastPick(null)
      setLoading(false)
    }
  }, [voter, ready, loadMatchup])

  useEffect(() => {
    loadStandings()
  }, [loadStandings])

  // Tell the server once per visit who showed up (signed out, a Citizen, or
  // not), so we can tell "nobody came" from "people were turned away".
  const visitSent = useRef<string | null>(null)
  useEffect(() => {
    // Signed in but the wallet hasn't loaded yet: wait, or it counts as signed out.
    if (!ready || (authenticated && !voter)) return
    const who = voter || 'signed-out'
    if (visitSent.current === who) return
    visitSent.current = who
    authFetch('/api/contributions/matchup-visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ voter: voter || '' }),
    }).catch(() => {})
  }, [ready, authenticated, voter])

  const atLimit =
    !!matchup && matchup.storage && !ignoreLimit && matchup.votesToday >= matchup.maxVotesPerDay

  const skipsLeft = matchup ? Math.max(0, matchup.maxSkipsPerDay - matchup.skipsToday) : 0

  // Saves a pick in the background; the page has already moved on.
  const savePick = useCallback(
    async (matchupId: string, next: Choice | null) => {
      const dropRecap = () => setLastPick((p) => (p?.id === matchupId ? null : p))
      try {
        const res = await authFetch('/api/contributions/matchup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            voter,
            matchupId,
            winnerId: next,
            ignoreDailyLimit: ignoreLimit,
          }),
        })
        const body = await res.json()
        if (!res.ok) {
          if (next) dropRecap()
          if (res.status === 429 && next) {
            setMatchup((m) => (m ? { ...m, votesToday: m.maxVotesPerDay } : m))
            return
          }
          if (res.status === 429) {
            setMatchup((m) => (m ? { ...m, skipsToday: m.maxSkipsPerDay } : m))
          }
          throw new Error(body?.message || 'Could not save your pick')
        }
        const pick = body as PickResponse
        if (!next) {
          setMatchup((m) => (m ? { ...m, skipsToday: Math.max(m.skipsToday, pick.skipsToday) } : m))
          return
        }
        setSessionPicks((n) => n + 1)
        setMatchup((m) => (m ? { ...m, votesToday: Math.max(m.votesToday, pick.votesToday) } : m))
        setLastPick((p) => (p?.id === matchupId ? { ...p, authors: pick.authors } : p))
        loadStandings()
      } catch (err) {
        if (next) dropRecap()
        setError(err instanceof Error ? err.message : 'Could not save your pick')
      }
    },
    [voter, ignoreLimit, loadStandings]
  )

  // `next` is a contribution id, 'neither', or null to skip. The next pair
  // shows at once; the pick saves in the background and the recap fills in
  // who did the work when it lands.
  const submit = useCallback(
    (next: Choice | null) => {
      if (!matchup?.cards || loading || !voter) return
      const { matchupId, cards, votesToday } = matchup
      if (!next && skipsLeft <= 0) return
      if (next) setLastPick({ id: matchupId, cards, choice: next, authors: null })
      if (matchupId) savePick(matchupId, next)
      loadMatchup({
        ahead:
          matchupId && upcoming.current?.after === matchupId ? upcoming.current.promise : undefined,
        exclude: cards.map((c) => c.id),
        minVotes: votesToday + (next && matchupId ? 1 : 0),
        minPicks: matchup.picksTotal + (next && matchupId ? 1 : 0),
        minSkips: matchup.skipsToday + (!next && matchupId ? 1 : 0),
      })
    },
    [matchup, loading, voter, skipsLeft, savePick, loadMatchup]
  )

  const flag = useCallback(
    async (contributionId: string, reason: FlagReason) => {
      if (!voter) return
      setFlagged((f) => ({ ...f, [contributionId]: true }))
      try {
        const res = await authFetch('/api/contributions/matchup-flag', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ voter, contributionId, reason }),
        })
        if (!res.ok) {
          const body = await res.json().catch(() => ({}))
          throw new Error(body?.message || 'Could not save your flag')
        }
        loadStandings()
      } catch (err) {
        setFlagged((f) => ({ ...f, [contributionId]: false }))
        setError(err instanceof Error ? err.message : 'Could not save your flag')
      }
    },
    [voter, loadStandings]
  )

  // ← / → to pick, N for neither, S to skip.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return
      // Enter/Space on a focused button or link already clicks it.
      if (target && /^(BUTTON|A)$/.test(target.tagName) && /^(Enter| )$/.test(e.key)) return
      if (!matchup?.cards || loading || atLimit) return
      const key = e.key.toLowerCase()
      if (key === 'arrowleft') submit(matchup.cards[0].id)
      else if (key === 'arrowright') submit(matchup.cards[1].id)
      else if (key === 'n') submit('neither')
      else if (key === 's') submit(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [matchup, loading, atLimit, submit])

  const evaluations = matchup && voter ? matchup.gateEvaluations : null
  const picksTotal = matchup && voter ? matchup.picksTotal : null
  const cycleId = standings?.cycleId ?? null
  useEffect(() => {
    onProgress?.({ evaluations, picksTotal, cycleId })
  }, [onProgress, evaluations, picksTotal, cycleId])

  const cards = matchup?.cards
  const busy = loading

  const renderCard = (i: 0 | 1) => {
    const card = cards![i]
    return (
      <ContributionCard
        key={card.id}
        card={card}
        side={i === 0 ? 'left' : 'right'}
        disabled={busy}
        flagged={!!flagged[card.id]}
        canFlag={matchup?.storage ?? false}
        onPick={() => submit(card.id)}
        onFlag={(reason) => flag(card.id, reason)}
      />
    )
  }

  const windowDays = standings?.windowDays ?? 90

  return (
    <>
      <section id="evaluate" className="flex flex-col gap-5 scroll-mt-24">
        <div>
          <p className="text-blue-400 font-heading font-semibold text-xs mb-1">
            EVALUATE YOUR PEERS
          </p>
          <p className="text-gray-400 text-sm">
            Read two contributions from the last {windowDays} days and pick the one that had more
            impact. Authors are hidden until you pick, so the work is judged on its own.
          </p>
        </div>

        {matchup && !matchup.storage && (
          <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-amber-200 text-sm">
            Preview mode: vote storage isn&apos;t configured on this deployment, so picks
            aren&apos;t saved.
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <h2 className="text-white font-bold text-lg md:text-2xl">{QUESTION}</h2>
          {matchup?.storage && (
            <p
              className={`text-xs tabular-nums whitespace-nowrap ${
                matchup.votesToday > matchup.maxVotesPerDay ? 'text-amber-300/80' : 'text-gray-400'
              }`}
            >
              {matchup.votesToday} / {matchup.maxVotesPerDay} picks today
            </p>
          )}
        </div>

        {lastPick && <LastPickRecap pick={lastPick} />}

        {error && (
          <div className="flex items-center justify-between gap-4 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3">
            <p className="text-red-200 text-sm">{error}</p>
            <button
              type="button"
              onClick={() => loadMatchup()}
              className="text-red-100 text-sm underline whitespace-nowrap"
            >
              Try again
            </button>
          </div>
        )}

        {ready && !voter ? (
          <div className="rounded-2xl border border-white/10 bg-white/5 px-6 py-10 text-center">
            <p className="text-white font-semibold mb-1">Sign in to vote</p>
            <p className="text-gray-400 text-sm">
              Matchups are open to MoonDAO Citizens. Anyone can see the standings below.
            </p>
            <button
              type="button"
              onClick={() => login()}
              className="mt-4 px-5 py-2 rounded-xl bg-white text-black font-semibold text-sm hover:bg-gray-200"
            >
              Sign in
            </button>
          </div>
        ) : gate === 'sign-in' ? (
          // Signed in here, but the server could not confirm the session.
          <div className="rounded-2xl border border-white/10 bg-white/5 px-6 py-10 text-center">
            <p className="text-white font-semibold mb-1">We couldn’t confirm your sign-in</p>
            <p className="text-gray-400 text-sm">
              Your session may have expired. Try again, or sign out and back in.
            </p>
            <button
              type="button"
              onClick={() => loadMatchup()}
              className="mt-4 px-5 py-2 rounded-xl bg-white text-black font-semibold text-sm hover:bg-gray-200"
            >
              Try again
            </button>
          </div>
        ) : gate === 'not-citizen' ? (
          <div className="rounded-2xl border border-white/10 bg-white/5 px-6 py-10 text-center">
            <p className="text-white font-semibold mb-1">Voting is for Citizens</p>
            <p className="text-gray-400 text-sm">
              This wallet doesn’t hold an active MoonDAO Citizen. Anyone can see the standings
              below.
            </p>
            <Link
              href="/join"
              className="inline-block mt-4 text-blue-400 hover:text-blue-300 text-sm underline"
            >
              Become a Citizen
            </Link>
          </div>
        ) : atLimit ? (
          <div className="rounded-2xl border border-white/10 bg-white/5 px-6 py-10 text-center">
            <p className="text-white font-semibold mb-1">
              {matchup?.votesToday} / {matchup?.maxVotesPerDay} picks today. Thank you!
            </p>
            <p className="text-gray-400 text-sm">
              Come back tomorrow for more matchups. Standings update as picks come in, and new
              contributions join the pool as they’re submitted.
            </p>
            {process.env.NODE_ENV === 'development' && (
              <button
                type="button"
                onClick={() => {
                  setIgnoreLimit(true)
                  loadMatchup()
                }}
                className="mt-4 text-blue-400 hover:text-blue-300 text-sm underline"
              >
                Continue anyway (local testing only)
              </button>
            )}
          </div>
        ) : !cards && !loading && !error ? (
          <div className="rounded-2xl border border-white/10 bg-white/5 px-6 py-10 text-center">
            <p className="text-white font-semibold mb-1">Not enough contributions to compare</p>
            <p className="text-gray-400 text-sm">
              Matchups need at least two contributions from the last {windowDays} days
              {matchup ? ` (found ${matchup.poolSize}).` : '.'}
            </p>
          </div>
        ) : (
          <div className="relative">
            <div
              className={`grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-4 md:gap-5 items-stretch transition-opacity ${
                loading && !cards ? 'opacity-0' : loading ? 'opacity-50' : 'opacity-100'
              }`}
            >
              {cards ? (
                <>
                  {renderCard(0)}
                  <div className="flex md:flex-col items-center justify-center gap-3">
                    <span className="font-bold text-gray-500 text-sm">VS</span>
                  </div>
                  {renderCard(1)}
                </>
              ) : (
                <div className="h-64" />
              )}
            </div>
            {loading && !cards && (
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="w-6 h-6 rounded-full border-2 border-white/20 border-t-white animate-spin" />
              </div>
            )}
          </div>
        )}

        {cards && !atLimit && (
          <div className="flex flex-wrap items-center justify-center gap-3">
            <>
              <button
                type="button"
                onClick={() => submit('neither')}
                disabled={busy}
                className="px-5 py-2 rounded-xl border border-white/15 text-gray-300 hover:bg-white/5 text-sm disabled:opacity-50"
                title="Neither is something the community should reward: it counts against both"
              >
                Neither deserves a reward
              </button>
              <button
                type="button"
                onClick={() => submit(null)}
                disabled={busy || skipsLeft <= 0}
                className="px-5 py-2 rounded-xl border border-white/15 text-gray-300 hover:bg-white/5 text-sm disabled:opacity-50"
                title={
                  skipsLeft > 0
                    ? "Can't decide: nothing is counted"
                    : 'No skips left today. Pick one, or Neither.'
                }
              >
                Skip ({skipsLeft} left)
              </button>
            </>
          </div>
        )}
        {cards && !atLimit && (
          <p className="text-gray-500 text-xs text-center -mt-2 hidden md:block">
            Keyboard: ← / → to pick, N for neither, S to skip
            {sessionPicks > 0 &&
              ` · ${sessionPicks} pick${sessionPicks === 1 ? '' : 's'} this visit`}
          </p>
        )}

        <details className="group rounded-xl border border-white/10 bg-white/[0.03]">
          <summary className="cursor-pointer list-none px-4 py-3 text-sm text-gray-300 hover:text-white flex items-center gap-2">
            <span className="text-gray-500 text-xs transition-transform group-open:rotate-90">
              ▸
            </span>
            How evaluation and scoring work
          </summary>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 px-4 pb-4">
            {[
              [
                'Pick one, or neither',
                'Choose the one you think had more impact, then see who did the work. If neither is something the community should reward, such as simply attending a meeting, pick “Neither”: it counts against both.',
              ],
              [
                'Least-compared first',
                'Contributions with the fewest matchups show up first, so every one gets enough votes. You never see your own work, two contributions by the same person, or the same pair twice, and you see any one contribution at most 3 times a day.',
              ],
              [
                'Quality over quantity',
                'A contribution is worth its win rate squared. A person’s best counts in full and each extra one counts for less, so one strong contribution beats many weak ones.',
              ],
              [
                'Bottom quarter cut',
                `Contributions need ${standings?.minMatchups ?? 5} matchups from at least ${
                  standings?.minVoters ?? 3
                } different evaluators to be ranked; the bottom 25% earn nothing. Flags go to the Senate and don’t change scores.`,
              ],
            ].map(([title, body]) => (
              <div key={title} className="bg-white/5 border border-white/10 rounded-xl px-4 py-3">
                <p className="text-white font-semibold text-sm mb-1">{title}</p>
                <p className="text-gray-400 text-xs leading-relaxed">{body}</p>
              </div>
            ))}
          </div>
        </details>
      </section>

      <section id="standings" className="scroll-mt-24">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <h2 className="text-white font-heading font-semibold text-xl">
            {view === 'submissions' ? 'All submissions' : `Standings · last ${windowDays} days`}
          </h2>
          {standings && view !== 'submissions' && (
            <p className="text-gray-500 text-xs">
              Evaluations ·{' '}
              {matchup && voter && (
                <>
                  You: <span className="text-gray-300">{matchup.picksTotal}</span> ·{' '}
                </>
              )}
              Everyone: <span className="text-gray-300">{standings.totalPicks}</span>
            </p>
          )}
        </div>
        <p className="text-gray-500 text-xs -mt-2 mb-4">
          {view === 'submissions'
            ? 'Everything submitted, newest first, grouped by contributor.'
            : `Ranks every contribution submitted in the last ${windowDays} days. Older work drops off as new work comes in.`}
        </p>
        <div className="flex flex-wrap gap-2 mb-3" role="tablist">
          {(
            [
              ['people', 'Contributors'],
              ['entries', 'Contributions'],
              ...(submissions ? ([['submissions', 'All submissions']] as const) : []),
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id}
              onClick={() => setView(id)}
              className={`px-3 py-1.5 rounded-lg text-sm ${
                id === 'submissions' ? 'ml-auto border border-white/10 ' : ''
              }${view === id ? 'bg-white/10 text-white' : 'text-gray-400 hover:text-gray-200'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {/* Stays mounted so the list loads once and the page can count from it. */}
        {submissions && <div className={view === 'submissions' ? '' : 'hidden'}>{submissions}</div>}
        {view === 'submissions' ? null : view === 'people' ? (
          <>
            <p className="text-gray-500 text-xs mb-2">
              A person’s best contribution counts in full, their second at half, their third at a
              third, and so on. Open a row to see their contributions ranked.
            </p>
            <Contributors data={standings} />
          </>
        ) : (
          <Standings data={standings} />
        )}
      </section>
    </>
  )
}
