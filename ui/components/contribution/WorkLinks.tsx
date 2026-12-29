import { webLinks } from '@/lib/contributions/workLinks'
import styles from './Contributions.module.css'

/** Where a submission's work can be seen, named by site so people know where a link goes. */
export default function WorkLinks({ links }: { links: string[] }) {
  const shown = webLinks(links)
  if (shown.length === 0) return null
  return (
    <div className={styles.links}>
      {shown.map(({ href, host }) => (
        <a key={href} href={href} target="_blank" rel="noreferrer noopener nofollow">
          {host} ↗
        </a>
      ))}
    </div>
  )
}
