import { useEffect, useState } from 'react'
import { formatScore } from '@/lib/my-moonbase/score'
import { baseSharePath } from '@/lib/my-moonbase/share'
import { WEEKLY_BOARD_SHOWN } from '@/lib/my-moonbase/standing'
import home from '@/components/home/citizen/CitizenHome.module.css'
import { HUD_NOTE, HUD_ROW } from '@/components/lunar-atlas/hud'
import styles from './Leaderboard.module.css'

export type BoardName = 'week' | 'all'

type BoardRow = { id: string; name: string; score: number; percent: number; races: number }

type Board = { enabled: boolean; endsAt: number; top: BoardRow[]; total: number }

const BOARDS: { name: BoardName; label: string }[] = [
  { name: 'week', label: 'This week' },
  { name: 'all', label: 'All bases' },
]

function daysLeft(endsAt: number): string {
  const days = Math.ceil((endsAt - Date.now()) / (24 * 60 * 60 * 1000))
  return days <= 1 ? 'Ends today' : `Ends in ${days} days`
}

const about = (row: BoardRow) =>
  `${row.percent}% running, ${row.races} ${row.races === 1 ? 'race' : 'races'} predicted`

type ScoreBoardProps = {
  /** This visitor's own base, to mark its row. */
  ownId?: string
  /** Read again when this changes, as when the visitor's own score does. */
  refreshKey?: string | number
  /** `compact` sits in a panel over the scene, `page` on a page of its own. */
  size?: 'compact' | 'page'
  onVisit?: (board: BoardName) => void
  onLoad?: (board: BoardName, total: number) => void
}

/**
 * The My Moonbase leaderboard: this week's best scores or every listed base,
 * each row a link to look around that base.
 */
export default function ScoreBoard({
  ownId,
  refreshKey,
  size = 'compact',
  onVisit,
  onLoad,
}: ScoreBoardProps) {
  const [boardName, setBoardName] = useState<BoardName>(WEEKLY_BOARD_SHOWN ? 'week' : 'all')
  const [board, setBoard] = useState<Board | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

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
  }, [boardName, refreshKey, attempt])

  const page = size === 'page'

  // Scores are not set up on this server. A panel can go without; a page has to say so.
  if (board?.enabled === false) {
    return page ? <p>The leaderboard isn’t available right now.</p> : null
  }

  const retry = () => {
    setFailed(false)
    setAttempt((n) => n + 1)
  }
  const status = board ? null : failed ? (
    <p role="alert" className={page ? undefined : `mt-2 ${HUD_NOTE}`}>
      The leaderboard didn’t load.{' '}
      <button type="button" onClick={retry} className={styles.retry}>
        Try again
      </button>
    </p>
  ) : (
    <p role="status" className={page ? undefined : `mt-2 ${HUD_NOTE}`}>
      Loading the leaderboard…
    </p>
  )

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        {page ? (
          <h2 className={home.title}>Top bases</h2>
        ) : (
          <h3 className="text-sm font-semibold text-white">Leaderboard</h3>
        )}
        {WEEKLY_BOARD_SHOWN && (
          <div className="flex gap-1">
            {BOARDS.map(({ name, label }) => (
              <button
                key={name}
                type="button"
                onClick={() => setBoardName(name)}
                aria-pressed={boardName === name}
                className={page ? styles.tab : styles.smallTab}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
      {board && board.top.length > 0 && WEEKLY_BOARD_SHOWN && (
        <p className={page ? styles.about : `mt-1 ${HUD_NOTE}`}>
          {boardName === 'week'
            ? `Best score this week. ${daysLeft(board.endsAt)}.`
            : 'Every listed base, as it stands now.'}
        </p>
      )}
      {status}
      {board && board.top.length === 0 && (
        <p className={page ? undefined : `mt-2 ${HUD_NOTE}`}>
          No base is on the leaderboard yet. Yours could be first.
        </p>
      )}
      {board && board.top.length > 0 && (
        <ol className={page ? styles.list : '-mx-2 mt-1.5'}>
          {board.top.map((row, index) => {
            const own = row.id === ownId
            return (
              <li key={row.id}>
                <a
                  href={baseSharePath(row.id)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onVisit?.(boardName)}
                  data-own={own || undefined}
                  className={
                    page
                      ? styles.row
                      : `${HUD_ROW} flex items-baseline gap-2 px-2 py-2 text-sm ${
                          own ? 'bg-white/[0.08]' : ''
                        }`
                  }
                >
                  <span className={page ? styles.rank : 'w-5 shrink-0 tabular-nums text-white/65'}>
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={page ? styles.name : 'block truncate font-medium text-white'}>
                      {row.name}
                      {own && ' (you)'}
                    </span>
                    <span className={page ? styles.about : 'block text-[13px] text-white/65'}>
                      {about(row)}
                    </span>
                  </span>
                  <span
                    className={
                      page ? styles.score : 'shrink-0 font-semibold tabular-nums text-white'
                    }
                  >
                    {formatScore(row.score)}
                  </span>
                </a>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
