import type { ReactNode } from 'react'
import styles from './Vote.module.css'

export type ResultBar = {
  key: string | number
  name: string
  /** 0 to 100. */
  percent: number
  detail: ReactNode
  tone?: 'for' | 'against'
}

/** The result of a vote: each choice with its share and a bar. */
export default function ResultBars({ bars, digits = 1 }: { bars: ResultBar[]; digits?: number }) {
  return (
    <ul className={styles.bars}>
      {bars.map(({ key, name, percent, detail, tone }) => (
        <li key={key}>
          <div className={styles.barHead}>
            <span className={styles.barName}>{name}</span>
            <span className={styles.barShare}>{percent.toFixed(digits)}%</span>
          </div>
          <span className={styles.barTrack} aria-hidden>
            <span
              className={tone && styles[tone]}
              style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
            />
          </span>
          <p className={styles.barDetail}>{detail}</p>
        </li>
      ))}
    </ul>
  )
}
