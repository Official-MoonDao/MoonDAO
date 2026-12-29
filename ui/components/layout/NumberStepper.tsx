import { useState } from 'react'
import styles from './NumberStepper.module.css'

type NumberStepperProps = {
  number: number
  setNumber: (value: number) => void
  step?: number
  max?: number
  min?: number
  /** What the number is, for screen readers. */
  label: string
  suffix?: string
}

/** A number to type, or to change with the buttons beside it. */
export default function NumberStepper({
  number,
  setNumber,
  step = 1,
  max = Infinity,
  min = -Infinity,
  label,
  suffix = '%',
}: NumberStepperProps) {
  // What is being typed, which can be empty for a moment. Null when nothing is.
  const [typed, setTyped] = useState<string | null>(null)

  const move = (by: number) => {
    const next = Math.min(max, Math.max(min, number + by))
    setNumber(next)
    // Safari leaves the field focused when a button is pressed.
    setTyped((now) => (now === null ? null : String(next)))
  }

  const change = (value: string) => {
    if (value === '') return setTyped('')
    const next = Number(value)
    if (Number.isNaN(next)) return
    // Written back as a number, so "020" reads "20".
    setTyped(String(next))
    setNumber(next)
  }

  return (
    <div className={styles.stepper} role="group" aria-label={label}>
      <button
        type="button"
        className={styles.step}
        onClick={() => move(-step)}
        disabled={number <= min}
        aria-label="Less"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
          <path d="M4 12h16" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      </button>
      <span className={styles.field}>
        <input
          type="number"
          inputMode="decimal"
          aria-label={label}
          value={typed ?? String(number)}
          onChange={(event) => change(event.target.value)}
          onFocus={() => setTyped(number === 0 ? '' : String(number))}
          onBlur={() => setTyped(null)}
          // Scrolling the page over a focused number field would change it.
          onWheel={(event) => event.currentTarget.blur()}
        />
        <span aria-hidden>{suffix}</span>
      </span>
      <button
        type="button"
        className={styles.step}
        onClick={() => move(step)}
        disabled={number >= max}
        aria-label="More"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
          <path
            d="M12 4v16M4 12h16"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </svg>
      </button>
    </div>
  )
}
