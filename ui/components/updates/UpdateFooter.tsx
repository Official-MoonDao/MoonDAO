import type { UpdateMeta } from '@/lib/updates/types'
import UpdateEntryLink from './UpdateEntryLink'
import styles from './Article.module.css'

/** The posts on either side of this one. */
export default function UpdateFooter({ prev, next }: { prev?: UpdateMeta; next?: UpdateMeta }) {
  const neighbors = [
    { label: 'Newer', update: prev },
    { label: 'Older', update: next },
  ].flatMap(({ label, update }) => (update ? [{ label, update }] : []))
  if (neighbors.length === 0) return null

  return (
    <nav aria-label="More posts" className={styles.footer}>
      <ul className={styles.neighbors}>
        {neighbors.map(({ label, update }) => (
          <li key={label}>
            <UpdateEntryLink update={update}>
              <span>{label}</span>
              <strong>{update.title}</strong>
            </UpdateEntryLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
