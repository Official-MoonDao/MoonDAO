import styles from './Directory.module.css'

type Option<T extends string> = { value: T; label: string; count?: number }

type SegmentedProps<T extends string> = {
  label: string
  options: Option<T>[]
  /** null when nothing is chosen yet. */
  value: T | null
  onChange: (value: T) => void
  className?: string
}

/** Equal-width switch. The lit key slides to the chosen option. */
export default function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  className = '',
}: SegmentedProps<T>) {
  const index = options.findIndex((option) => option.value === value)

  return (
    <div
      role="group"
      aria-label={label}
      className={`${styles.segmented} ${className}`}
      style={{ ['--n' as string]: options.length, ['--i' as string]: Math.max(0, index) }}
    >
      {index >= 0 && <span className={styles.lit} aria-hidden />}
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={styles.segment}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
          {option.count ? <span className={styles.count}>{option.count}</span> : null}
        </button>
      ))}
    </div>
  )
}
