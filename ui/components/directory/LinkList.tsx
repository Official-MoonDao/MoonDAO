import Link from 'next/link'
import { ReactNode } from 'react'
import styles from './LinkList.module.css'

export type LinkItem = { title: string; note?: ReactNode; href: string }

type LinkListProps = {
  heading: string
  /** Under the heading. */
  note?: string
  items: LinkItem[]
  /** Extra rows after the links. */
  children?: ReactNode
}

/** A titled group of places to go, one per row. */
export default function LinkList({ heading, note, items, children }: LinkListProps) {
  return (
    <section className={styles.group}>
      <div>
        <h2 className={styles.heading}>{heading}</h2>
        {note && <p className={styles.groupNote}>{note}</p>}
      </div>
      <ul className={styles.list}>
        {items.map(({ title, note, href }) => {
          const external = /^https?:/.test(href)
          return (
            <li key={href}>
              <Link
                href={href}
                className={styles.row}
                {...(external && { target: '_blank', rel: 'noopener noreferrer' })}
              >
                <h3 className={styles.title}>
                  {title}
                  {external && <span aria-hidden> ↗</span>}
                </h3>
                {note && <p className={styles.note}>{note}</p>}
              </Link>
            </li>
          )
        })}
        {children}
      </ul>
    </section>
  )
}
