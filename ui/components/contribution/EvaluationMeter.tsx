import styles from './Contributions.module.css'

export default function EvaluationMeter({ done, total }: { done: number; total: number }) {
  const shown = Math.min(done, total)
  return (
    <div
      className={styles.progress}
      role="progressbar"
      aria-label="Pairs compared"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={shown}
    >
      <div style={{ width: `${(shown / total) * 100}%` }} />
    </div>
  )
}
