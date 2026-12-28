import { useRef } from 'react'
import styles from './Directory.module.css'

type DirectorySearchProps = {
  value: string
  onChange: (value: string) => void
  placeholder: string
}

export default function DirectorySearch({ value, onChange, placeholder }: DirectorySearchProps) {
  const input = useRef<HTMLInputElement>(null)

  return (
    <div className={styles.search}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
        <circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" strokeWidth="2.2" />
        <path d="m15.5 15.5 5 5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      <input
        ref={input}
        type="text"
        name="search"
        enterKeyHint="search"
        autoComplete="off"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {value && (
        <button
          type="button"
          className={styles.clear}
          aria-label="Clear search"
          onClick={() => {
            onChange('')
            input.current?.focus()
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden>
            <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="2.4" />
          </svg>
        </button>
      )}
    </div>
  )
}
