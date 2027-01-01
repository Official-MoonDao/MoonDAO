import type { CSSProperties, Dispatch, SetStateAction } from 'react'
import styles from './Steps.module.css'

type StepsProps = {
  id?: string
  steps: string[]
  currStep: number
  className?: string
  /** The furthest step that can be opened by pressing it. */
  lastStep: number
  setStep: Dispatch<SetStateAction<number>>
  /** Runs down the side of the form on a wide screen. */
  side?: boolean
}

export function Steps({
  id,
  steps,
  currStep,
  setStep,
  lastStep,
  className = '',
  side = false,
}: StepsProps) {
  return (
    <ol
      id={id}
      className={`${styles.steps} ${side ? styles.side : ''} ${className}`}
      style={{ '--n': steps.length } as CSSProperties}
    >
      {steps.map((step, i) => (
        <li key={step}>
          <button
            type="button"
            onClick={() => setStep(i)}
            disabled={i > lastStep}
            aria-current={i === currStep ? 'step' : undefined}
            data-done={i < currStep}
            className={styles.step}
          >
            {step}
          </button>
        </li>
      ))}
    </ol>
  )
}
