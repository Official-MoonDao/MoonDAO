import { usePrivy } from '@privy-io/react-auth'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useActiveAccount } from 'thirdweb/react'
import { MAX_AREAS_SHOWN, type MatchupCard } from '@/lib/contributions/matchups'
import { authFetch } from '@/components/contribution/ContributionMatchups'
import type { MatchupResponse, PickResponse } from '@/pages/api/contributions/matchup'

const FULL_PAGE = '/contributions#evaluate'
type Choice = string | 'neither'
type Recap = { matchupId: string | null; title: string; author: string | null }

function PreviewCard({
  card,
  disabled,
  onPick,
}: {
  card: MatchupCard
  disabled: boolean
  onPick: () => void
}) {
  const [expanded, setExpanded] = useState(false)
  const long = card.description.length > 160 || card.description.includes('\n')
  const areas = card.areas.slice(0, MAX_AREAS_SHOWN).join(' · ')

  return (
    <div className="flex flex-col min-w-0 bg-white/[0.04] border border-white/10 hover:border-blue-400/50 rounded-xl p-3 transition-colors">
      {areas && <p className="text-blue-300 text-[11px] font-medium truncate mb-1">{areas}</p>}
      {card.title && (
        <p className="text-white text-sm font-semibold leading-snug line-clamp-2 break-words mb-1">
          {card.title}
        </p>
      )}
      {/* The full text opens in place, so nobody has to vote on an excerpt. */}
      <p
        className={`text-gray-300 text-xs leading-relaxed whitespace-pre-line break-words ${
          expanded ? 'max-h-40 overflow-y-auto pr-1' : 'line-clamp-3'
        }`}
      >
        {card.description}
      </p>
      {(long || card.links.length > 0) && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="self-start text-blue-400 hover:text-blue-300 text-[11px] mt-1"
        >
          {expanded ? 'Show less' : 'Read full'}
        </button>
      )}
      {expanded && card.links.length > 0 && (
        <div className="flex flex-col gap-0.5 mt-1">
          {card.links.map((link) => (
            <a
              key={link}
              href={link}
              target="_blank"
              rel="noreferrer noopener"
              className="text-blue-400 hover:text-blue-300 text-[11px] underline truncate"
            >
              {link.replace(/^https?:\/\/(www\.)?/, '')} ↗
            </a>
          ))}
        </div>
      )}
      <button type="button" onClick={onPick} disabled={disabled} className="mt-auto pt-3 w-full">
        <span
          className={`block w-full px-3 py-2 rounded-lg bg-blue-500 hover:bg-blue-400 text-white font-semibold text-xs transition-colors ${
            disabled ? 'opacity-50' : ''
          }`}
        >
          This one
        </span>
      </button>
    </div>
  )
}

// One live matchup on the dashboard: the same pairs and the same vote as
// /contributions, without the standings, flags or keyboard shortcuts. Renders
// nothing when there is no pair to show (not a Citizen, pool too small, error).
// `onPickSaved` fires after a counted pick so the page can refresh rankings.
export type MatchupStatus = {
  /** Whether there is a pair on screen to judge. */
  hasPair: boolean
  votesToday: number
  maxVotesPerDay: number
  /** Every pick this Citizen has made, all time. */
  picksTotal: number
}

export default function DashboardMatchupPreview({
  onPickSaved,
  onStatus,
}: {
  onPickSaved?: () => void
  /** Fires once a matchup has loaded and on each change; null when the card is hidden. */
  onStatus?: (status: MatchupStatus | null) => void
}) {
  const { authenticated } = usePrivy()
  const account = useActiveAccount()
  const voter = authenticated && account?.address ? account.address.toLowerCase() : null
  const [matchup, setMatchup] = useState<MatchupResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [hidden, setHidden] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [recap, setRecap] = useState<Recap | null>(null)
  // Local-testing escape hatch for the daily limit; ignored by a deployed build.
  const [ignoreLimit, setIgnoreLimit] = useState(false)
  // Ignores a response that belongs to an earlier request or another wallet.
  const request = useRef(0)

  const load = useCallback(
    async (after?: MatchupResponse, counted?: { vote: boolean; skip: boolean }) => {
      if (!voter) return
      const id = ++request.current
      setLoading(true)
      try {
        const params = new URLSearchParams({ voter })
        // The pick for these cards may not be saved yet; keep them out.
        if (after?.cards) params.set('exclude', after.cards.map((c) => c.id).join(','))
        const res = await authFetch(`/api/contributions/matchup?${params}`)
        const body = await res.json().catch(() => ({}))
        if (id !== request.current) return
        if (!res.ok) {
          setHidden(true)
          return
        }
        const next = body as MatchupResponse
        setMatchup({
          ...next,
          // A count read before the last pick was saved.
          votesToday: Math.max(next.votesToday, (after?.votesToday ?? 0) + (counted?.vote ? 1 : 0)),
          skipsToday: Math.max(next.skipsToday, (after?.skipsToday ?? 0) + (counted?.skip ? 1 : 0)),
        })
      } catch {
        if (id === request.current) setHidden(true)
      } finally {
        if (id === request.current) setLoading(false)
      }
    },
    [voter]
  )

  useEffect(() => {
    if (!onStatus) return
    if (hidden) onStatus(null)
    else if (matchup)
      onStatus({
        hasPair: !!matchup.cards,
        votesToday: matchup.votesToday,
        maxVotesPerDay: matchup.maxVotesPerDay,
        picksTotal: Math.max(matchup.picksTotal, matchup.votesToday),
      })
  }, [matchup, hidden, onStatus])

  useEffect(() => {
    setMatchup(null)
    setRecap(null)
    setHidden(false)
    setError(null)
    if (voter) load()
  }, [voter, load])

  const submit = useCallback(
    (choice: Choice | null) => {
      if (!matchup?.cards || loading || !voter) return
      const { matchupId, cards } = matchup
      const saved = !!matchupId
      setError(null)
      if (choice) {
        const picked = cards.find((c) => c.id === choice)
        setRecap({
          matchupId,
          title: picked ? picked.title || picked.description : 'Neither',
          author: null,
        })
      }
      if (matchupId) {
        authFetch('/api/contributions/matchup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            voter,
            matchupId,
            winnerId: choice,
            ignoreDailyLimit: ignoreLimit,
          }),
        })
          .then(async (res) => {
            const body = await res.json().catch(() => ({}))
            if (!res.ok) {
              if (res.status === 429) {
                setMatchup((m) =>
                  m
                    ? choice
                      ? { ...m, votesToday: m.maxVotesPerDay }
                      : { ...m, skipsToday: m.maxSkipsPerDay }
                    : m
                )
              }
              throw new Error(body?.message || 'Could not save your pick')
            }
            if (!choice) return
            const author = (body as PickResponse).authors?.[choice]?.name ?? null
            setRecap((r) => (r?.matchupId === matchupId ? { ...r, author } : r))
            onPickSaved?.()
          })
          .catch((err) => {
            setRecap((r) => (r?.matchupId === matchupId ? null : r))
            setError(err instanceof Error ? err.message : 'Could not save your pick')
          })
      }
      load(matchup, { vote: saved && !!choice, skip: saved && !choice })
    },
    [matchup, loading, voter, load, onPickSaved, ignoreLimit]
  )

  if (!voter || hidden || !matchup) return null

  const cards = matchup.cards
  const atLimit = matchup.storage && !ignoreLimit && matchup.votesToday >= matchup.maxVotesPerDay
  const skipsLeft = Math.max(0, matchup.maxSkipsPerDay - matchup.skipsToday)
  // Nothing to compare and nothing to report: leave the space to the feed.
  if (!cards && !atLimit && !recap) return null

  return (
    <div className="bg-white/[0.03] backdrop-blur-xl border border-white/10 rounded-2xl p-4 sm:p-5 flex-shrink-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 mb-3">
        <div className="min-w-0">
          <p className="text-blue-400 font-heading font-semibold text-[11px] tracking-wide">
            EVALUATE YOUR PEERS
          </p>
          <p className="text-white text-sm font-semibold">Which contribution was more impactful?</p>
        </div>
        <div className="flex items-center gap-3 text-xs whitespace-nowrap">
          {matchup.storage && (
            <span className="text-gray-400 tabular-nums">
              {matchup.votesToday} / {matchup.maxVotesPerDay} today
            </span>
          )}
          <Link href={FULL_PAGE} className="text-blue-400 hover:text-blue-300 font-medium">
            {matchup.votesToday > 0 ? 'Keep going →' : 'Open →'}
          </Link>
        </div>
      </div>

      {error && <p className="text-red-300 text-xs mb-2">{error}</p>}

      {atLimit ? (
        <p className="text-gray-400 text-sm">
          That’s all your picks for today. Thank you! See how they moved the{' '}
          <Link href="/contributions#standings" className="text-blue-400 hover:text-blue-300">
            standings
          </Link>
          .
          {process.env.NODE_ENV === 'development' && (
            <button
              type="button"
              onClick={() => setIgnoreLimit(true)}
              className="block mt-2 text-blue-400 hover:text-blue-300 text-xs underline"
            >
              Continue anyway (local testing only)
            </button>
          )}
        </p>
      ) : cards ? (
        <>
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch transition-opacity ${
              loading ? 'opacity-50' : ''
            }`}
          >
            {cards.map((card) => (
              <PreviewCard
                key={card.id}
                card={card}
                disabled={loading}
                onPick={() => submit(card.id)}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 mt-3 text-[11px]">
            <p className="text-gray-500 min-w-0 truncate">
              {recap ? (
                <>
                  <span className="text-emerald-300">✓ Picked</span>{' '}
                  <span className="text-gray-300">{recap.title}</span>
                  {recap.author && <> by {recap.author}</>}
                </>
              ) : matchup.storage ? (
                'Authors are hidden until you pick.'
              ) : (
                'Preview mode: picks aren’t saved here.'
              )}
            </p>
            <div className="flex items-center gap-3 ml-auto">
              <button
                type="button"
                onClick={() => submit('neither')}
                disabled={loading}
                className="text-gray-400 hover:text-gray-200 disabled:opacity-50"
                title="Neither is something the community should reward: it counts against both"
              >
                Neither
              </button>
              <button
                type="button"
                onClick={() => submit(null)}
                disabled={loading || skipsLeft <= 0}
                className="text-gray-400 hover:text-gray-200 disabled:opacity-50"
                title={
                  skipsLeft > 0
                    ? "Can't decide: nothing is counted"
                    : 'No skips left today. Pick one, or Neither.'
                }
              >
                Skip ({skipsLeft})
              </button>
            </div>
          </div>
        </>
      ) : (
        <p className="text-gray-400 text-sm">
          You’ve compared every pair for now. New matchups appear as contributions come in.
        </p>
      )}
    </div>
  )
}
