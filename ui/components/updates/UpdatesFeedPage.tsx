import { DEPLOYED_ORIGIN } from 'const/config'
import { useRef, useState } from 'react'
import type { FeedProps } from '@/lib/updates/loadFeed'
import { NEWSLETTER_ORIGIN } from '@/lib/updates/newsletter'
import { searchFeed, type FeedKind } from '@/lib/updates/searchFeed'
import useShowMore from '@/lib/utils/hooks/useShowMore'
import directory from '@/components/directory/Directory.module.css'
import DirectoryEmpty from '@/components/directory/DirectoryEmpty'
import DirectorySearch from '@/components/directory/DirectorySearch'
import DirectoryShell from '@/components/directory/DirectoryShell'
import Segmented from '@/components/directory/Segmented'
import home from '@/components/home/citizen/CitizenHome.module.css'
import WebsiteHead from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import UpdateCard from './UpdateCard'
import styles from './Updates.module.css'

const VARIANTS = {
  updates: { path: '/updates', title: 'Updates' },
  news: { path: '/news', title: 'News' },
} as const

const KINDS: { value: FeedKind; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'posts', label: 'Posts' },
  { value: 'newsletters', label: 'Newsletters' },
]

const PAGE_SIZE = 20

export type UpdatesFeedVariant = keyof typeof VARIANTS

/**
 * `/news` and `/updates` are the same list under two names, so a post shows up
 * in both. They share this page; only the name differs.
 */
export default function UpdatesFeedPage({
  entries,
  featured,
  variant,
}: FeedProps & { variant: UpdatesFeedVariant }) {
  const page = VARIANTS[variant]
  const [kind, setKind] = useState<FeedKind>('all')
  const [search, setSearch] = useState('')
  const list = useRef<HTMLUListElement>(null)
  const [shown, showMore, setShown] = useShowMore(list, PAGE_SIZE)

  const filtering = kind !== 'all' || !!search.trim()
  const lead = filtering ? null : featured
  const found = searchFeed(entries, kind, search).filter(({ slug }) => slug !== lead?.slug)

  const change =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value)
      setShown(PAGE_SIZE)
    }

  return (
    <>
      <WebsiteHead
        title={page.title}
        description="MoonDAO's announcements, mission updates and essays, with every issue of the newsletter."
        image="/assets/MoonDAO-OG.png"
        canonical={`${DEPLOYED_ORIGIN}${page.path}`}
      >
        <link
          rel="alternate"
          type="application/rss+xml"
          title="MoonDAO Updates"
          href="/updates/rss.xml"
        />
      </WebsiteHead>
      <DirectoryShell
        title={page.title}
        intro="Announcements, essays and every newsletter."
        artwork="/assets/home-print/earthrise.webp"
        focus="50% 38%"
        action={
          <a
            href={NEWSLETTER_ORIGIN}
            className={home.ghost}
            target="_blank"
            rel="noopener noreferrer"
          >
            Subscribe
          </a>
        }
      >
        {lead && <UpdateCard update={lead} featured />}
        <div className={directory.controls}>
          <Segmented
            label="Show"
            options={KINDS}
            value={kind}
            onChange={change(setKind)}
            className={styles.kinds}
          />
          <DirectorySearch
            value={search}
            onChange={change(setSearch)}
            placeholder={`Search ${page.title.toLowerCase()}`}
          />
        </div>
        <p className={styles.count} role="status">
          {search.trim() && found.length > 0
            ? `${found.length} ${found.length === 1 ? 'result' : 'results'}`
            : ''}
        </p>
        {found.length > 0 ? (
          <ul ref={list} className={styles.list}>
            {found.map((entry, index) => (
              // Every link is in the page from the start, so search engines find older posts.
              <li key={entry.slug} hidden={index >= shown}>
                <UpdateCard update={entry} />
              </li>
            ))}
          </ul>
        ) : (
          <DirectoryEmpty
            message={filtering ? 'Nothing matches that.' : 'Nothing published yet.'}
            action={
              filtering
                ? {
                    label: 'Show everything',
                    onClick: () => {
                      setSearch('')
                      change(setKind)('all')
                    },
                  }
                : undefined
            }
          />
        )}
        {found.length > shown && (
          <button
            type="button"
            className={`${home.ghost} ${styles.more}`}
            onClick={() => showMore(shown + PAGE_SIZE)}
          >
            Show more
          </button>
        )}
      </DirectoryShell>
      <NoticeFooter
        defaultTitle="Get the newsletter"
        defaultDescription="Missions, votes and what we're building, by email."
        defaultButtonText="Subscribe"
        defaultButtonLink={NEWSLETTER_ORIGIN}
        citizenTitle="Get the newsletter"
        citizenDescription="Missions, votes and what we're building, by email."
        citizenButtonText="Subscribe"
        citizenButtonLink={NEWSLETTER_ORIGIN}
        isFullwidth
      />
    </>
  )
}
