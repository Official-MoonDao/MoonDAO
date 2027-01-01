import { ArrowPathIcon } from '@heroicons/react/24/outline'
import { DEPLOYED_ORIGIN } from 'const/config'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useState } from 'react'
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
import { LoadingSpinner } from '@/components/layout/LoadingSpinner'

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

const PANEL = 'rounded-xl border border-white/10 bg-black/20 p-5'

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
    <div className="mt-4">
      <label htmlFor={id} className="text-sm text-gray-300">
        Draft message. Edit it, then send it yourself.
      </label>
      <textarea
        id={id}
        value={text}
        rows={9}
        onChange={(event) => {
          setText(event.target.value)
          setCopied(null)
        }}
        className="mt-2 w-full rounded-lg border border-white/15 bg-black/40 p-3 text-sm leading-relaxed text-white"
      />
      <div className="mt-2 flex items-center gap-3">
        <button
          type="button"
          onClick={() =>
            navigator.clipboard.writeText(text).then(
              () => setCopied('yes'),
              () => setCopied('failed')
            )
          }
          className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-[#070b34] hover:bg-slate-200"
        >
          Copy message
        </button>
        <span role="status" className="text-sm text-gray-300">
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
      ? 'Price unread'
      : row.yearEth === 0
      ? 'Renews free'
      : `${money(row.yearEth, ethUsd)} a year`

  return (
    <li className="py-4" data-testid={`renewal-${row.kind}-${row.tokenId}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <p className="break-words font-semibold text-white">
            {row.name || `#${row.tokenId}`}
            {row.freeMonth && (
              <span className="ml-2 text-xs font-normal text-gray-400">free month</span>
            )}
            {row.isPrivate && (
              <span className="ml-2 text-xs font-normal text-gray-400">private profile</span>
            )}
          </p>
          <p className="text-sm text-gray-300">
            {formatRenewalDate(row.expiresAt)}, {expiryPhrase(row.daysLeft)}. {worth}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          {links.map(({ label, href }) => (
            <a
              key={label}
              href={href}
              target="_blank"
              rel="noreferrer noopener"
              className="text-blue-300 underline hover:text-blue-200"
            >
              {label}
            </a>
          ))}
          <Link
            href={renewalPath(row.kind, row.tokenId)}
            className="text-blue-300 underline hover:text-blue-200"
          >
            Renewal page
          </Link>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
            className="rounded-lg border border-white/20 px-3 py-1.5 text-white hover:bg-white/10"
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
export function RenewalsReportView({ report }: { report: RenewalsReport }) {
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

  return (
    <div className="flex flex-col gap-6">
      <div className={PANEL}>
        <p className="text-sm text-gray-300">
          If everyone due in the next 90 days, or expired in the last 30, extends for a year
        </p>
        <p
          className="mt-1 font-heading text-4xl font-semibold text-white"
          data-testid="renewals-value"
        >
          {money(reachable, ethUsd)}
        </p>
        <p className="mt-1 text-sm text-gray-400">
          {trimEth(reachable)} ETH to the treasury at today’s prices.
          {partial && ' Part of the list could not be read, so this is too low.'}
        </p>
      </div>

      <div className="flex gap-2" role="group" aria-label="Membership type">
        {(['team', 'citizen'] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={kind === value}
            onClick={() => {
              setKind(value)
              setStage('todo')
            }}
            className={`rounded-full px-5 py-2 text-sm font-semibold ${
              kind === value
                ? 'bg-white text-[#070b34]'
                : 'border border-white/20 text-white hover:bg-white/10'
            }`}
          >
            {value === 'team' ? 'Teams' : 'Citizens'}
          </button>
        ))}
      </div>

      {!section ? (
        <div className="rounded-xl border border-rose-400/30 bg-rose-900/20 p-5 text-rose-200">
          This list could not be read. Refresh to try again.
        </div>
      ) : (
        <>
          {(section.warnings.length > 0 ||
            section.unreadCount > 0 ||
            section.noTermCount > 0 ||
            section.unpricedCount > 0) && (
            <ul className="list-inside list-disc rounded-xl border border-amber-400/30 bg-amber-900/20 p-4 text-sm text-amber-100">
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
          )}

          {section.clusters.length > 0 && (
            <div className="rounded-xl border border-amber-400/30 bg-amber-900/20 p-4 text-sm text-amber-100">
              {section.clusters.map((cluster) => (
                <p key={cluster.date}>
                  {cluster.count} fall due on {cluster.date}, worth {money(cluster.eth, ethUsd)}.
                </p>
              ))}
            </div>
          )}

          <table className={`${PANEL} w-full border-separate border-spacing-y-1 text-left text-sm`}>
            <thead className="text-gray-400">
              <tr>
                <th className="font-normal">When</th>
                <th className="text-right font-normal">Members</th>
                <th className="text-right font-normal">Paying</th>
                <th className="text-right font-normal">Worth a year</th>
              </tr>
            </thead>
            <tbody>
              {RENEWAL_PIPELINE_STAGES.map((key) => {
                const total = section.totals.find((item) => item.stage === key)
                return (
                  <tr key={key} className="text-white">
                    <td>
                      <button
                        type="button"
                        aria-pressed={stage === key}
                        onClick={() => setStage(stage === key ? 'todo' : key)}
                        className={`text-left underline decoration-white/30 underline-offset-4 hover:decoration-white ${
                          stage === key ? 'font-semibold text-moon-gold' : ''
                        }`}
                      >
                        {STAGE_LABELS[key]}
                      </button>
                    </td>
                    <td className="text-right tabular-nums">{total?.count ?? 0}</td>
                    <td className="text-right tabular-nums">{total?.payingCount ?? 0}</td>
                    <td className="text-right tabular-nums">{money(total?.eth ?? 0, ethUsd)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>

          <div className={PANEL}>
            <h2 className="font-heading font-semibold text-white">
              {stage === 'todo' ? 'To contact now' : STAGE_LABELS[stage]}
            </h2>
            {rows.length === 0 ? (
              <p className="mt-3 text-sm text-gray-300">Nobody here right now.</p>
            ) : (
              <ul className="mt-2 divide-y divide-white/10">
                {rows.map((row) => (
                  <RenewalItem key={`${row.kind}-${row.tokenId}`} row={row} ethUsd={ethUsd} />
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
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

  return (
    <div className="flex flex-col gap-4">
      {report && (
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="flex items-center gap-2 self-end text-sm text-gray-300 hover:text-white disabled:opacity-50"
        >
          <ArrowPathIcon className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      )}
      {error && (
        <div className="rounded-xl border border-rose-400/30 bg-rose-900/20 p-5 text-rose-200">
          <p>{error}</p>
          <button type="button" onClick={load} className="mt-3 underline">
            Try again
          </button>
        </div>
      )}
      {!report && loading && (
        <div className={`${PANEL} flex items-center justify-center gap-3 text-gray-300`}>
          <LoadingSpinner />
          <span className="text-sm">Reading memberships…</span>
        </div>
      )}
      {report && <RenewalsReportView report={report} />}
    </div>
  )
}
