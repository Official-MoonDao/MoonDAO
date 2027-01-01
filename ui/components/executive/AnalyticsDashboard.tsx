import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { AnalyticsReport, RangeKey } from '@/lib/analytics/ga4DataApi'
import styles from '@/components/admin/Admin.module.css'
import Segmented from '@/components/directory/Segmented'
import home from '@/components/home/citizen/CitizenHome.module.css'
import form from '@/components/layout/Form.module.css'
import table from '@/components/layout/Table.module.css'

type ApiResponse =
  | { configured: false; missing: string[] }
  | { configured: true; report: AnalyticsReport }

const RANGES: { value: RangeKey; label: string }[] = [
  { value: '7d', label: '7 days' },
  { value: '28d', label: '28 days' },
  { value: '90d', label: '90 days' },
]

const num = (n: number) => Math.round(n).toLocaleString('en-US')
const compact = (n: number) =>
  n >= 10_000 ? Intl.NumberFormat('en-US', { notation: 'compact' }).format(n) : num(n)
const people = (n: number) => `${num(n)} ${Math.round(n) === 1 ? 'person' : 'people'}`
const pct = (n: number) => `${(n * 100).toFixed(1)}%`
const usd = (n: number) =>
  n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const duration = (sec: number) => {
  const whole = Math.round(sec)
  const m = Math.floor(whole / 60)
  const s = whole % 60
  return m > 0 ? `${m}m ${s}s` : `${s}s`
}
const shortDate = (yyyymmdd: string) =>
  new Date(
    Number(yyyymmdd.slice(0, 4)),
    Number(yyyymmdd.slice(4, 6)) - 1,
    Number(yyyymmdd.slice(6, 8))
  ).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

function change(current: number, previous: number): number | null {
  if (!previous) return current ? null : 0
  return (current - previous) / previous
}

/** How far a figure moved, in words a screen reader gets too. */
function Change({
  value,
  lowerIsBetter = false,
}: {
  value: number | null
  lowerIsBetter?: boolean
}) {
  if (value === null) return <span className={table.quiet}>New</span>
  const percent = (value * 100).toFixed(0)
  if (Math.abs(value) < 0.005) return <span className={table.quiet}>No change</span>
  const up = value >= 0
  return (
    <span className={up !== lowerIsBetter ? styles.good : styles.bad}>
      {up ? 'Up' : 'Down'} {percent.replace('-', '')}%
    </span>
  )
}

function Figure({
  label,
  value,
  delta,
  help,
}: {
  label: string
  value: string
  delta: number | null
  help: string
}) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className={styles.figure}>
        {value}
        <small>
          <Change value={delta} />
        </small>
      </dd>
      <dd>{help}</dd>
    </div>
  )
}

function BarList({
  title,
  subtitle,
  rows,
  valueLabel,
  format = num,
}: {
  title: string
  subtitle?: string
  rows: { name: string; value: number; note?: string }[]
  valueLabel: string
  format?: (n: number) => string
}) {
  const max = Math.max(...rows.map((r) => r.value), 1)
  const total = rows.reduce((sum, r) => sum + r.value, 0) || 1
  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>{title}</h2>
      <p className={styles.note}>
        {subtitle && `${subtitle}. `}
        {valueLabel}, and the share of this list.
      </p>
      {rows.length === 0 && <p className={styles.note}>Nothing was recorded in this period.</p>}
      <ul className={styles.bars} hidden={rows.length === 0}>
        {rows.map((r) => (
          <li key={r.name}>
            <div className={styles.barHead}>
              <span>{r.name || '(not set)'}</span>
              <span>
                {format(r.value)}
                <small>{pct(r.value / total)}</small>
              </span>
            </div>
            {r.note && <p className={styles.barNote}>{r.note}</p>}
            <div className={styles.track} aria-hidden>
              <span style={{ width: `${(r.value / max) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Funnel({ report }: { report: AnalyticsReport }) {
  const byName = Object.fromEntries(report.events.map((e) => [e.name, e]))
  // Named as in "Key actions" beside it, where the same events are listed.
  const steps = [
    { label: 'Clicked a Join button', users: byName.join_cta_click?.users ?? 0 },
    { label: 'Started checkout', users: byName.begin_checkout?.users ?? 0 },
    { label: 'Opened citizen sign-up', users: byName.citizen_signup_profile_step?.users ?? 0 },
    { label: 'Saw the passport and price', users: byName.citizen_signup_review_step?.users ?? 0 },
    { label: 'Clicked mint', users: byName.citizen_signup_mint_clicked?.users ?? 0 },
    { label: 'Mint sent', users: byName.citizen_signup_mint_submitted?.users ?? 0 },
    { label: 'Completed purchase', users: byName.purchase?.users ?? 0 },
  ]
  // A later step can outnumber the one before it (checkout can start
  // without the tracked Join click), so scale to the largest step.
  const scale = Math.max(...steps.map((step) => step.users), 1)
  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>Steps to joining</h2>
      <p className={styles.note}>
        People at each step of becoming a Citizen, and how many that is of the step before. The
        first two steps and the purchase also count Teams.
      </p>
      <ol className={styles.bars}>
        {steps.map((step, i) => {
          const prev = i === 0 ? null : steps[i - 1].users
          return (
            <li key={step.label}>
              <div className={styles.barHead}>
                <span>
                  {i + 1}. {step.label}
                </span>
                <span>
                  {num(step.users)}
                  {prev !== null && prev > 0 && <small>{pct(step.users / prev)}</small>}
                </span>
              </div>
              <div className={styles.track} data-tone="sun" aria-hidden>
                <span style={{ width: `${(step.users / scale) * 100}%` }} />
              </div>
            </li>
          )
        })}
      </ol>
      {report.summary.current.totalRevenue > 0 && (
        <p className={styles.note}>
          Revenue reported to Google Analytics:{' '}
          <strong>{usd(report.summary.current.totalRevenue)}</strong>
        </p>
      )}
    </section>
  )
}

function buildInsights(report: AnalyticsReport): string[] {
  const { current, previous } = report.summary
  const period = `the previous ${report.days} days`
  const lines: string[] = []

  const userChange = change(current.activeUsers, previous.activeUsers)
  if (userChange !== null) {
    lines.push(
      `${people(current.activeUsers)} visited, ${
        Math.abs(userChange) < 0.005
          ? 'about the same as'
          : `${Math.abs(userChange * 100).toFixed(0)}% ${userChange > 0 ? 'more' : 'fewer'} than`
      } ${period}.`
    )
  }
  if (current.activeUsers > 0) {
    lines.push(`${pct(current.newUsers / current.activeUsers)} of visitors were new to the site.`)
  }

  const channelTotal = report.channels.reduce((s, c) => s + c.sessions, 0)
  const topChannel = report.channels[0]
  if (topChannel && channelTotal) {
    lines.push(
      `Most visits came from ${topChannel.name} (${pct(
        topChannel.sessions / channelTotal
      )} of visits).`
    )
  }

  const topPage = report.pages[0]
  if (topPage) {
    const page = topPage.path === '/' ? 'the homepage' : topPage.path
    lines.push(`The most viewed page was ${page} with ${num(topPage.views)} views.`)
  }

  const purchases = report.events.find((e) => e.name === 'purchase')
  const joins = report.events.find((e) => e.name === 'join_cta_click')
  if (purchases && joins && joins.users > 0) {
    lines.push(
      `${people(purchases.users)} made a purchase, ${pct(
        purchases.users / joins.users
      )} of the ${num(joins.users)} who clicked Join.`
    )
  }

  const mobile = report.devices.find((d) => d.name === 'mobile')
  const deviceTotal = report.devices.reduce((s, d) => s + d.users, 0)
  if (mobile && deviceTotal)
    lines.push(`${pct(mobile.users / deviceTotal)} of visitors were on a phone.`)

  return lines
}

function SetupNotice({ missing }: { missing: string[] }) {
  return (
    <div className={styles.message}>
      <h2 className={home.title}>Google Analytics isn’t connected yet</h2>
      <p className={styles.note}>
        Add these environment variables to the deployment, then redeploy.
      </p>
      <ul className={styles.points}>
        {missing.map((m) => (
          <li key={m}>
            <code>{m}</code>
          </li>
        ))}
      </ul>
    </div>
  )
}

const AXIS_TEXT = { fill: 'var(--muted)', fontSize: 14 }
const SERIES = {
  users: { name: 'Visitors', color: 'var(--sun)' },
  sessions: { name: 'Visits', color: 'var(--ink)' },
}

function Traffic({ report }: { report: AnalyticsReport }) {
  const data = report.daily.map((d) => ({ ...d, label: shortDate(d.date) }))
  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>Traffic over time</h2>
      <p className={styles.note}>Visitors and visits each day.</p>
      <div className={styles.legend} aria-hidden>
        {Object.values(SERIES).map(({ name, color }) => (
          <span key={name} style={{ ['--key' as string]: color }}>
            {name}
          </span>
        ))}
      </div>
      <div className={styles.chart}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="var(--rule)" strokeOpacity={0.6} vertical={false} />
            <XAxis
              dataKey="label"
              tick={AXIS_TEXT}
              tickMargin={8}
              tickLine={false}
              axisLine={{ stroke: 'var(--rule)' }}
              minTickGap={24}
            />
            <YAxis
              tick={AXIS_TEXT}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
              width={48}
            />
            <Tooltip
              cursor={{ stroke: 'var(--muted)' }}
              isAnimationActive={false}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <div className={styles.tip}>
                    <strong>{label}</strong>
                    <span>Visitors: {num(payload[0].payload.users)}</span>
                    <span>Visits: {num(payload[0].payload.sessions)}</span>
                  </div>
                ) : null
              }
            />
            <Area
              type="monotone"
              dataKey="sessions"
              name={SERIES.sessions.name}
              stroke={SERIES.sessions.color}
              strokeWidth={2}
              fill={SERIES.sessions.color}
              fillOpacity={0.08}
              isAnimationActive={false}
            />
            <Area
              type="monotone"
              dataKey="users"
              name={SERIES.users.name}
              stroke={SERIES.users.color}
              strokeWidth={2}
              fill={SERIES.users.color}
              fillOpacity={0.2}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}

function KeyActions({ report }: { report: AnalyticsReport }) {
  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>Key actions</h2>
      <p className={styles.note}>
        How often each one happened, and the change from the {report.days} days before.
      </p>
      <div className={table.scroll} role="region" aria-label="Key actions" tabIndex={0}>
        <table className={table.table}>
          <thead>
            <tr>
              <th scope="col">Action</th>
              <th scope="col" className={table.number}>
                Times
              </th>
              <th scope="col" className={table.number}>
                Change
              </th>
            </tr>
          </thead>
          <tbody>
            {report.events.map((e) => (
              <tr key={e.name}>
                <th scope="row">
                  {e.label}
                  <small>{e.description}</small>
                </th>
                <td className={table.number}>{num(e.count)}</td>
                <td className={table.number}>
                  <Change
                    value={change(e.count, e.previousCount)}
                    lowerIsBetter={e.name === 'mint_error'}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export default function AnalyticsDashboard() {
  const [range, setRange] = useState<RangeKey>('28d')
  const [data, setData] = useState<ApiResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const fetchIdRef = useRef(0)

  const load = useCallback(async (selected: RangeKey, fresh = false) => {
    const fetchId = ++fetchIdRef.current
    setIsLoading(true)
    setError(null)
    try {
      const res = await fetch(
        `/api/operator/analytics?range=${selected}${fresh ? '&fresh=1' : ''}`,
        { credentials: 'include' }
      )
      // A gateway timeout answers with a web page, not JSON.
      const json = await res.json().catch(() => null)
      if (fetchId !== fetchIdRef.current) return
      if (!res.ok || !json) throw new Error(json?.error || `The request failed (${res.status}).`)
      setData(json)
    } catch (err: any) {
      if (fetchId !== fetchIdRef.current) return
      setError(err?.message || 'The request failed.')
    } finally {
      if (fetchId === fetchIdRef.current) setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    load(range)
    return () => {
      fetchIdRef.current += 1
    }
  }, [load, range])

  if (isLoading && !data) {
    return (
      <p className={styles.message} role="status">
        Loading the figures from Google Analytics…
      </p>
    )
  }

  if (error && !data) {
    return (
      <div className={styles.message} role="alert">
        <h2 className={home.title}>The figures didn’t load</h2>
        <p className={styles.note}>{error}</p>
        <button type="button" className={home.ghost} onClick={() => load(range)}>
          Try again
        </button>
      </div>
    )
  }

  if (!data) return null
  if (!data.configured) return <SetupNotice missing={data.missing} />

  const { report } = data
  const { current, previous } = report.summary
  const insights = buildInsights(report)

  return (
    <div>
      <div className={styles.bar}>
        <Segmented label="Days shown" options={RANGES} value={range} onChange={setRange} />
        <div className={styles.live}>
          {report.realtimeActiveUsers !== null && (
            <span>
              <strong>{num(report.realtimeActiveUsers)}</strong> on the site now
            </span>
          )}
          <button
            type="button"
            className={form.small}
            onClick={() => load(range, true)}
            disabled={isLoading}
          >
            {isLoading ? 'Loading…' : 'Refresh'}
          </button>
        </div>
      </div>

      {error && (
        <div className={styles.notices}>
          <div className={form.notice} data-tone="bad" role="alert">
            <p>
              <strong>That didn’t load.</strong> These are still the figures for the last{' '}
              {report.days} days. {error}
            </p>
          </div>
        </div>
      )}

      <div className={styles.report} aria-busy={isLoading}>
        <section className={styles.section}>
          <h2 className={styles.heading}>The last {report.days} days</h2>
          <p className={styles.note}>Changes are against the {report.days} days before.</p>
          <dl className={styles.figures}>
            <Figure
              label="Visitors"
              value={compact(current.activeUsers)}
              delta={change(current.activeUsers, previous.activeUsers)}
              help="People who used the site, each counted once"
            />
            <Figure
              label="New visitors"
              value={compact(current.newUsers)}
              delta={change(current.newUsers, previous.newUsers)}
              help="On the site for the first time"
            />
            <Figure
              label="Visits"
              value={compact(current.sessions)}
              delta={change(current.sessions, previous.sessions)}
              help="One person can visit many times"
            />
            <Figure
              label="Page views"
              value={compact(current.screenPageViews)}
              delta={change(current.screenPageViews, previous.screenPageViews)}
              help={`${(current.screenPageViews / Math.max(current.sessions, 1)).toFixed(
                1
              )} pages per visit`}
            />
            <Figure
              label="Engaged visits"
              value={pct(current.engagementRate)}
              delta={change(current.engagementRate, previous.engagementRate)}
              help="Stayed 10 seconds, saw 2 pages or took an action"
            />
            <Figure
              label="Average visit"
              value={duration(current.averageSessionDuration)}
              delta={change(current.averageSessionDuration, previous.averageSessionDuration)}
              help="Time on the site per visit"
            />
          </dl>
        </section>

        {insights.length > 0 && (
          <section className={styles.section}>
            <h2 className={styles.heading}>In short</h2>
            <ul className={styles.points}>
              {insights.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        )}

        <Traffic report={report} />

        <div className={styles.pair}>
          <Funnel report={report} />
          <KeyActions report={report} />
        </div>

        <div className={styles.pair}>
          <BarList
            title="How people find us"
            subtitle="Organic Search is Google, Direct is typed addresses or bookmarks, Referral is links from other sites"
            valueLabel="Visits"
            rows={report.channels.map((c) => ({
              name: c.name,
              value: c.sessions,
              note: `${pct(c.engagementRate)} engaged`,
            }))}
          />
          <BarList
            title="Top sources"
            subtitle="The site or campaign that sent each visit"
            valueLabel="Visits"
            rows={report.sources.map((s) => ({ name: s.name, value: s.sessions }))}
          />
        </div>

        <div className={styles.pair}>
          <BarList
            title="Most viewed pages"
            valueLabel="Views"
            rows={report.pages.map((p) => ({
              name: p.path,
              value: p.views,
              note: `${num(p.users)} visitors, ${duration(p.avgEngagementSec)} each on average`,
            }))}
          />
          <BarList
            title="Where visits start"
            subtitle="The first page people land on"
            valueLabel="Visits"
            rows={report.landingPages.map((p) => ({
              name: p.path,
              value: p.sessions,
              note: `${pct(p.engagementRate)} engaged, ${num(p.keyEvents)} key actions`,
            }))}
          />
        </div>

        <div className={styles.pair}>
          <BarList
            title="Top countries"
            valueLabel="Visitors"
            rows={report.countries.map((c) => ({ name: c.name, value: c.users }))}
          />
          <BarList
            title="Devices"
            valueLabel="Visitors"
            rows={report.devices.map((d) => ({
              name: d.name.charAt(0).toUpperCase() + d.name.slice(1),
              value: d.users,
            }))}
          />
        </div>

        <p className={`${styles.section} ${styles.note}`}>
          From Google Analytics 4, read{' '}
          {new Date(report.generatedAt).toLocaleString('en-US', {
            dateStyle: 'medium',
            timeStyle: 'short',
          })}
          . Figures can be up to 10 minutes old. Visitors who decline analytics cookies aren’t
          counted.
        </p>
      </div>
    </div>
  )
}
