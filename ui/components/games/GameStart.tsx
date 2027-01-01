/** The start card of each game, and the same card while the game's code is on its way. */
import Link from 'next/link'
import type { ReactNode } from 'react'
import Segmented from '@/components/directory/Segmented'
import home from '@/components/home/citizen/CitizenHome.module.css'
import type { GameIntro } from './intros'
import styles from './Game.module.css'

type Mode = 'easy' | 'pro'

export function ModeSwitch({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) {
  return (
    <Segmented
      label="Difficulty"
      className={styles.modes}
      options={[
        { value: 'easy', label: 'Easy' },
        { value: 'pro', label: 'Pro' },
      ]}
      value={mode}
      onChange={onChange}
    />
  )
}

export default function GameStart({
  game,
  state,
  day,
  notes,
  mode,
  onMode,
  modeNote,
  startLabel,
  onStart,
  after,
}: {
  game: GameIntro
  state: 'loading' | 'ready' | 'error'
  /** Which day's site or weather this is. */
  day?: ReactNode
  /** Lines above the button, such as a score to beat. */
  notes?: ReactNode
  mode: Mode
  onMode?: (m: Mode) => void
  /** What the chosen difficulty changes. */
  modeNote?: ReactNode
  startLabel: string
  onStart?: () => void
  after?: ReactNode
}) {
  return (
    <div className={styles.start}>
      <Link href="/" className={styles.homeLink}>
        MoonDAO
      </Link>
      <div className={`${styles.glass} ${styles.card}`}>
        <h1 className={styles.title}>{game.title}</h1>
        <p className={styles.intro}>{game.intro}</p>
        {day && <p className={styles.quiet}>{day}</p>}
        {notes}
        {state === 'error' ? (
          <div className={styles.failed} role="alert">
            <p>
              The game could not start. Reload the page, or try another browser or device. It needs
              3D graphics (WebGL).
            </p>
            <button type="button" className={home.button} onClick={() => window.location.reload()}>
              Reload the page
            </button>
          </div>
        ) : (
          <>
            <div className={styles.controls}>
              <ModeSwitch mode={mode} onChange={(m) => onMode?.(m)} />
              <button
                type="button"
                className={`${home.button} ${styles.go}`}
                disabled={state !== 'ready'}
                onClick={onStart}
              >
                {state === 'loading' ? game.loading : startLabel}
              </button>
            </div>
            {modeNote && <p className={styles.modeNote}>{modeNote}</p>}
          </>
        )}
        {after}
      </div>
    </div>
  )
}

/** Sent by the server, so the page says what it is before any script has run. */
export function GameLoading({ game }: { game: GameIntro }) {
  return (
    <div className={`${home.root} ${styles.page}`}>
      <div className={styles.start}>
        <Link href="/" className={styles.homeLink}>
          MoonDAO
        </Link>
        <div className={`${styles.glass} ${styles.card}`}>
          <h1 className={styles.title}>{game.title}</h1>
          <p className={styles.intro}>{game.intro}</p>
          <p className={styles.waiting} role="status">
            {game.loading}
          </p>
        </div>
      </div>
    </div>
  )
}
