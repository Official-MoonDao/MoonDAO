import Link from 'next/link'
import type { ProposalRow } from '@/lib/proposals/proposalFeed'
import styles from './ProposalFeed.module.css'

/** Proposals as a plain list. Older ones open on Snapshot, where they were voted on. */
export default function ProposalFeed({ rows }: { rows: ProposalRow[] }) {
  return (
    <ul className={styles.list}>
      {rows.map((row) => {
        const external = row.href.startsWith('http')
        return (
          <li key={row.key}>
            <Link
              href={row.href}
              className={styles.row}
              {...(external && { target: '_blank', rel: 'noopener noreferrer' })}
            >
              <h2 className={styles.title}>{row.title}</h2>
              <p className={`${styles.outcome} ${row.open ? styles.open : ''}`}>{row.outcome}</p>
              <p className={styles.details}>
                {[...row.details, external && 'On Snapshot'].filter(Boolean).join(' · ')}
              </p>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
