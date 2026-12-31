import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import {
  HISTORY_PAGE_SIZE,
  entryStats,
  formatEntryDate,
  groupByQuarter,
  isLongDescription,
  isPastCycle,
  sharedPayout,
  type HistoryEntry,
  type HistoryPage,
} from '@/lib/contributions/history'
import { areaLabel, splitTextLinks } from '@/lib/contributions/onchain'
import CitizenButton from '../home/citizen/CitizenButton'
import ProfileSection from '../profile/ProfileSection'
import styles from '../profile/Records.module.css'

type CitizenContributionsProps = {
  ownerAddress: string
  /** The viewer owns this profile: show the prompt to submit when there is nothing yet. */
  isOwner?: boolean
  /** Called once it is known whether there is anything to show. */
  onSettled?: (hasContent: boolean) => void
}

function linkLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return 'Link'
  }
}

function ContributionRow({ entry, showPayout }: { entry: HistoryEntry; showPayout: boolean }) {
  const long = isLongDescription(entry.description)
  const [open, setOpen] = useState(false)
  // Payout today; an evaluation score slots in as another stat.
  const stats = entryStats(entry, { showPayout })
  const date = formatEntryDate(entry.createdAt)

  return (
    <li>
      <article className={styles.record}>
        <h4 className={styles.recordTitle}>{entry.title}</h4>
        <p className={styles.meta}>
          {date && <time dateTime={new Date(entry.createdAt * 1000).toISOString()}>{date}</time>}
          {date && entry.area && ' · '}
          {entry.area && areaLabel(entry.area)}
        </p>
        {stats.length > 0 && (
          <p className={`${styles.meta} ${styles.wide}`}>
            {stats.map((stat) => `${stat.label} ${stat.value}`).join(' · ')}
          </p>
        )}
        <p className={`${styles.text} ${styles.wide} ${long && !open ? styles.clamped : ''}`}>
          {splitTextLinks(entry.description).map((seg, i) =>
            seg.href ? (
              <a key={i} href={seg.href} target="_blank" rel="noreferrer noopener nofollow">
                {seg.text}
              </a>
            ) : (
              <Fragment key={i}>{seg.text}</Fragment>
            )
          )}
        </p>
        {(long || entry.links.length > 0) && (
          <div className={`${styles.sources} ${styles.wide}`}>
            {long && (
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpen((v) => !v)}
                className={styles.textButton}
              >
                {open ? 'Show less' : 'Show more'}
              </button>
            )}
            {entry.links.map((url) => (
              <a key={url} href={url} target="_blank" rel="noreferrer noopener nofollow">
                {linkLabel(url)}
              </a>
            ))}
          </div>
        )}
      </article>
    </li>
  )
}

export default function CitizenContributions({
  ownerAddress,
  isOwner,
  onSettled,
}: CitizenContributionsProps) {
  const [entries, setEntries] = useState<HistoryEntry[]>([])
  const [total, setTotal] = useState(0)
  const [nextOffset, setNextOffset] = useState<number | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [loadingMore, setLoadingMore] = useState(false)
  const [attempt, setAttempt] = useState(0)

  const fetchPage = useCallback(
    async (offset: number): Promise<HistoryPage> => {
      const params = new URLSearchParams({
        wallet: ownerAddress,
        offset: String(offset),
        limit: String(HISTORY_PAGE_SIZE),
      })
      const res = await fetch(`/api/contributions/history?${params.toString()}`)
      if (!res.ok) throw new Error(`History request failed: ${res.status}`)
      return res.json()
    },
    [ownerAddress]
  )

  useEffect(() => {
    let cancelled = false
    setStatus('loading')
    setEntries([])
    setTotal(0)
    setNextOffset(null)
    fetchPage(0)
      .then((page) => {
        if (cancelled) return
        setEntries(page.entries)
        setTotal(page.total)
        setNextOffset(page.nextOffset)
        setStatus('ready')
      })
      .catch(() => {
        if (!cancelled) setStatus('error')
      })
    return () => {
      cancelled = true
    }
  }, [fetchPage, attempt])

  // A failed read has a message and a retry, so it counts as something to show.
  const hasContent = status === 'error' || isOwner || entries.length > 0
  useEffect(() => {
    if (status !== 'loading') onSettled?.(Boolean(hasContent))
  }, [status, hasContent, onSettled])

  const loadMore = async () => {
    if (nextOffset == null || loadingMore) return
    setLoadingMore(true)
    try {
      const page = await fetchPage(nextOffset)
      setEntries((prev) => {
        const seen = new Set(prev.map((e) => e.key))
        return [...prev, ...page.entries.filter((e) => !seen.has(e.key))]
      })
      setTotal(page.total)
      setNextOffset(page.nextOffset)
    } catch {
      toast.error('Couldn’t load more contributions. Please try again.')
    } finally {
      setLoadingMore(false)
    }
  }

  const groups = useMemo(() => groupByQuarter(entries), [entries])
  const now = Math.floor(Date.now() / 1000)

  if (status === 'loading') return null

  if (status === 'error') {
    return (
      <ProfileSection id="contributions" title="Contributions">
        <p className={styles.meta}>Contributions couldn’t be loaded.</p>
        <button
          type="button"
          className={styles.textButton}
          onClick={() => setAttempt((count) => count + 1)}
        >
          Try again
        </button>
      </ProfileSection>
    )
  }

  if (!entries.length) {
    if (!isOwner) return null
    return (
      <ProfileSection id="contributions" title="Contributions">
        <p className={`${styles.meta} ${styles.wide}`}>
          Nothing here yet. Work you submit shows up on your profile as a running record of what you
          have contributed.
        </p>
        <CitizenButton href="/contributions" variant="link">
          Submit a contribution
        </CitizenButton>
      </ProfileSection>
    )
  }

  return (
    <ProfileSection
      id="contributions"
      title="Contributions"
      action={<p className={styles.meta}>{total} in total</p>}
    >
      {groups.map((group) => {
        const past = isPastCycle(group.cycleId, now)
        const quarterPayout = past ? sharedPayout(group.entries) : null
        return (
          <section key={group.cycleId} aria-label={group.label} className={styles.group}>
            <div className={styles.groupHead}>
              <h3>{group.label}</h3>
              {quarterPayout && <p>Paid {quarterPayout.join(' · ')}</p>}
            </div>
            <ul className={styles.records}>
              {group.entries.map((entry) => (
                <ContributionRow
                  key={entry.key}
                  entry={entry}
                  showPayout={past && !quarterPayout}
                />
              ))}
            </ul>
          </section>
        )
      })}
      {nextOffset != null && (
        <button
          type="button"
          onClick={loadMore}
          disabled={loadingMore}
          className={styles.textButton}
        >
          {loadingMore ? 'Loading…' : `Show more (${total - entries.length} older)`}
        </button>
      )}
    </ProfileSection>
  )
}
