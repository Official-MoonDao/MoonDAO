import { ChevronDownIcon, ChevronUpIcon } from '@heroicons/react/24/outline'
import { useState } from 'react'
import {
  CONVICTION_POINTS,
  FULL_TENURE_DAYS,
  OPERATIONS_POINTS,
  PREDICTIONS_POINTS,
  SCORE_MAX,
  formatScore,
} from '@/lib/my-moonbase/score'
import { placeLabel, rankHeadline, rivalLine } from '@/lib/my-moonbase/standing'
import type { BaseScoreStatus, ScoreReply } from '@/lib/my-moonbase/useBaseScore'
import ScoreBoard, { type BoardName } from './ScoreBoard'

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
  collapsed = false,
  onToggle,
}: {
  status: BaseScoreStatus
  data: ScoreReply | null
  error: string
  onRetry: () => void
  onSignIn: () => void
  onSetListed: (listed: boolean) => Promise<void>
  onVisit?: (board: BoardName) => void
  /** With `onToggle`, the panel is a card of its own that folds down to its header. */
  collapsed?: boolean
  onToggle?: () => void
}) {
  const [changing, setChanging] = useState(false)

  const toggleListed = async () => {
    if (!data || changing) return
    setChanging(true)
    await onSetListed(!data.listed)
    setChanging(false)
  }

  return (
    <div className="pointer-events-auto flex min-h-0 flex-col rounded-2xl border border-white/10 bg-black/50 backdrop-blur-md">
      {onToggle && (
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!collapsed}
          className="flex w-full shrink-0 items-center justify-between gap-2 px-4 py-2.5 text-left"
        >
          <span className="min-w-0">
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-white/40">
              Base Score
            </span>
            <span className="flex items-baseline gap-2">
              <span className="text-2xl font-bold leading-none text-white">
                {data ? formatScore(data.score.total) : '—'}
              </span>
              {data && (
                <span className="truncate text-xs font-semibold text-amber-300">
                  {rankHeadline(data.rank.all, data.listed)}
                </span>
              )}
            </span>
          </span>
          {collapsed ? (
            <ChevronDownIcon className="h-4 w-4 shrink-0 text-white/50" />
          ) : (
            <ChevronUpIcon className="h-4 w-4 shrink-0 text-white/50" />
          )}
        </button>
      )}
      {!(onToggle && collapsed) && (
      <div
        className={`min-h-0 flex-1 space-y-3 overflow-y-auto px-4 ${
          onToggle ? 'border-t border-white/10 py-3' : 'py-3'
        }`}
      >
        {!onToggle && (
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
        )}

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
                <span className="text-cyan-300">{rankHeadline(data.rank.all, data.listed)}</span>
                <span className="text-white/50">
                  {' · '}
                  this week{' '}
                  {placeLabel(data.rank.week, data.listed)}
                </span>
              </p>
              {rivalLine(data.rank.all, data.score.total) && (
                <p className="mt-0.5 text-[11px] text-white/60">
                  {rivalLine(data.rank.all, data.score.total)}.
                </p>
              )}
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

        <ScoreBoard
          ownId={data?.id}
          refreshKey={`${data?.score.total}:${data?.listed}`}
          onVisit={onVisit}
        />
        <a
          href="/moonbase/leaderboard"
          target="_blank"
          rel="noopener noreferrer"
          className="block text-center text-[11px] font-semibold text-cyan-300 hover:text-cyan-200"
        >
          Open the full leaderboard
        </a>
      </div>
      )}
    </div>
  )
}
