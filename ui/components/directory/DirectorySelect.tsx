import styles from './Directory.module.css'

type DirectorySelectProps = {
  label: string
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
}

export default function DirectorySelect({ label, value, onChange, options }: DirectorySelectProps) {
  return (
    <div className={styles.select}>
      <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path d="m5 9 7 7 7-7" stroke="currentColor" strokeWidth="2.4" />
      </svg>
    </div>
  )
}
