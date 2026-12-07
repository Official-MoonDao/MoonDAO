import { useEffect, useState } from 'react'
import {
  CONVICTION_POINTS,
  FULL_TENURE_DAYS,
  OPERATIONS_POINTS,
  PREDICTIONS_POINTS,
  SCORE_MAX,
  formatScore,
} from '@/lib/my-moonbase/score'
import { baseSharePath } from '@/lib/my-moonbase/share'
import type { BaseScoreStatus, BoardStanding, ScoreReply } from '@/lib/my-moonbase/useBaseScore'

type BoardName = 'week' | 'all'

type BoardRow = { id: string; name: string; score: number; percent: number; races: number }

type Board = { enabled: boolean; endsAt: number; top: BoardRow[]; total: number }

function Part({
  label,
  points,
  max,
  note,
}: {
  label: string
  points: number
  max: number
  note: string
}) {
  return (
    <li>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium text-white">{label}</span>
        <span className="text-[11px] tabular-nums text-white/60">
          {points} <span className="text-white/35">/ {max}</span>
        </span>
      </div>
      <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-cyan-300"
          style={{ width: `${Math.min(100, (points / max) * 100)}%` }}
        />
      </div>
      <p className="mt-1 text-[11px] leading-snug text-white/45">{note}</p>
    </li>
  )
}

function standing(place: BoardStanding, listed: boolean): string {
  // Not on the board, so one more than it holds.
  const of = listed ? place.total : place.total + 1
  return `#${place.rank} of ${Math.max(of, place.rank)}`
}

function daysLeft(endsAt: number): string {
  const days = Math.ceil((endsAt - Date.now()) / (24 * 60 * 60 * 1000))
  return days <= 1 ? 'Ends today' : `Ends in ${days} days`
}

/**
 * The Base Score, what it is made of, and the leaderboard. The score is the
 * server's, worked out from the saved base, so it follows a save by a moment.
 */
export default function ScorePanel({
  status,
  data,
  error,
  onRetry,
  onSignIn,
  onSetListed,
  onVisit,
}: {
  status: BaseScoreStatus
  data: ScoreReply | null
  error: string
  onRetry: () => void
  onSignIn: () => void
  onSetListed: (listed: boolean) => Promise<void>
  onVisit?: (board: BoardName) => void
}) {
  const [boardName, setBoardName] = useState<BoardName>('week')
  const [board, setBoard] = useState<Board | null>(null)
  const [changing, setChanging] = useState(false)

  // Read again when this base's own score or listing changes, so its row is current.
  const ownScore = data?.score.total
  const listed = data?.listed
  useEffect(() => {
    let cancelled = false
    fetch(`/api/moonbase/leaderboard?board=${boardName}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!cancelled && body && Array.isArray(body.top)) setBoard(body as Board)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [boardName, ownScore, listed])

  const toggleListed = async () => {
    if (!data || changing) return
    setChanging(true)
    await onSetListed(!data.listed)
    setChanging(false)
  }

  return (
    <div className="pointer-events-auto flex min-h-0 flex-col rounded-2xl border border-white/10 bg-black/50 backdrop-blur-md">
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wide text-white/40">
            Base Score
          </p>
          {data ? (
            <p className="text-3xl font-bold leading-none text-white">
              {formatScore(data.score.total)}
              <span className="ml-1 text-sm font-medium text-white/35">
                / {formatScore(SCORE_MAX)}
              </span>
            </p>
          ) : (
            <p className="text-3xl font-bold leading-none text-white/30">—</p>
          )}
        </div>

        {status === 'unsaved' && (
          <div>
            <p className="text-[11px] leading-relaxed text-white/60">
              A base is scored once it is saved to an account. Predict a race or sign in, and your
              score appears here.
            </p>
            <button
              type="button"
              onClick={onSignIn}
              className="mt-2 w-full rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 px-3 py-2 text-xs font-semibold text-white transition hover:from-blue-500 hover:to-purple-500"
            >
              Sign in
            </button>
          </div>
        )}
        {status === 'loading' && <p className="text-[11px] text-white/55">Scoring your base…</p>}
        {status === 'unavailable' && (
          <p className="text-[11px] text-white/55">Scores are not available on this server.</p>
        )}
        {error && (
          <p className="text-[11px] text-amber-200/90">
            {error}{' '}
            <button type="button" onClick={onRetry} className="font-semibold underline">
              Try again
            </button>
          </p>
        )}

        {data && (
          <>
            <ul className="space-y-2.5">
              <Part
                label="Operations"
                points={data.score.operations}
                max={OPERATIONS_POINTS}
                note={`Your base is ${data.percent}% operational.`}
              />
              <Part
                label="Predictions"
                points={data.score.predictions}
                max={PREDICTIONS_POINTS}
                note={`${data.races} of ${data.totalRaces} races predicted.`}
              />
              <Part
                label="Conviction"
                points={data.score.conviction}
                max={CONVICTION_POINTS}
                note={`A pick grows to its full worth over ${FULL_TENURE_DAYS} days, and changing it starts again. A pick few others share is worth more.`}
              />
            </ul>
            <p className="text-[11px] text-white/35">Updates a moment after your base saves.</p>

            <div className="rounded-lg border border-white/10 bg-black/30 p-2.5">
              <p className="text-xs font-medium text-white">
                {data.listed ? 'This week: ' : 'This week you would be '}
                <span className="tabular-nums text-cyan-300">
                  {standing(data.rank.week, data.listed)}
                </span>
              </p>
              <p className="mt-1 text-[11px] leading-snug text-white/50">
                {data.listed
                  ? 'Your base is on the leaderboard. Its name and score are public, with a link to look around it.'
                  : 'Join to put your base on the leaderboard. Its name and score become public, with a link to look around it.'}
              </p>
              <button
                type="button"
                onClick={() => void toggleListed()}
                disabled={changing}
                className={`mt-2 w-full rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                  data.listed
                    ? 'border border-white/15 text-white/70 hover:border-white/30 hover:text-white'
                    : 'bg-cyan-300 text-black hover:bg-cyan-200'
                }`}
              >
                {data.listed ? 'Leave the leaderboard' : 'Join the leaderboard'}
              </button>
            </div>
          </>
        )}

        {board?.enabled !== false && (
          <section>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[10px] font-semibold uppercase tracking-wide text-white/40">
                Leaderboard
              </h3>
              <div className="flex gap-1">
                {(['week', 'all'] as const).map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setBoardName(name)}
                    aria-pressed={boardName === name}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                      boardName === name
                        ? 'bg-white/15 text-white'
                        : 'text-white/50 hover:text-white'
                    }`}
                  >
                    {name === 'week' ? 'This week' : 'All bases'}
                  </button>
                ))}
              </div>
            </div>
            {boardName === 'week' && board && (
              <p className="mt-1 text-[11px] text-white/35">
                Best score this week. {daysLeft(board.endsAt)}.
              </p>
            )}
            {board && board.top.length === 0 && (
              <p className="mt-2 text-[11px] text-white/55">
                Nobody is on this board yet. Join and yours is first.
              </p>
            )}
            <ol className="mt-1.5 space-y-0.5">
              {board?.top.map((row, index) => {
                const own = row.id === data?.id
                return (
                  <li key={row.id}>
                    <a
                      href={baseSharePath(row.id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => onVisit?.(boardName)}
                      className={`flex items-center gap-2 rounded-lg px-2 py-1.5 transition hover:bg-white/10 ${
                        own ? 'bg-cyan-300/10' : ''
                      }`}
                    >
                      <span className="w-5 shrink-0 text-right text-[11px] tabular-nums text-white/40">
                        {index + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium text-white">
                          {row.name}
                          {own && <span className="ml-1 text-cyan-300">(you)</span>}
                        </span>
                        <span className="block text-[10px] text-white/40">
                          {row.percent}% operational · {row.races}{' '}
                          {row.races === 1 ? 'race' : 'races'}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs font-semibold tabular-nums text-white">
                        {formatScore(row.score)}
                      </span>
                    </a>
                  </li>
                )
              })}
            </ol>
          </section>
        )}
      </div>
    </div>
  )
}
