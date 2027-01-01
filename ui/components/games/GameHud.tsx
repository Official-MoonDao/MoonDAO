/**
 * What sits over the scene while a game runs, shared by all three. The games
 * write live values straight into the refs, so nothing here renders per frame.
 */
import type { CSSProperties, MutableRefObject, PointerEvent, ReactNode, RefObject } from 'react'
import styles from './Game.module.css'

/** One figure with its name. The game sets `data-tone` on the value: good, warn or bad. */
export function Readout({
  label,
  unit,
  valueRef,
  initial = '–',
  big = false,
}: {
  label: string
  unit?: string
  valueRef: RefObject<HTMLSpanElement>
  initial?: string
  big?: boolean
}) {
  return (
    <div className={styles.readout} data-big={big || undefined}>
      <dt>{label}</dt>
      <dd>
        <span ref={valueRef} className={styles.value}>
          {initial}
        </span>
        {unit && <span className={styles.unit}>{unit}</span>}
      </dd>
    </div>
  )
}

/** A figure with a bar under it. The game sets the bar's width or scale, and its tone. */
export function Meter({
  label,
  valueRef,
  barRef,
  initial,
  full = false,
}: {
  label: string
  valueRef: RefObject<HTMLSpanElement>
  barRef: RefObject<HTMLDivElement>
  initial: string
  /** Starts full, such as fuel. */
  full?: boolean
}) {
  return (
    <div className={styles.meter}>
      <div className={styles.meterHead}>
        <dt>{label}</dt>
        <dd ref={valueRef}>{initial}</dd>
      </div>
      <Bar barRef={barRef} full={full} />
    </div>
  )
}

export function Bar({
  barRef,
  full = false,
}: {
  barRef: RefObject<HTMLDivElement>
  full?: boolean
}) {
  return (
    <div className={styles.bar} aria-hidden>
      <div ref={barRef} style={{ transform: `scaleX(${full ? 1 : 0})` }} />
    </div>
  )
}

export function SoundButton({ muted, onToggle }: { muted: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className={styles.iconButton}
      onClick={onToggle}
      aria-label="Sound"
      aria-pressed={!muted}
      title={muted ? 'Turn sound on (M)' : 'Turn sound off (M)'}
    >
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" />
        {muted ? (
          <path d="m16 9.5 5 5m0-5-5 5" />
        ) : (
          <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.2 6.6a7.6 7.6 0 0 1 0 10.8" />
        )}
      </svg>
    </button>
  )
}

export function PhotoButton({ onPhoto }: { onPhoto: () => void }) {
  return (
    <button
      type="button"
      className={`${styles.iconButton} ${styles.photo}`}
      onClick={onPhoto}
      aria-label="Take a photo"
      title="Drag the scene to frame it first, then press P. The photo becomes your share image."
    >
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
        <circle cx="12" cy="13.5" r="3.6" />
      </svg>
      <span>Take a photo</span>
    </button>
  )
}

type KeyEls = MutableRefObject<Record<string, HTMLElement | null>>

const KEYS = {
  arrows: { up: '↑', left: '←', down: '↓', right: '→' },
  letters: { up: 'W', left: 'A', down: 'S', right: 'D' },
}

/** Which keys do what, bottom corner on a desktop. Each key lights while it is held. */
export function KeyGuide({
  keyEls,
  set = 'arrows',
  move,
  actions = [],
  note,
  faded,
  side = 'left',
}: {
  keyEls: KeyEls
  set?: keyof typeof KEYS
  /** What the four direction keys do. */
  move: string
  actions?: { name: string; keyLabel: string; does: string }[]
  note?: ReactNode
  faded: boolean
  side?: 'left' | 'right'
}) {
  const bind = (name: string) => (el: HTMLElement | null) => void (keyEls.current[name] = el)
  return (
    <div className={styles.keys} data-faded={faded} data-side={side} aria-hidden>
      <div>
        <div className={styles.keyCross}>
          {(['up', 'left', 'down', 'right'] as const).map((name) => (
            <span key={name} ref={bind(name)} className={styles.key} data-name={name}>
              {KEYS[set][name]}
            </span>
          ))}
        </div>
        <p>{move}</p>
      </div>
      {actions.map(({ name, keyLabel, does }) => (
        <div key={name}>
          <span ref={bind(name)} className={`${styles.key} ${styles.keyWide}`}>
            {keyLabel}
          </span>
          <p>{does}</p>
        </div>
      ))}
      {note && <p className={styles.keyNote}>{note}</p>}
    </div>
  )
}

/** Short lines from mission control, read out as they arrive. */
export function Ticker({
  from,
  text,
  tone,
  shown,
  isTouch,
  place = 'lower',
}: {
  from: string
  text?: string
  tone?: 'info' | 'warn' | 'good' | 'bad'
  shown: boolean
  isTouch: boolean
  /** Under the instruments, for a game whose lower edge is taken. */
  place?: 'upper' | 'lower'
}) {
  return (
    <div
      className={styles.ticker}
      data-on={shown}
      data-touch={isTouch}
      data-place={place}
      aria-live="polite"
    >
      {text && (
        <p className={styles.pill} data-tone={tone}>
          <span className={styles.speaker}>{from}</span> {text}
        </p>
      )}
    </div>
  )
}

type PointerHandlers = {
  onPointerDown: (e: PointerEvent<HTMLDivElement>) => void
  onPointerMove: (e: PointerEvent<HTMLDivElement>) => void
  onPointerUp: (e: PointerEvent<HTMLDivElement>) => void
}

/** The thumb stick. It jumps to wherever the thumb lands inside its area. */
export function TouchStick({
  label,
  stickRef,
  knobRef,
  wide = false,
  rest,
  onPointerDown,
  onPointerMove,
  onPointerUp,
}: PointerHandlers & {
  label: string
  stickRef: RefObject<HTMLDivElement>
  knobRef: RefObject<HTMLDivElement>
  /** The whole lower half of the screen, for a game with no other button. */
  wide?: boolean
  /** Where the stick waits before the first touch. */
  rest: Pick<CSSProperties, 'left' | 'top'>
}) {
  return (
    <div
      className={styles.stickArea}
      data-wide={wide}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div ref={stickRef} className={styles.stick} style={rest}>
        <div ref={knobRef} className={styles.knob} />
        <span>{label}</span>
      </div>
    </div>
  )
}

/** A round button held down with the right thumb. */
export function HoldButton({
  kind,
  children,
  onDown,
  onUp,
}: {
  kind: 'main' | 'second'
  children: ReactNode
  onDown: (e: PointerEvent<HTMLButtonElement>) => void
  onUp: (e: PointerEvent<HTMLButtonElement>) => void
}) {
  return (
    <button
      type="button"
      className={styles.hold}
      data-kind={kind}
      onPointerDown={onDown}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  )
}
