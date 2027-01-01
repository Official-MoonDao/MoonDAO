/**
 * "The real race" on a result screen: the leaders of the real contest a game
 * stands in for. Read-only: live market chances when there is an open market,
 * otherwise the atlas forecast with its date. No number here is typed in.
 */
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { deprizeDetailHref } from '@/lib/deprize/competitions'
import { longDay } from '@/lib/games/dayLabel'
import type { RaceReading, RaceRow } from '@/lib/games/raceOdds'
import home from '@/components/home/citizen/CitizenHome.module.css'
import styles from './Game.module.css'

const SOURCE = { live: 'Live odds', final: 'Final odds', forecast: 'Forecast' }

export default function RaceView({
  goalId,
  question,
  reading,
  rows,
  highlightId,
  checking = false,
  onOpen,
}: {
  goalId: string
  question: string
  reading: RaceReading
  /** The entrants to show, out of `reading.rows`. */
  rows: RaceRow[]
  highlightId?: string
  /** The live market has not answered yet. */
  checking?: boolean
  onOpen: () => void
}) {
  const { source, forecastDate } = reading

  // For live odds: when the numbers last changed on this screen.
  const signature = rows.map((r) => `${r.id}:${r.odds.toFixed(4)}`).join('|')
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const lastSignature = useRef('')
  useEffect(() => {
    if (source !== 'live' || signature === lastSignature.current) return
    lastSignature.current = signature
    setUpdatedAt(new Date())
  }, [source, signature])

  const max = Math.max(0.01, ...rows.map((r) => r.odds))
  const time = updatedAt?.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

  return (
    <section className={styles.race}>
      <div className={styles.sectionHead}>
        <h2 className={styles.section}>The real race</h2>
        {rows.length > 0 && <span>{SOURCE[source]}</span>}
      </div>
      <p>{question}</p>
      {rows.length === 0 ? (
        <p className={styles.quiet}>The odds can&apos;t be shown right now.</p>
      ) : (
        <>
          <ul>
            {rows.map((r) => (
              <li key={r.id} data-lit={r.id === highlightId}>
                <span className={styles.name}>{r.label}</span>
                <span className={styles.points}>{Math.round(r.odds * 100)}%</span>
                <span className={styles.odds} aria-hidden>
                  <span style={{ transform: `scaleX(${r.odds / max})` }} />
                </span>
              </li>
            ))}
          </ul>
          <p className={styles.quiet}>
            {source === 'live' && `Live market prices. Updated ${time ?? 'just now'}.`}
            {source === 'final' && 'The market has closed. These are its final prices.'}
            {source === 'forecast' &&
              `Our own forecast from ${longDay(forecastDate)}, not live odds.${
                checking ? ' Checking the live market…' : ''
              }`}
          </p>
        </>
      )}
      <Link href={deprizeDetailHref(goalId)} onClick={onOpen} className={home.ghost}>
        Make your prediction
      </Link>
    </section>
  )
}

/** Holds the panel's place while its code and the odds load. */
export function RaceLoading() {
  return (
    <section className={`${styles.race} ${styles.raceLoading}`}>
      <h2 className={styles.section}>The real race</h2>
      <p className={styles.quiet} role="status">
        Loading the odds…
      </p>
    </section>
  )
}
