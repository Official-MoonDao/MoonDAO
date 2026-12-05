import Link from 'next/link'
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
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

type CitizenContributionsProps = {
  ownerAddress: string
  /** The viewer owns this profile: show the prompt to submit when there is nothing yet. */
  isOwner?: boolean
}

const PANEL =
  'bg-gradient-to-b from-slate-700/20 to-slate-800/30 rounded-2xl border border-slate-600/30 p-4 sm:p-6'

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
    <li className="bg-slate-600/20 rounded-xl p-4 border border-slate-500/20">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
        <div className="min-w-0">
          <p className="font-heading font-semibold text-white text-lg break-words">
            {entry.title}
          </p>
          <p className="text-sm mt-1">
            {date && (
              <time
                dateTime={new Date(entry.createdAt * 1000).toISOString()}
                className="text-slate-400"
              >
                {date}
              </time>
            )}
            {date && entry.area && <span className="text-slate-500"> · </span>}
            {entry.area && <span className="text-blue-300">{areaLabel(entry.area)}</span>}
          </p>
        </div>
        {stats.length > 0 && (
          <dl className="flex flex-wrap gap-2 shrink-0">
            {stats.map((stat) => (
              <div
                key={stat.label}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs border bg-green-500/15 text-green-300 border-green-400/30"
              >
                <dt className="font-RobotoMono uppercase tracking-wide">{stat.label}</dt>
                <dd>{stat.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      <p
        className={`text-slate-300 text-sm leading-relaxed whitespace-pre-line break-words mt-3 ${
          long && !open ? 'line-clamp-4' : ''
        }`}
      >
        {splitTextLinks(entry.description).map((seg, i) =>
          seg.href ? (
            <a
              key={i}
              href={seg.href}
              target="_blank"
              rel="noreferrer noopener nofollow"
              className="text-blue-400 hover:text-blue-300 underline"
            >
              {seg.text}
            </a>
          ) : (
            <Fragment key={i}>{seg.text}</Fragment>
          )
        )}
      </p>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="text-xs text-slate-400 hover:text-white underline mt-2"
        >
          {open ? 'Show less' : 'Show more'}
        </button>
      )}
      {entry.links.length > 0 && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3">
          {entry.links.map((url) => (
            <a
              key={url}
              href={url}
              target="_blank"
              rel="noreferrer noopener nofollow"
              className="text-blue-400 hover:text-blue-300 text-xs underline break-all"
            >
              {linkLabel(url)} ↗
            </a>
          ))}
        </div>
      )}
    </li>
  )
}

export default function CitizenContributions({ ownerAddress, isOwner }: CitizenContributionsProps) {
  const [entries, setEntries] = useState<HistoryEntry[]>([])
  const [total, setTotal] = useState(0)
  const [nextOffset, setNextOffset] = useState<number | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [loadingMore, setLoadingMore] = useState(false)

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
  }, [fetchPage])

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
      // Leave the button in place so the visitor can try again.
    } finally {
      setLoadingMore(false)
    }
  }

  const groups = useMemo(() => groupByQuarter(entries), [entries])
  const now = Math.floor(Date.now() / 1000)

  if (status === 'loading') {
    return (
      <div className={PANEL}>
        <h2 className="font-heading font-semibold text-2xl text-white mb-6">Contributions</h2>
        <div className="flex flex-col gap-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={`contribution-skeleton-${i}`}
              className="h-20 rounded-xl bg-slate-700/40 animate-pulse"
            />
          ))}
        </div>
      </div>
    )
  }

  // A failed read is not "no contributions": say nothing rather than prompt.
  if (status === 'error') return null

  if (!entries.length) {
    if (!isOwner) return null
    return (
      <div className={PANEL}>
        <h2 className="font-heading font-semibold text-2xl text-white mb-2">Contributions</h2>
        <p className="text-sm text-slate-400 mb-4">
          Nothing here yet. Work you submit shows up on your profile as a running record of what
          you have contributed.
        </p>
        <Link
          href="/contributions"
          className="inline-flex items-center px-4 py-2 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 transition-colors"
        >
          Submit a contribution
        </Link>
      </div>
    )
  }

  return (
    <div className={PANEL}>
      <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2 mb-6">
        <h2 className="font-heading font-semibold text-2xl text-white">Contributions</h2>
        <p className="text-sm text-slate-400">
          {total} contribution{total === 1 ? '' : 's'} across {groups.length}
          {nextOffset != null ? '+' : ''} quarter{groups.length === 1 ? '' : 's'}
        </p>
      </div>
      <div className="flex flex-col gap-8">
        {groups.map((group) => {
          const past = isPastCycle(group.cycleId, now)
          const quarterPayout = past ? sharedPayout(group.entries) : null
          return (
            <section key={group.cycleId} aria-label={group.label}>
              <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 mb-3">
                <h3 className="font-RobotoMono uppercase tracking-wide text-sm text-slate-300">
                  {group.label}
                </h3>
                {quarterPayout && (
                  <p className="text-xs text-green-300">
                    <span className="font-RobotoMono uppercase tracking-wide">Paid</span>{' '}
                    {quarterPayout.join(' · ')}
                  </p>
                )}
              </div>
              <ul className="flex flex-col gap-3">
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
      </div>
      {nextOffset != null && (
        <button
          type="button"
          onClick={loadMore}
          disabled={loadingMore}
          className="mt-6 w-full sm:w-auto px-4 py-2 rounded-xl text-sm font-semibold text-white bg-slate-600/40 hover:bg-slate-600/60 border border-slate-500/30 transition-colors disabled:opacity-50"
        >
          {loadingMore ? 'Loading…' : `Show more (${total - entries.length} older)`}
        </button>
      )}
    </div>
  )
}
