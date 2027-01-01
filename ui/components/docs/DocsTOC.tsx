import type { DocsTocItem } from '@/lib/docs/types'
import styles from './Docs.module.css'

type DocsTOCProps = {
  items: DocsTocItem[]
  /** False when the heading is already on the thing that opens it. */
  heading?: boolean
}

export default function DocsTOC({ items, heading = true }: DocsTOCProps) {
  if (items.length === 0) return null
  const top = Math.min(...items.map((item) => item.depth))
  return (
    <nav aria-label="On this page" className={styles.toc}>
      {heading && <h2>On this page</h2>}
      <ul>
        {items.map((item) => (
          <li key={item.id} style={{ paddingLeft: `${(item.depth - top) * 0.9}rem` }}>
            <a href={`#${item.id}`}>{item.text}</a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
