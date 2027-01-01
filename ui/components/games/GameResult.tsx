/**
 * The result of a run. On a wide screen: the score on the left, sharing and
 * what is next on the right, the scene in the middle. On a phone: one sheet
 * under the scene. Playing again always stays in view.
 */
import { type ReactNode, type RefObject } from 'react'
import home from '@/components/home/citizen/CitizenHome.module.css'
import form from '@/components/layout/Form.module.css'
import { ModeSwitch } from './GameStart'
import styles from './Game.module.css'

type Tone = 'good' | 'warn' | 'bad'
type Mode = 'easy' | 'pro'

export type ScoreRow = {
  label: ReactNode
  value: string
  of?: number
  tone?: Tone
  /** Part of the line above it. */
  sub?: boolean
}

/** Where the points came from, one line each. */
export function ScoreRows({ rows }: { rows: ScoreRow[] }) {
  return (
    <dl className={styles.rows}>
      {rows.map((r, i) => (
        <div key={i} data-tone={r.tone} data-sub={r.sub}>
          <dt>{r.label}</dt>
          <dd>
            {r.value}
            {!!r.of && <span> of {r.of.toLocaleString('en-US')}</span>}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export type NameSaveProps = {
  /** The score can go on today's board. */
  canSave: boolean
  /** Place on the board, once saved. */
  savedRank: number | null
  /** Place this score would take. */
  wouldRank: number | null
  saving: boolean
  note: string
  name: string
  inputRef: RefObject<HTMLInputElement>
  onSave: () => void
  onName: (name: string) => void
}

/** The player's name: on the board when the score can be saved, and on the share image. */
export function NameSave({
  canSave,
  savedRank,
  wouldRank,
  saving,
  note,
  name,
  inputRef,
  onSave,
  onName,
}: NameSaveProps) {
  const open = canSave && savedRank === null
  const failed = !!note && savedRank === null
  return (
    <div className={styles.save}>
      <label htmlFor="game-name" className={styles.saveLabel} data-saved={savedRank !== null}>
        {!canSave
          ? 'Name on your share image (optional)'
          : savedRank !== null
          ? `Saved. You are #${savedRank} today.`
          : wouldRank
          ? `This score would be #${wouldRank} today`
          : 'Save your score to today’s board'}
      </label>
      <div className={styles.saveRow}>
        <input
          id="game-name"
          ref={inputRef}
          type="text"
          maxLength={16}
          defaultValue={name}
          onBlur={(e) => onName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            if (open) onSave()
            else (e.target as HTMLInputElement).blur()
          }}
          placeholder="Your name"
          autoComplete="off"
          aria-invalid={failed || undefined}
          aria-describedby={note ? 'game-name-note' : undefined}
          className={form.field}
        />
        {open && (
          <button type="button" className={form.small} onClick={onSave} disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        )}
      </div>
      <p
        id="game-name-note"
        className={failed ? form.error : form.hint}
        role="status"
        hidden={!note}
      >
        {note}
      </p>
    </div>
  )
}

export default function GameResult({
  wide,
  isTouch,
  headline,
  tone,
  score,
  newBest,
  verdict,
  detail,
  notes,
  breakdown,
  save,
  board,
  imageUrl,
  imageFailed,
  onImage,
  shareLabel,
  onShare,
  shareNote,
  extra,
  race,
  links,
  againLabel,
  onAgain,
  mode,
  onMode,
}: {
  /** Room for a panel either side of the scene. */
  wide: boolean
  isTouch: boolean
  headline: string
  tone: Tone
  score: string
  newBest: boolean
  verdict: string
  /** The numbers people quote. */
  detail: string
  /** Lines about this score, such as a friend's score beaten. */
  notes?: ReactNode
  breakdown?: ReactNode
  save: ReactNode
  board?: ReactNode
  imageUrl: string | null
  /** The picture could not be made: don't hold a place for it. */
  imageFailed: boolean
  onImage: () => void
  shareLabel: string
  onShare: () => void
  shareNote: string
  extra?: ReactNode
  race: ReactNode
  links: ReactNode
  againLabel: string
  onAgain: () => void
  mode: Mode
  onMode: (m: Mode) => void
}) {
  const summary = (
    <div className={styles.summary}>
      <h2 className={styles.headline} data-tone={tone}>
        {headline}
      </h2>
      <p className={styles.score}>
        <strong>{score}</strong> points
        {newBest && <span className={styles.newBest}>New best</span>}
      </p>
      <p className={styles.verdict}>{verdict}</p>
      <p className={styles.quiet}>{detail}</p>
      {notes}
    </div>
  )

  const image = !imageFailed && (
    <button
      type="button"
      className={styles.preview}
      onClick={onImage}
      disabled={!imageUrl}
      aria-label="Open your share image"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {imageUrl && <img src={imageUrl} alt="" />}
    </button>
  )

  const share = (
    <>
      <div className={styles.share}>
        {image}
        <button type="button" className={home.button} onClick={onShare}>
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d="M12 15V3m0 0L7.5 7.5M12 3l4.5 4.5M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6" />
          </svg>
          {shareLabel}
        </button>
      </div>
      <p className={styles.shareNote} role="status" data-done={!!shareNote}>
        {shareNote ||
          (wide && !isTouch && imageUrl
            ? 'Copies the image and opens X. Paste it with Ctrl+V (⌘V on a Mac).'
            : '')}
      </p>
    </>
  )

  const footer = (
    <div className={styles.again}>
      <button type="button" className={home.ghost} onClick={onAgain}>
        {againLabel}
      </button>
      <ModeSwitch mode={mode} onChange={onMode} />
    </div>
  )

  if (wide) {
    return (
      <>
        <div className={`${styles.glass} ${styles.panel}`} data-side="left">
          <div className={styles.scroll}>
            {summary}
            {breakdown}
            {save}
            {board}
          </div>
        </div>
        <div className={`${styles.glass} ${styles.panel}`} data-side="right">
          <div className={styles.scroll}>
            {share}
            {extra}
            {race}
            <div className={styles.links}>{links}</div>
          </div>
          {footer}
        </div>
      </>
    )
  }

  return (
    <div className={`${styles.glass} ${styles.sheet}`}>
      <div className={styles.scroll}>
        {summary}
        {share}
        {save}
        {breakdown}
        {extra}
        {board}
        {race}
        <div className={styles.links}>{links}</div>
      </div>
      {footer}
    </div>
  )
}
