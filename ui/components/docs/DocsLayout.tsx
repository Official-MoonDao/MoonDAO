import type { ReactNode } from 'react'
import type { DocsPageProps } from '@/lib/docs/types'
import directory from '@/components/directory/Directory.module.css'
import Backdrop from '@/components/home/citizen/Backdrop'
import home from '@/components/home/citizen/CitizenHome.module.css'
import DocMarkdown from './DocMarkdown'
import DocsBacklinks from './DocsBacklinks'
import DocsBreadcrumbs from './DocsBreadcrumbs'
import DocsSearch from './DocsSearch'
import DocsSidebar from './DocsSidebar'
import DocsTOC from './DocsTOC'
import styles from './Docs.module.css'

/** Fewer headings than this fit on a screen or two, so a list of them helps nobody. */
const MIN_CONTENTS = 3

/** `docs/ticket-to-zero-g` to `ticket to zero g`. */
const topicName = (tag: string) => tag.split('/').pop()!.replace(/-/g, ' ')

function Folded({
  title,
  className = '',
  children,
}: {
  title: string
  className?: string
  children: ReactNode
}) {
  return (
    <details className={className}>
      <summary>
        {title}
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </summary>
      <div>{children}</div>
    </details>
  )
}

export default function DocsLayout({ page }: { page: DocsPageProps }) {
  const contents = page.toc.length >= MIN_CONTENTS

  return (
    <div className={`${home.root} ${directory.page} ${styles.page}`}>
      <header className={`${directory.header} ${home.print}`}>
        <Backdrop src="/assets/home-print/map-lines.webp" priority>
          <div className={directory.shade} />
        </Backdrop>
        <div className={home.wrap}>
          <DocsBreadcrumbs crumbs={page.breadcrumbs} />
          <h1 className={`${home.display} ${styles.title}`}>{page.title}</h1>
        </div>
      </header>

      <div className={`${home.wrap} ${directory.content}`}>
        <div className={styles.columns} data-contents={contents}>
          <aside className={styles.side}>
            <DocsSearch />
            <DocsSidebar currentSlug={page.slug} />
          </aside>

          <article className={styles.article}>
            <div className={styles.folded}>
              <Folded title="All docs" className={styles.foldedMenu}>
                <DocsSearch />
                <DocsSidebar currentSlug={page.slug} />
              </Folded>
              {contents && (
                <Folded title="On this page" className={styles.foldedContents}>
                  <DocsTOC items={page.toc} heading={false} />
                </Folded>
              )}
            </div>
            <DocMarkdown content={page.content} title={page.title} />
            <DocsBacklinks items={page.backlinks} />
            {page.tags.length > 0 && (
              <section className={styles.links}>
                <h2 className={home.title}>Topics</h2>
                <ul className={styles.topics}>
                  {page.tags.map((tag) => (
                    <li key={tag}>
                      <a href={`/docs/tags/${tag.toLowerCase()}`}>{topicName(tag)}</a>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </article>

          {contents && (
            <aside className={styles.contents}>
              <DocsTOC items={page.toc} />
            </aside>
          )}
        </div>
      </div>
    </div>
  )
}
