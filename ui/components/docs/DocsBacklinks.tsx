import type { DocsBacklink } from '@/lib/docs/types'
import home from '@/components/home/citizen/CitizenHome.module.css'
import DocsLink from './DocsLink'
import styles from './Docs.module.css'

export default function DocsBacklinks({ items }: { items: DocsBacklink[] }) {
  if (items.length === 0) return null
  return (
    <section className={styles.links}>
      <h2 className={home.title}>Pages that link here</h2>
      <ul>
        {items.map((item) => (
          <li key={item.slug}>
            <DocsLink href={item.href}>{item.title}</DocsLink>
          </li>
        ))}
      </ul>
    </section>
  )
}
