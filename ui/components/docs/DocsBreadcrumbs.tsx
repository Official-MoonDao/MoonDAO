import DocsLink from './DocsLink'
import styles from './Docs.module.css'

/** The folders above this page. The page itself is the heading right below. */
export default function DocsBreadcrumbs({ crumbs }: { crumbs: { title: string; href: string }[] }) {
  const above = crumbs.slice(0, -1)
  if (above.length === 0) return null
  return (
    <nav aria-label="Breadcrumb">
      <ol className={styles.crumbs}>
        {above.map((crumb) => (
          <li key={crumb.href}>
            <DocsLink href={crumb.href}>{crumb.title}</DocsLink>
          </li>
        ))}
      </ol>
    </nav>
  )
}
