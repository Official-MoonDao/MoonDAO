/**
 * Today's best scores. The game fetches the board and passes it in. Renders
 * nothing when there is no board to show.
 */
import { nameKey } from '@/lib/touchdown/leaderboard'
import { formatScore } from '@/lib/touchdown/verdicts'
import styles from './Game.module.css'

type Best = { name: string; score: number }

export type Board = {
  enabled: boolean
  mode: 'easy' | 'pro'
  top: (Best & { attempts: number })[]
  total: number
  yesterday?: Best
  allTime?: Best
}

export default function GameBoard({
  board,
  player,
  empty,
  highlight,
  rows,
  note,
}: {
  board: Board | null
  /** What a player is called: "pilot" or "driver". */
  player: string
  /** Shown while nobody has a score today. */
  empty: string
  /** The player's own name, to pick out their row. */
  highlight?: string
  rows: number
  note?: string
}) {
  if (!board?.enabled) return null
  const mine = highlight ? nameKey(highlight) : ''
  const top = board.top.slice(0, rows)
  const marks = [
    { label: "Yesterday's best", entry: board.yesterday },
    { label: 'Best ever', entry: board.allTime },
  ].filter((m): m is { label: string; entry: Best } => !!m.entry)

  return (
    <section className={styles.board}>
      <div className={styles.sectionHead}>
        <h2 className={styles.section}>
          Today&apos;s top {player}s{board.mode === 'pro' ? ', Pro' : ''}
        </h2>
        {board.total > 0 && (
          <span>
            {board.total} {board.total === 1 ? player : `${player}s`}
          </span>
        )}
      </div>
      {top.length === 0 ? (
        <p className={styles.quiet}>{empty}</p>
      ) : (
        <ol>
          {top.map((e, i) => (
            <li key={`${e.name}-${i}`} data-me={!!mine && nameKey(e.name) === mine}>
              <span className={styles.place}>{i + 1}</span>
              <span className={styles.name}>{e.name}</span>
              {e.attempts > 1 && <span className={styles.tries}>{e.attempts} tries</span>}
              <span className={styles.points}>{formatScore(e.score)}</span>
            </li>
          ))}
        </ol>
      )}
      {marks.length > 0 && (
        <dl className={styles.marks}>
          {marks.map(({ label, entry }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <span className={styles.name}>{entry.name}</span>
                <span className={styles.points}>{formatScore(entry.score)}</span>
              </dd>
            </div>
          ))}
        </dl>
      )}
      {note && <p className={styles.quiet}>{note}</p>}
    </section>
  )
}
