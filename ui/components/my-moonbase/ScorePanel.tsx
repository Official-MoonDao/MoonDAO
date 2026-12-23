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
import { MAX_NAME_LENGTH } from '@/lib/my-moonbase/grid'
import { leaderboardName } from '@/lib/my-moonbase/share'
import {
  WEEKLY_BOARD_SHOWN,
  placeLabel,
  rankHeadline,
  rivalLine,
} from '@/lib/my-moonbase/standing'
import type { BaseScoreStatus, ScoreReply } from '@/lib/my-moonbase/useBaseScore'
import { HUD_LINK, HUD_PANEL, HUD_PRIMARY, HUD_QUIET, HUD_SECONDARY } from '@/components/lunar-atlas/hud'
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
        <span className="text-sm font-medium text-white">{label}</span>
        <span className="text-[13px] tabular-nums text-white/60">
          {points} of {max}
        </span>
      </div>
      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-white"
          style={{ width: `${Math.min(100, (points / max) * 100)}%` }}
        />
      </div>
      <p className="mt-1 text-[13px] leading-snug text-white/45">{note}</p>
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
  baseName,
  suggestedName = '',
  onNameAndList,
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
  /** The base's name as its builder typed it. */
  baseName: string
  /** A name to offer a base that has none: the builder's citizen name, if they have one. */
  suggestedName?: string
  /** Names the base, saves it, and puts it on the leaderboard under that name. */
  onNameAndList: (name: string) => Promise<void>
  onVisit?: (board: BoardName) => void
  /** With `onToggle`, the panel is a card of its own that folds down to its header. */
  collapsed?: boolean
  onToggle?: () => void
}) {
  const [changing, setChanging] = useState(false)

  // A base still called what every base starts as cannot be told from the next
  // one on the board, so it is asked for a name of its own first.
  const unnamed = leaderboardName(baseName) === null
  const [typedName, setTypedName] = useState<string | null>(null)
  const nameValue = typedName ?? suggestedName
  const nameToUse = leaderboardName(nameValue)

  const toggleListed = async () => {
    if (!data || changing) return
    if (unnamed && !nameToUse) return
    setChanging(true)
    if (unnamed && nameToUse) await onNameAndList(nameToUse)
    else await onSetListed(!data.listed)
    setChanging(false)
  }

  return (
    <div className={`${HUD_PANEL} flex min-h-0 overflow-hidden flex-col`}>
      {onToggle && (
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!collapsed}
          className="flex w-full shrink-0 items-center justify-between gap-2 rounded-xl px-5 py-4 text-left focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
        >
          <span className="min-w-0">
            <span className="block text-sm font-medium text-white/60">
              Base Score
            </span>
            <span className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-semibold leading-none tabular-nums text-white">
                {data ? formatScore(data.score.total) : '—'}
              </span>
              {data && (
                <span className="truncate text-[13px] text-white/60">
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
        className={`min-h-0 flex-1 space-y-5 overflow-y-auto px-5 ${
          onToggle ? 'pb-5 pt-1' : 'py-4'
        }`}
      >
        {!onToggle && (
        <div>
          <p className="mb-1 text-sm font-medium text-white/60">
            Base Score
          </p>
          {data ? (
            <p className="text-3xl font-semibold leading-none tabular-nums text-white">
              {formatScore(data.score.total)}
              <span className="ml-1 text-sm font-medium text-white/45">
                of {formatScore(SCORE_MAX)}
              </span>
            </p>
          ) : (
            <p className="text-3xl font-semibold leading-none tabular-nums text-white/30">—</p>
          )}
        </div>
        )}

        {status === 'unsaved' && (
          <div>
            <p className="text-[13px] leading-relaxed text-white/60">
              A base is scored once it is saved to an account. Predict a race or sign in, and your
              score appears here.
            </p>
            <button
              type="button"
              onClick={onSignIn}
              className={`${HUD_PRIMARY} mt-3 h-9 w-full px-3 text-sm`}
            >
              Sign in
            </button>
          </div>
        )}
        {status === 'loading' && <p className="text-[13px] text-white/55">Scoring your base…</p>}
        {status === 'unavailable' && (
          <p className="text-[13px] text-white/55">Scores are not available on this server.</p>
        )}
        {error && (
          <p className="text-[13px] text-amber-200">
            {error}{' '}
            <button type="button" onClick={onRetry} className="font-semibold underline">
              Try again
            </button>
          </p>
        )}

        {data && (
          <>
            <ul className="space-y-4">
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
            <p className="text-[13px] text-white/45">Updates a moment after your base saves.</p>

            <div className="rounded-lg bg-white/[0.05] p-4">
              <p className="text-sm font-medium text-white">
                <span>{rankHeadline(data.rank.all, data.listed)}</span>
                {WEEKLY_BOARD_SHOWN && (
                  <span className="text-white/50">
                    {', '}
                    this week{' '}
                    {placeLabel(data.rank.week, data.listed)}
                  </span>
                )}
              </p>
              {rivalLine(data.rank.all, data.score.total) && (
                <p className="mt-0.5 text-[13px] text-white/60">
                  {rivalLine(data.rank.all, data.score.total)}.
                </p>
              )}
              <p className="mt-1 text-[13px] leading-snug text-white/50">
                {unnamed
                  ? data.listed
                    ? 'Your base is on the leaderboard without a name of its own. Give it one so people can tell it from the rest.'
                    : 'Name your base to put it on the leaderboard. Its name and score become public, with a link to look around it.'
                  : data.listed
                  ? 'Your base is on the leaderboard. Its name and score are public, with a link to look around it.'
                  : 'Join to put your base on the leaderboard. Its name and score become public, with a link to look around it.'}
              </p>
              {unnamed && (
                <form
                  className="mt-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void toggleListed()
                  }}
                >
                  <input
                    value={nameValue}
                    onChange={(e) => setTypedName(e.target.value)}
                    maxLength={MAX_NAME_LENGTH}
                    placeholder="Name your base"
                    aria-label="Name your base for the leaderboard"
                    spellCheck={false}
                    autoComplete="off"
                    className="w-full rounded-lg bg-white/[0.08] px-3 py-2 text-sm text-white outline-none transition-colors placeholder:text-white/40 focus:bg-white/[0.12] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
                  />
                  {nameValue.trim().length >= 2 && !nameToUse && (
                    <p className="mt-1 text-[13px] text-amber-200">
                      Please choose a different name.
                    </p>
                  )}
                </form>
              )}
              <button
                type="button"
                onClick={() => void toggleListed()}
                disabled={changing || (unnamed && !nameToUse)}
                className={`${
                  data.listed && !unnamed ? HUD_SECONDARY : HUD_PRIMARY
                } mt-3 h-9 w-full px-3 text-sm`}
              >
                {unnamed
                  ? data.listed
                    ? 'Save name'
                    : 'Join the leaderboard'
                  : data.listed
                  ? 'Leave the leaderboard'
                  : 'Join the leaderboard'}
              </button>
              {unnamed && data.listed && (
                <button
                  type="button"
                  onClick={() => {
                    if (changing) return
                    setChanging(true)
                    void onSetListed(false).then(() => setChanging(false))
                  }}
                  disabled={changing}
                  className={`${HUD_QUIET} mt-1.5 h-9 w-full px-3 text-[13px]`}
                >
                  Leave the leaderboard
                </button>
              )}
            </div>
          </>
        )}

        <ScoreBoard
          ownId={data?.id}
          refreshKey={`${data?.score.total}:${data?.listed}:${data?.name}`}
          onVisit={onVisit}
        />
        <a
          href="/moonbase/leaderboard"
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-block text-sm text-white/70 ${HUD_LINK}`}
        >
          Open the full leaderboard
        </a>
      </div>
      )}
    </div>
  )
}
