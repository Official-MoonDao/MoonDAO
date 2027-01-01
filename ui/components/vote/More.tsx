import type { ReactNode } from 'react'
import styles from './Vote.module.css'

/** A line that opens to show more. */
export default function More({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className={styles.more}>
      <summary>
        {title}
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="m5 9 7 7 7-7" stroke="currentColor" strokeWidth="2.2" />
        </svg>
      </summary>
      <div className={styles.moreBody}>{children}</div>
    </details>
  )
}
