import { ReactNode, useEffect, useId, useRef, useState } from 'react'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import Reveal from '@/components/home/citizen/Reveal'
import c from './Campaign.module.css'

type SwipeRowProps = {
  title: ReactNode
  /** Says what the row holds, for its two arrow buttons: "people", "quotes". */
  things: string
  /** Sets the width of a card. */
  className?: string
  children: ReactNode
}

function Chevron({ back = false }: { back?: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d={back ? 'm15 5-7 7 7 7' : 'm9 5 7 7-7 7'}
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** A titled row of cards that swipes. Larger screens get arrows when it doesn't all fit. */
export default function SwipeRow({ title, things, className = '', children }: SwipeRowProps) {
  const rowRef = useRef<HTMLUListElement>(null)
  const titleId = useId()
  const [ends, setEnds] = useState({ start: true, end: true })

  useEffect(() => {
    const row = rowRef.current
    if (!row) return
    const measure = () => {
      const start = row.scrollLeft <= 2
      const end = row.scrollLeft + row.clientWidth >= row.scrollWidth - 2
      setEnds((was) => (was.start === start && was.end === end ? was : { start, end }))
    }
    measure()
    row.addEventListener('scroll', measure, { passive: true })
    window.addEventListener('resize', measure)
    return () => {
      row.removeEventListener('scroll', measure)
      window.removeEventListener('resize', measure)
    }
  }, [])

  const go = (direction: 1 | -1) => {
    const row = rowRef.current
    if (!row) return
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    row.scrollBy({ left: direction * row.clientWidth * 0.8, behavior: calm ? 'auto' : 'smooth' })
  }

  return (
    <div className={styles.wrap}>
      <div className={c.rowTop}>
        <Reveal>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
        </Reveal>
        <div className={c.arrows} data-needed={!ends.start || !ends.end}>
          <button
            type="button"
            className={c.arrow}
            aria-label={`Previous ${things}`}
            disabled={ends.start}
            onClick={() => go(-1)}
          >
            <Chevron back />
          </button>
          <button
            type="button"
            className={c.arrow}
            aria-label={`Next ${things}`}
            disabled={ends.end}
            onClick={() => go(1)}
          >
            <Chevron />
          </button>
        </div>
      </div>
      <ul ref={rowRef} className={`${c.row} ${className}`} tabIndex={0} aria-labelledby={titleId}>
        {children}
      </ul>
    </div>
  )
}
