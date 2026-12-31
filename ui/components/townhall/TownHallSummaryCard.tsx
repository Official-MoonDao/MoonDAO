import { useId, useState } from 'react'
import type { TownHallSummary } from '@/lib/townhall/summaries'
import { cleanSummaryContent, getPreviewText, plainText } from '@/lib/townhall/utils'
import styles from './TownHall.module.css'

type TownHallSummaryCardProps = {
  summary: TownHallSummary
  /** Starts open. */
  isFeatured?: boolean
}

const LEADING_HEADING = /^(?:\s|<!--[\s\S]*?-->)*<h2[^>]*>([\s\S]*?)<\/h2>/i

/** One past call: its title and date, opening to the recording and summary. */
export default function TownHallSummaryCard({ summary, isFeatured }: TownHallSummaryCardProps) {
  const [open, setOpen] = useState(!!isFeatured)
  const id = useId()

  const date = new Date(summary.publishedAt)
  // The summary usually opens with the title that's already on the row.
  const content = cleanSummaryContent(summary.content).replace(LEADING_HEADING, (all, heading) =>
    plainText(heading) === summary.title ? '' : all
  )

  return (
    <article className={styles.summary}>
      <h3>
        <button
          type="button"
          className={styles.toggle}
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen(!open)}
        >
          <span>{summary.title}</span>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </button>
      </h3>
      {!Number.isNaN(date.getTime()) && (
        <time className={styles.date} dateTime={summary.publishedAt}>
          {date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            timeZone: 'UTC',
          })}
        </time>
      )}
      <div id={id}>
        {open ? (
          <>
            {summary.videoId && (
              <iframe
                className={styles.video}
                src={`https://www.youtube.com/embed/${encodeURIComponent(summary.videoId)}?rel=0`}
                title={`Recording: ${summary.title}`}
                allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                loading="lazy"
              />
            )}
            <div className={styles.text} dangerouslySetInnerHTML={{ __html: content }} />
          </>
        ) : (
          <p className={styles.preview}>{getPreviewText(content, 200)}</p>
        )}
      </div>
    </article>
  )
}
