import dynamic from 'next/dynamic'
import { useEffect, useRef, useState } from 'react'
import styles from './SiteNav.module.css'

// Only the open menu needs the list of pages and the documentation index.
const GlobalSearch = dynamic(() => import('./GlobalSearch'), {
  ssr: false,
  loading: ({ error, retry }) => (
    <div className={styles.search}>
      <div className={styles.searchNote} role="status">
        {error ? (
          <>
            Search didn&apos;t load.{' '}
            <button type="button" className={styles.retry} onClick={retry}>
              Try again
            </button>
          </>
        ) : (
          'Opening search…'
        )}
      </div>
    </div>
  ),
})

export default function NavSearch() {
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const dismiss = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [open])

  const close = () => {
    setOpen(false)
    trigger.current?.focus()
  }

  return (
    <div
      ref={container}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
          setOpen(false)
      }}
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') close()
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-label="Search"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={styles.icon}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path
            d="M20.5 20.5l-5-5M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      </button>
      {open && <GlobalSearch onClose={close} />}
    </div>
  )
}
