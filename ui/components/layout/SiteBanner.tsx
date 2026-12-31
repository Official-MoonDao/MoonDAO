import Link from 'next/link'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './SiteBanner.module.css'

type SiteBannerProps = {
  title: string
  /** What someone needs to know first, such as the date it closes. */
  children?: ReactNode
  /** Left out on a phone, where the banner would cover too much of the page. */
  more?: ReactNode
  href: string
  action: string
  onClose: () => void
  testId: string
}

/** One message along the bottom of the screen, with one button. */
export default function SiteBanner({
  title,
  children,
  more,
  href,
  action,
  onClose,
  testId,
}: SiteBannerProps) {
  const banner = useRef<HTMLElement>(null)
  const [height, setHeight] = useState(64)

  useEffect(() => {
    const element = banner.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => setHeight(element.offsetHeight))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return (
    <>
      {/* The banner is fixed, so this keeps the last lines of the footer clear of it. */}
      <div style={{ height }} data-testid={`${testId}-space`} aria-hidden />
      <aside ref={banner} className={styles.banner} aria-label={title} data-testid={testId}>
        <div className={styles.row}>
          <button
            type="button"
            className={styles.close}
            onClick={onClose}
            aria-label="Close banner"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden>
              <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="2.4" />
            </svg>
          </button>
          <p className={styles.words}>
            <strong>{title}</strong> {children} {more && <span>{more}</span>}
          </p>
          <Link href={href} className={`${home.button} ${styles.action}`}>
            {action}
          </Link>
        </div>
      </aside>
    </>
  )
}
