import formatUpdateDate from '@/lib/updates/formatUpdateDate'
import type { UpdateMeta } from '@/lib/updates/types'
import UpdateEntryLink from './UpdateEntryLink'
import UpdateImage from './UpdateImage'
import styles from './Updates.module.css'

/** One entry in the feed. The featured one leads, with a larger picture and title. */
export default function UpdateCard({
  update,
  featured,
}: {
  update: UpdateMeta
  featured?: boolean
}) {
  const Title = featured ? 'h2' : 'h3'

  return (
    <UpdateEntryLink update={update} className={featured ? styles.featured : styles.card}>
      <UpdateImage src={update.image} eager={featured} />
      <div className={styles.words}>
        <Title className={styles.cardTitle}>{update.title}</Title>
        <p className={styles.meta}>
          {update.category} · <time dateTime={update.date}>{formatUpdateDate(update.date)}</time> ·{' '}
          {update.readingMinutes}&nbsp;min&nbsp;read
        </p>
        <p className={styles.description}>{update.description}</p>
        {update.author !== 'MoonDAO' && <p className={styles.meta}>By {update.author}</p>}
      </div>
    </UpdateEntryLink>
  )
}
