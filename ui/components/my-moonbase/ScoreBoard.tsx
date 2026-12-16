import { useEffect, useState } from 'react'
import { formatScore } from '@/lib/my-moonbase/score'
import { baseSharePath } from '@/lib/my-moonbase/share'
import { WEEKLY_BOARD_SHOWN } from '@/lib/my-moonbase/standing'

export type BoardName = 'week' | 'all'

type BoardRow = { id: string; name: string; score: number; percent: number; races: number }

type Board = { enabled: boolean; endsAt: number; top: BoardRow[]; total: number }

function daysLeft(endsAt: number): string {
  const days = Math.ceil((endsAt - Date.now()) / (24 * 60 * 60 * 1000))
  return days <= 1 ? 'Ends today' : `Ends in ${days} days`
}

const MEDAL = ['text-amber-300', 'text-slate-200', 'text-orange-300']

/**
 * The My Moonbase leaderboard: this week's best scores or every listed base,
 * each row a link to look around that base. Renders nothing where scores are
 * not set up.
 */
export default function ScoreBoard({
  ownId,
  refreshKey,
  limit,
  size = 'compact',
  initialBoard = WEEKLY_BOARD_SHOWN ? 'week' : 'all',
  onVisit,
  onLoad,
}: {
  /** This visitor's own base, to mark its row. */
  ownId?: string
  /** Read again when this changes, as when the visitor's own score does. */
  refreshKey?: string | number
  /** Show only the first rows. */
  limit?: number
  size?: 'compact' | 'page'
  initialBoard?: BoardName
  onVisit?: (board: BoardName) => void
  onLoad?: (board: BoardName, total: number) => void
}) {
  const [boardName, setBoardName] = useState<BoardName>(initialBoard)
  const [board, setBoard] = useState<Board | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetch(`/api/moonbase/leaderboard?board=${boardName}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (cancelled) return
        if (!body || !Array.isArray(body.top)) return setFailed(true)
        setFailed(false)
        setBoard(body as Board)
        onLoad?.(boardName, Number(body.total) || 0)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
    // `onLoad` is a report, not an input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardName, refreshKey])

  if (board?.enabled === false) return null

  const page = size === 'page'
  const rows = limit ? board?.top.slice(0, limit) : board?.top

  return (
    <section>
      <div className="flex items-center justify-between gap-2">
        <h3
          className={
            page
              ? 'text-sm font-semibold text-white'
              : 'text-[10px] font-semibold uppercase tracking-wide text-white/40'
          }
        >
          {page ? 'Top bases' : 'Leaderboard'}
        </h3>
        <div className="flex gap-1">
          {WEEKLY_BOARD_SHOWN && (['week', 'all'] as const).map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setBoardName(name)}
              aria-pressed={boardName === name}
              className={`rounded-md font-semibold transition ${
                page ? 'px-3 py-1 text-xs' : 'px-2 py-0.5 text-[11px]'
              } ${boardName === name ? 'bg-white/15 text-white' : 'text-white/50 hover:text-white'}`}
            >
              {name === 'week' ? 'This week' : 'All bases'}
            </button>
          ))}
        </div>
      </div>
      {board && (
        <p className={`mt-1 text-white/35 ${page ? 'text-xs' : 'text-[11px]'}`}>
          {boardName === 'week'
            ? `Best score this week. ${daysLeft(board.endsAt)}.`
            : WEEKLY_BOARD_SHOWN
            ? 'Every listed base, as it stands now.'
            : 'Every base on the board, ranked by its score now.'}
        </p>
      )}
      {!board && (
        <p className="mt-2 text-[11px] text-white/45">
          {failed ? 'The board could not be loaded. Reload to try again.' : 'Loading the board…'}
        </p>
      )}
      {board && board.top.length === 0 && (
        <p className={`mt-2 text-white/55 ${page ? 'text-sm' : 'text-[11px]'}`}>
          Nobody is on this board yet. Join and yours is first.
        </p>
      )}
      <ol className={page ? 'mt-3 space-y-1' : 'mt-1.5 space-y-0.5'}>
        {rows?.map((row, index) => {
          const own = row.id === ownId
          return (
            <li key={row.id}>
              <a
                href={baseSharePath(row.id)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => onVisit?.(boardName)}
                className={`flex items-center rounded-lg transition hover:bg-white/10 ${
                  page ? 'gap-3 px-3 py-2.5' : 'gap-2 px-2 py-1.5'
                } ${own ? 'bg-cyan-300/10' : ''}`}
              >
                <span
                  className={`shrink-0 text-right tabular-nums ${
                    page ? 'w-7 text-sm font-semibold' : 'w-5 text-[11px]'
                  } ${MEDAL[index] ?? 'text-white/40'}`}
                >
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={`block truncate font-medium text-white ${
                      page ? 'text-sm' : 'text-xs'
                    }`}
                  >
                    {row.name}
                    {own && <span className="ml-1 text-cyan-300">(you)</span>}
                  </span>
                  <span className={`block text-white/40 ${page ? 'text-xs' : 'text-[10px]'}`}>
                    {row.percent}% operational · {row.races} {row.races === 1 ? 'race' : 'races'}
                  </span>
                </span>
                <span
                  className={`shrink-0 font-semibold tabular-nums text-white ${
                    page ? 'text-base' : 'text-xs'
                  }`}
                >
                  {formatScore(row.score)}
                </span>
              </a>
            </li>
          )
        })}
      </ol>
      {board && limit && board.total > limit && (
        <p className="mt-1 px-2 text-[11px] text-white/40">
          and {board.total - limit} more
        </p>
      )}
    </section>
  )
}
