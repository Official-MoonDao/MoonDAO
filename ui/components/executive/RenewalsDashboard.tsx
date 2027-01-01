import { DEPLOYED_ORIGIN } from 'const/config'
import Link from 'next/link'
import { ReactNode, useCallback, useEffect, useMemo, useState } from 'react'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import {
  RENEWAL_PIPELINE_STAGES,
  STAGE_LABELS,
  expiryPhrase,
  formatRenewalDate,
  outreachDraft,
  renewalPath,
  trimEth,
  type ExpiryCluster,
  type MembershipKind,
  type PipelineRow,
  type RenewalPipeline,
  type RenewalPipelineStage,
} from '@/lib/subscription/renewalPipeline'
import { addHttpsIfMissing } from '@/lib/utils/strings'
import admin from '@/components/admin/Admin.module.css'
import Segmented from '@/components/directory/Segmented'
import home from '@/components/home/citizen/CitizenHome.module.css'
import form from '@/components/layout/Form.module.css'
import table from '@/components/layout/Table.module.css'
import styles from './Renewals.module.css'

export type RenewalRow = PipelineRow & { website?: string; communications?: string }

export type RenewalSection = Omit<RenewalPipeline, 'rows'> & {
  rows: RenewalRow[]
  clusters: ExpiryCluster[]
  warnings: string[]
}

export type RenewalsReport = {
  asOf: number
  ethUsd: number | null
  teams: RenewalSection | null
  citizens: RenewalSection | null
}

const KINDS: { value: MembershipKind; label: string }[] = [
  { value: 'team', label: 'Teams' },
  { value: 'citizen', label: 'Citizens' },
]

function money(eth: number, ethUsd: number | null): string {
  return ethUsd ? `$${Math.round(eth * ethUsd).toLocaleString('en-US')}` : `${trimEth(eth)} ETH`
}

/** Public contact links a Team put on its own profile. Only http(s) is linked. */
function contactLinks(row: RenewalRow): { label: string; href: string }[] {
  return [
    { label: 'Website', value: row.website },
    { label: 'Chat', value: row.communications },
  ].flatMap(({ label, value }) => {
    if (!value) return []
    try {
      const url = new URL(addHttpsIfMissing(value))
      return url.protocol === 'https:' || url.protocol === 'http:'
        ? [{ label, href: url.toString() }]
        : []
    } catch {
      return []
    }
  })
}

function MessageEditor({ row }: { row: RenewalRow }) {
  const [text, setText] = useState(() =>
    outreachDraft(row, `${DEPLOYED_ORIGIN}${renewalPath(row.kind, row.tokenId)}`)
  )
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null)
  const id = `draft-${row.kind}-${row.tokenId}`

  return (
    <div className={styles.draft}>
      <label htmlFor={id} className={form.label}>
        Draft message
      </label>
      <textarea
        id={id}
        value={text}
        rows={9}
        onChange={(event) => {
          setText(event.target.value)
          setCopied(null)
        }}
        aria-describedby={`${id}-hint`}
        className={form.field}
      />
      <p id={`${id}-hint`} className={form.hint}>
        Edit it, then send it yourself.
      </p>
      <div className={styles.copy}>
        <button
          type="button"
          onClick={() =>
            navigator.clipboard.writeText(text).then(
              () => setCopied('yes'),
              () => setCopied('failed')
            )
          }
          className={form.small}
        >
          Copy message
        </button>
        <span role="status">
          {copied === 'yes' && 'Copied'}
          {copied === 'failed' && 'Could not copy. Select the text instead.'}
        </span>
      </div>
    </div>
  )
}

function RenewalItem({ row, ethUsd }: { row: RenewalRow; ethUsd: number | null }) {
  const [open, setOpen] = useState(false)
  const links = contactLinks(row)
  const worth =
    row.yearEth == null
      ? 'Price could not be read'
      : row.yearEth === 0
      ? 'Renews free'
      : `${money(row.yearEth, ethUsd)} a year`

  return (
    <li data-testid={`renewal-${row.kind}-${row.tokenId}`}>
      <div className={styles.head}>
        <div className={styles.who}>
          <p className={styles.name}>
            {row.name || `#${row.tokenId}`}
            {row.freeMonth && <small>Free month</small>}
            {row.isPrivate && <small>Private profile</small>}
          </p>
          <p className={styles.when}>
            {formatRenewalDate(row.expiresAt)}, {expiryPhrase(row.daysLeft)}. {worth}.
          </p>
        </div>
        <div className={styles.links}>
          {links.map(({ label, href }) => (
            <a
              key={label}
              href={href}
              target="_blank"
              rel="noreferrer noopener"
              className={admin.link}
            >
              {label}
            </a>
          ))}
          <Link href={renewalPath(row.kind, row.tokenId)} className={admin.link}>
            Renewal page
          </Link>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
            className={form.small}
          >
            {open ? 'Hide message' : 'Write message'}
          </button>
        </div>
      </div>
      {open && <MessageEditor row={row} />}
    </li>
  )
}

/** The report itself, separate from loading so it can be tested with fixed data. */
export function RenewalsReportView({
  report,
  refresh,
}: {
  report: RenewalsReport
  /** Sits beside the Teams and Citizens switch. */
  refresh?: ReactNode
}) {
  const [kind, setKind] = useState<MembershipKind>('team')
  const [stage, setStage] = useState<RenewalPipelineStage | 'todo'>('todo')
  const { ethUsd } = report
  const section = kind === 'team' ? report.teams : report.citizens

  const reachable = useMemo(
    () =>
      [report.teams, report.citizens].reduce(
        (sum, part) =>
          sum +
          (part?.totals ?? [])
            .filter((total) => total.stage !== 'active' && total.stage !== 'lapsed')
            .reduce((inner, total) => inner + total.eth, 0),
        0
      ),
    [report]
  )

  const rows = (section?.rows ?? []).filter((row) =>
    stage === 'todo' ? row.stage !== 'active' && row.stage !== 'lapsed' : row.stage === stage
  )
  const partial = !report.teams || !report.citizens
  const hasGaps =
    !!section &&
    (section.warnings.length > 0 ||
      section.unreadCount > 0 ||
      section.noTermCount > 0 ||
      section.unpricedCount > 0)

  return (
    <>
      <dl className={`${admin.figures} ${styles.worth}`}>
        <div>
          <dt>
            If everyone due in the next 90 days, or expired in the last 30, extends for a year
          </dt>
          <dd className={admin.figure}>
            <span data-testid="renewals-value">{money(reachable, ethUsd)}</span>
          </dd>
          <dd>
            {trimEth(reachable)} ETH to the treasury at today’s prices.
            {partial && ' Part of the list could not be read, so this is too low.'}
          </dd>
        </div>
      </dl>

      <div className={admin.bar}>
        <Segmented
          label="Membership type"
          options={KINDS}
          value={kind}
          onChange={(value) => {
            setKind(value)
            setStage('todo')
          }}
        />
        {refresh}
      </div>

      {!section ? (
        <p className={form.notice} data-tone="bad" role="alert">
          This list could not be read. Refresh to try again.
        </p>
      ) : (
        <>
          {(hasGaps || section.clusters.length > 0) && (
            <div className={admin.notices}>
              {hasGaps && (
                <div className={form.notice} data-tone="warn">
                  <ul className={admin.points}>
                    {section.unreadCount > 0 && (
                      <li>{section.unreadCount} left out because the expiry could not be read.</li>
                    )}
                    {section.noTermCount > 0 && (
                      <li>{section.noTermCount} left out because the membership was canceled.</li>
                    )}
                    {section.unpricedCount > 0 && (
                      <li>
                        {section.unpricedCount} counted as zero because the price could not be read.
                      </li>
                    )}
                    {section.warnings.map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                </div>
              )}
              {section.clusters.length > 0 && (
                <div className={form.notice}>
                  {section.clusters.map((cluster) => (
                    <p key={cluster.date}>
                      {cluster.count} fall due on{' '}
                      {formatRenewalDate(Date.parse(cluster.date) / 1000)}, worth{' '}
                      {money(cluster.eth, ethUsd)}.
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}

          <section className={admin.section}>
            <h2 className={admin.heading}>When they expire</h2>
            <p className={admin.note}>Choose a row to list the people in it.</p>
            <div className={table.scroll} role="region" aria-label="When they expire" tabIndex={0}>
              <table className={table.table}>
                <thead>
                  <tr>
                    <th scope="col">When</th>
                    <th scope="col" className={table.number}>
                      Members
                    </th>
                    <th scope="col" className={table.number}>
                      Paying
                    </th>
                    <th scope="col" className={table.number}>
                      Worth a year
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {RENEWAL_PIPELINE_STAGES.map((key) => {
                    const total = section.totals.find((item) => item.stage === key)
                    return (
                      <tr key={key}>
                        <th scope="row">
                          <button
                            type="button"
                            aria-pressed={stage === key}
                            onClick={() => setStage(stage === key ? 'todo' : key)}
                            className={styles.stage}
                          >
                            {STAGE_LABELS[key]}
                          </button>
                        </th>
                        <td className={table.number}>{total?.count ?? 0}</td>
                        <td className={table.number}>{total?.payingCount ?? 0}</td>
                        <td className={table.number}>{money(total?.eth ?? 0, ethUsd)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className={admin.section}>
            <h2 className={admin.heading}>
              {stage === 'todo' ? 'To contact now' : STAGE_LABELS[stage]}
            </h2>
            {rows.length === 0 ? (
              <p className={admin.note}>Nobody here right now.</p>
            ) : (
              <ul className={styles.list}>
                {rows.map((row) => (
                  <RenewalItem key={`${row.kind}-${row.tokenId}`} row={row} ethUsd={ethUsd} />
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </>
  )
}

export default function RenewalsDashboard() {
  const { getAccessToken } = usePrivyAccount()
  const [report, setReport] = useState<RenewalsReport | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const token = await getAccessToken().catch(() => null)
      const res = await fetch('/api/operator/renewals', {
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      })
      const body = await res.json()
      if (!res.ok) throw new Error(body?.error || `Request failed (${res.status})`)
      setReport(body)
    } catch (err: any) {
      setError(err?.message || 'Renewals could not be loaded.')
    } finally {
      setLoading(false)
    }
  }, [getAccessToken])

  useEffect(() => {
    load()
    // Load once. `getAccessToken` can change identity between renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!report && loading) {
    return (
      <p className={admin.message} role="status">
        Reading the memberships…
      </p>
    )
  }

  if (!report) {
    return (
      <div className={admin.message} role="alert">
        <h2 className={home.title}>The renewals didn’t load</h2>
        <p className={admin.note}>{error}</p>
        <button type="button" className={home.ghost} onClick={load}>
          Try again
        </button>
      </div>
    )
  }

  return (
    <>
      {error && (
        <div className={admin.notices}>
          <p className={form.notice} data-tone="bad" role="alert">
            These figures could not be refreshed, so they may be old. {error}
          </p>
        </div>
      )}
      <div className={admin.report} aria-busy={loading}>
        <RenewalsReportView
          report={report}
          refresh={
            <button type="button" className={form.small} onClick={load} disabled={loading}>
              {loading ? 'Loading…' : 'Refresh'}
            </button>
          }
        />
      </div>
    </>
  )
}
