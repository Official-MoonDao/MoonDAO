import Link from 'next/link'
import { useRouter } from 'next/router'
import { ReactNode, useState } from 'react'
import useSWR from 'swr'
import type { Quarter } from '@/lib/project/projectListing'
import { formatNumber } from '@/lib/project/voteAmounts'
import { auditQuarters, quarterLabel, readQuarter } from '@/lib/project/voteAudits'
import fetcher from '@/lib/swr/fetcher'
import directory from '@/components/directory/Directory.module.css'
import DirectoryEmpty from '@/components/directory/DirectoryEmpty'
import DirectorySelect from '@/components/directory/DirectorySelect'
import DirectoryShell from '@/components/directory/DirectoryShell'
import home from '@/components/home/citizen/CitizenHome.module.css'
import Head from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import styles from './ProjectVote.module.css'

/** The quarter is in the address, so an audit can be linked to. */
export function useVoteAudit<T>(endpoint: string, fallback: Quarter) {
  const router = useRouter()
  const cycle = router.isReady ? readQuarter(router.query, fallback) : fallback
  const { data, error, mutate, isValidating } = useSWR<T>(
    router.isReady ? `${endpoint}?quarter=${cycle.quarter}&year=${cycle.year}` : null,
    fetcher,
    { revalidateOnFocus: false, dedupingInterval: 60_000, errorRetryCount: 1 }
  )

  return {
    cycle,
    data,
    loading: !data && (!error || isValidating),
    failed: Boolean(error) && !data,
    retry: () => void mutate(),
  }
}

type VoteAuditPageProps = {
  id: string
  title: string
  description: string
  intro: string
  cycle: Quarter
  oldest: Quarter
  newest: Quarter
  /** The audit of the other vote that quarter, when there is one. */
  other?: { label: string; href: string }
  loading: boolean
  failed: boolean
  retry: () => void
  /** Stands in for the audit when there is nothing to show. */
  message?: string
  messageId?: string
  /** How the votes are counted, one short paragraph per step. */
  steps: ReactNode[]
  children?: ReactNode
}

export function VoteAuditPage({
  id,
  title,
  description,
  intro,
  cycle,
  oldest,
  newest,
  other,
  loading,
  failed,
  retry,
  message,
  messageId,
  steps,
  children,
}: VoteAuditPageProps) {
  const router = useRouter()
  const quarters = auditQuarters(oldest, newest, cycle)
  const before = quarters[quarters.findIndex((q) => quarterLabel(q) === quarterLabel(cycle)) + 1]
  const open = ({ quarter, year }: Quarter) =>
    router.push({ pathname: router.pathname, query: { quarter, year } }, undefined, {
      shallow: true,
    })

  return (
    <section id={id}>
      <Head title={title} description={description} />
      <DirectoryShell
        title={title}
        intro={intro}
        artwork="/assets/home-print/control-land.webp"
        focus="50% 40%"
      >
        <div className={directory.controls}>
          <DirectorySelect
            label="Quarter"
            value={quarterLabel(cycle)}
            onChange={(value) => {
              const next = quarters.find((option) => quarterLabel(option) === value)
              if (next) open(next)
            }}
            options={quarters.map(quarterLabel).map((label) => ({ value: label, label }))}
          />
          <p className={styles.elsewhere}>
            {other && (
              <Link href={other.href} className={styles.read}>
                {other.label}
              </Link>
            )}
            <Link href="/projects" className={styles.read}>
              All projects
            </Link>
          </p>
        </div>

        {loading ? (
          <p className={styles.loading} role="status">
            Adding up the votes…
          </p>
        ) : failed ? (
          <DirectoryEmpty
            message="The votes didn't load."
            action={{ label: 'Try again', onClick: retry }}
          />
        ) : message ? (
          <div id={messageId}>
            <DirectoryEmpty
              message={message}
              action={
                before && { label: `See ${quarterLabel(before)}`, onClick: () => open(before) }
              }
            />
          </div>
        ) : (
          children
        )}

        <section className={styles.how}>
          <h2 className={home.title}>How votes are counted</h2>
          <ul>
            {steps.map((step, index) => (
              <li key={index}>{step}</li>
            ))}
          </ul>
        </section>
      </DirectoryShell>
      <NoticeFooter isFullwidth />
    </section>
  )
}

export function Address({ address }: { address: string }) {
  return (
    <a href={`https://arbiscan.io/address/${address}`} target="_blank" rel="noopener noreferrer">
      {`${address.slice(0, 6)}…${address.slice(-4)}`}
    </a>
  )
}

type VoteTableProps = {
  label: string
  /** The first column is who voted. */
  columns: [string, ...string[]]
  rows: { address: string; tag?: string; cells: string[] }[]
}

/** One line per voter. On a phone each line becomes a small block with its own labels. */
export function VoteTable({ label, columns, rows }: VoteTableProps) {
  return (
    <table className={styles.votes} role="table" aria-label={label}>
      <thead role="rowgroup">
        <tr role="row">
          {columns.map((column) => (
            <th key={column} role="columnheader" scope="col">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {rows.map(({ address, tag, cells }) => (
          <tr key={address} role="row">
            <td role="cell">
              <Address address={address} />
              {tag && <span className={styles.tag}>{tag}</span>}
            </td>
            {cells.map((cell, index) => (
              <td key={columns[index + 1]} role="cell" data-label={columns[index + 1]}>
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export type Support = {
  address: string
  tag?: string
  power: number
  /** What they gave this project, in percent. Null when they left it out. */
  gave: number | null
  counted: number
}

type ProjectVotesProps = {
  name: string
  support: Support[]
  /** All the voting power the project's votes are divided by. */
  totalPower: number
  totalLabel: string
  /** The published result, in percent. */
  percentage: number
  links: ReactNode
}

/** Who voted for a project, and the sum that leads to its result. */
export function ProjectVotes({
  name,
  support,
  totalPower,
  totalLabel,
  percentage,
  links,
}: ProjectVotesProps) {
  const votes = support.map((voter) => ({ ...voter, adds: (voter.counted / 100) * voter.power }))
  const sum = votes.reduce((total, { adds }) => total + adds, 0)
  const share = totalPower > 0 ? (sum / totalPower) * 100 : 0
  // The published shares are scaled so that all projects add up to 100%.
  const scaled = Math.abs(share - percentage) > 0.01

  return (
    <div className={styles.opened}>
      <p className={styles.openedLinks}>{links}</p>
      {votes.length === 0 ? (
        <p>Nobody&apos;s vote counted for this project.</p>
      ) : (
        <>
          <VoteTable
            label={`Votes for ${name}`}
            columns={['Voter', 'Power', 'Gave', 'Counted', 'Adds']}
            rows={votes.map(({ address, tag, power, gave, counted, adds }) => ({
              address,
              tag,
              cells: [
                formatNumber(power, 1),
                gave == null ? 'None' : `${formatNumber(gave, 1)}%`,
                `${formatNumber(counted, 2)}%`,
                formatNumber(adds, 1),
              ],
            }))}
          />
          <p className={styles.sum}>
            {`That adds up to ${formatNumber(sum, 2)}. Divided by ${formatNumber(
              totalPower,
              2
            )}, ${totalLabel}, it gives `}
            <b>{`${formatNumber(share, 2)}%`}</b>
            {scaled
              ? `. Scaled so that all projects add up to 100%, that's ${formatNumber(
                  percentage,
                  2
                )}%.`
              : '.'}
          </p>
        </>
      )}
    </div>
  )
}

const VOTERS_SHOWN = 20

/** Everyone who voted, behind a button when there are many. */
export function AllVoters({
  columns,
  rows,
}: {
  columns: VoteTableProps['columns']
  rows: VoteTableProps['rows']
}) {
  const [all, setAll] = useState(false)
  const shown = all ? rows : rows.slice(0, VOTERS_SHOWN)

  return (
    <section className={styles.voters}>
      <h2 className={home.title}>Everyone who voted</h2>
      <VoteTable label="Everyone who voted" columns={columns} rows={shown} />
      {shown.length < rows.length && (
        <button type="button" className={home.ghost} onClick={() => setAll(true)}>
          {`Show all ${rows.length} voters`}
        </button>
      )}
    </section>
  )
}
