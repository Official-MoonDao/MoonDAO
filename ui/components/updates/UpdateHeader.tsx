import Link from 'next/link'
import toast from 'react-hot-toast'
import formatUpdateDate from '@/lib/updates/formatUpdateDate'
import type { UpdateMeta } from '@/lib/updates/types'
import home from '@/components/home/citizen/CitizenHome.module.css'
import form from '@/components/layout/Form.module.css'
import styles from './Article.module.css'

export default function UpdateHeader({ update }: { update: UpdateMeta }) {
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      toast.success('Link copied')
    } catch {
      toast.error('This browser blocked copying. Copy the address from the address bar instead.')
    }
  }

  function shareOnX() {
    const url = encodeURIComponent(window.location.href)
    const text = encodeURIComponent(update.title)
    window.open(
      `https://x.com/intent/tweet?text=${text}&url=${url}`,
      '_blank',
      'noopener,noreferrer'
    )
  }

  return (
    <header className={styles.header}>
      <div>
        <Link href="/updates" className={styles.back}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path
              d="M19 12H5m6-6-6 6 6 6"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          All updates
        </Link>
        <h1 className={home.display}>{update.title}</h1>
        {/* A newsletter issue's description is its opening lines, already in the body. */}
        {update.source !== 'newsletter' && (
          <p className={`${home.lead} ${styles.lead}`}>{update.description}</p>
        )}
        <p className={styles.byline}>
          <span>
            <strong>{update.author}</strong>
            {update.authorRole && `, ${update.authorRole}`}
          </span>
          <span>
            {update.category}, <time dateTime={update.date}>{formatUpdateDate(update.date)}</time>,{' '}
            {update.readingMinutes} min read
          </span>
        </p>
        <div className={styles.share}>
          <button type="button" onClick={copyLink} className={form.small}>
            Copy link
          </button>
          <button type="button" onClick={shareOnX} className={form.small}>
            Share on X
          </button>
        </div>
      </div>

      {update.image && (
        <figure className={styles.cover}>
          <img src={update.image} alt={update.imageAlt || ''} />
          {update.imageCaption && <figcaption>{update.imageCaption}</figcaption>}
        </figure>
      )}
    </header>
  )
}
