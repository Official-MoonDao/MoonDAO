import { useEffect, useRef } from 'react'
import useSWR from 'swr'
import { trackExternalMarketClick, trackExternalMarketsView } from '@/lib/analytics/ga4'
import {
  EXTERNAL_SOURCE_LABEL,
  type ExternalEvent,
  type ExternalMarketSource,
  marketIdFromUrl,
} from '@/lib/externalMarkets/types'
import fetcher from '@/lib/swr/fetcher'
import home from '@/components/home/citizen/CitizenHome.module.css'
import p from './Prize.module.css'

const MAX_OUTCOME_ROWS = 4
const SOURCE_ORDER: ExternalMarketSource[] = ['polymarket', 'kalshi', 'manifold']

function formatPercent(yes: number): string {
  const pct = yes * 100
  return pct < 1 ? '<1%' : `${Math.round(pct)}%`
}

function formatUsd(value: number): string {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`
  return `$${Math.round(value)}`
}

/** "Polymarket", "Polymarket and Kalshi", "A, B and C". */
function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** USD volume for real-money venues, trader count for Manifold. */
function activity(event: ExternalEvent): string {
  if (event.source === 'manifold') {
    return `play money · ${(event.traders ?? 0).toLocaleString('en-US')} traders`
  }
  return `${formatUsd(event.volume24hr)} traded in 24 hours`
}

function ExternalMarketCard({ event, position }: { event: ExternalEvent; position: number }) {
  const source = EXTERNAL_SOURCE_LABEL[event.source]
  return (
    <article className={p.plan}>
      <h3 className={p.externalTitle}>
        <a
          href={event.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() =>
            trackExternalMarketClick({
              market_source: event.source,
              market_id: marketIdFromUrl(event.url),
              position,
            })
          }
          aria-label={`${event.title} (opens ${source} in a new tab)`}
        >
          {event.title} <span aria-hidden>↗</span>
        </a>
      </h3>
      <dl className={p.lines}>
        {event.outcomes.slice(0, MAX_OUTCOME_ROWS).map((o, i) => (
          <div key={`${o.label}-${i}`} className={p.line}>
            <dt>{o.label}</dt>
            <dd>{formatPercent(o.yes)}</dd>
          </div>
        ))}
      </dl>
      <p>
        {source} · {activity(event)}
      </p>
    </article>
  )
}

/**
 * Read-only "External Markets" section: live space odds from Polymarket,
 * Kalshi and Manifold. Links out only: no betting, no wallet. Sends GA4
 * external_markets_view (once, on scroll into view) and external_market_click.
 * Renders nothing while loading, on error, or when the list is empty.
 */
export default function ExternalMarketsSection() {
  const { data, error } = useSWR<{ events: ExternalEvent[] }>(
    '/api/external-markets/space',
    fetcher,
    { revalidateOnFocus: false }
  )

  const events = data?.events
  // Observe the heading block, not the whole section: on a phone the section
  // is taller than the screen, so a share of it could never be visible.
  const headerRef = useRef<HTMLDivElement | null>(null)
  const viewSent = useRef(false)
  const hasEvents = !error && !!events && events.length > 0

  // external_markets_view: once per page view, when the heading is fully on screen.
  useEffect(() => {
    const el = headerRef.current
    if (!hasEvents || !el || viewSent.current) return
    if (typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        if (viewSent.current || !entries.some((e) => e.isIntersecting)) return
        viewSent.current = true
        const counts: Partial<Record<ExternalMarketSource, number>> = {}
        for (const e of events ?? []) counts[e.source] = (counts[e.source] ?? 0) + 1
        trackExternalMarketsView(counts)
        observer.disconnect()
      },
      { threshold: 1 }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [hasEvents, events])

  if (!hasEvents || !events) return null

  // Name only the sources actually on screen.
  const sources = joinNames(
    SOURCE_ORDER.filter((s) => events.some((e) => e.source === s)).map(
      (s) => EXTERNAL_SOURCE_LABEL[s]
    )
  )

  return (
    <section aria-labelledby="deprize-external-markets-heading" className={p.section}>
      <div ref={headerRef}>
        <h2 id="deprize-external-markets-heading" className={`${home.title} ${p.sectionTitle}`}>
          Space odds elsewhere
        </h2>
        <p className={p.sectionNote}>
          Live odds from {sources}. Each one opens on its own site; MoonDAO doesn&apos;t run these
          markets.
        </p>
      </div>
      <div className={`${p.grid} ${p.gridOfThree}`}>
        {events.map((event, i) => (
          <ExternalMarketCard key={event.id} event={event} position={i + 1} />
        ))}
      </div>
    </section>
  )
}
