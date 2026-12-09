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

/** Footer stat: USD volume for real-money venues, trader count for Manifold. */
function footerStat(event: ExternalEvent): string {
  if (event.source === 'manifold') {
    return `play money · ${(event.traders ?? 0).toLocaleString('en-US')} traders`
  }
  return `${formatUsd(event.volume24hr)} 24h vol`
}

function ExternalMarketCard({ event, position }: { event: ExternalEvent; position: number }) {
  const source = EXTERNAL_SOURCE_LABEL[event.source]
  return (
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
      className="group flex h-full flex-col gap-3 rounded-xl border border-white/[0.08] bg-white/[0.035] p-4 transition-colors hover:border-white/20 hover:bg-white/[0.05] focus-visible:border-white/40 focus-visible:outline-none"
    >
      <h3 className="flex items-start justify-between gap-2 text-sm font-semibold leading-snug text-white">
        <span>{event.title}</span>
        <span
          aria-hidden
          className="shrink-0 text-gray-500 transition-colors group-hover:text-white"
        >
          ↗
        </span>
      </h3>

      <ul className="flex flex-col gap-2">
        {event.outcomes.slice(0, MAX_OUTCOME_ROWS).map((o, i) => (
          <li key={`${o.label}-${i}`} className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="min-w-0 truncate text-gray-300">{o.label}</span>
              <span className="shrink-0 font-semibold tabular-nums text-white">
                {formatPercent(o.yes)}
              </span>
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
              <div
                className="h-full rounded-full bg-white/40"
                style={{ width: `${Math.max(0, Math.min(100, o.yes * 100))}%` }}
              />
            </div>
          </li>
        ))}
      </ul>

      <span className="mt-auto pt-1 text-xs text-gray-500">
        {source} · {footerStat(event)}
      </span>
    </a>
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
    <section aria-labelledby="deprize-external-markets-heading" className="flex flex-col gap-3">
      <div ref={headerRef} className="flex flex-col gap-1">
        <h2 id="deprize-external-markets-heading" className="text-lg font-semibold text-white">
          External Markets
        </h2>
        <p className="text-xs text-gray-500">
          Live space odds from {sources}. Cards open the source site; MoonDAO doesn&apos;t operate
          these markets.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
        {events.map((event, i) => (
          <ExternalMarketCard key={event.id} event={event} position={i + 1} />
        ))}
      </div>
    </section>
  )
}
