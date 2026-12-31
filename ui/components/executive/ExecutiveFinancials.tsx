import type { BurnModel } from 'const/executiveFinance'
import { ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import styles from '@/components/admin/Admin.module.css'
import { AUMChart } from '@/components/dashboard/treasury/AUMChart'
import home from '@/components/home/citizen/CitizenHome.module.css'
import form from '@/components/layout/Form.module.css'
import table from '@/components/layout/Table.module.css'

type Stream = {
  label: string
  annualUSD: number
  txCount?: number
  available?: boolean
  cash?: boolean
  basis?: string
}

type UnattributedInflows = {
  totalUSD: number
  txCount: number
  topSources: { address: string; totalUSD: number; txCount: number }[]
  note: string
}

type Uncollected = {
  projectedUSD?: number
  projectedTreasuryUSD?: number
  projectedLiquidityUSD?: number
  raisedBaseUSD?: number
  receivableUSD: number
  contingentUSD: number
  treasuryUSD?: number
  liquidityUSD?: number
  lines: {
    label: string
    kind: 'receivable' | 'contingent'
    eth: number
    usd: number
    raisedETH?: number
    raisedUSD?: number
    pledgedUSD?: number
    treasuryUSD?: number
    liquidityUSD?: number
    estimated?: boolean
    detail: string
    available: boolean
  }[]
  missionsConsidered: number
  note: string
}

type RunwayScenario = {
  label?: string
  assetsUSD: number
  netMonthlyBurnUSD: number
  months: number | null
  exhaustionDate: string | null
}

type AssetClass = {
  label: string
  amount: number | null
  unit: string | null
  usd: number
}

type Wallet = {
  name: string
  address: string
  chain: string
  usd: number | null
}

type FinancialSummary = {
  meta: {
    calculatedAt: string
    ethPriceUSD: number
    basis: string
    warnings: string[]
  }
  assets: {
    liquidUSD: number
    defiLpUSD: number
    breakdown: AssetClass[]
    wallets: Wallet[]
    history: { timestamp: number; value: number }[]
  }
  revenue: {
    annualUSD: number
    monthlyUSD: number
    isMeasured: boolean
    coverageOfGrossBurn: number
    streams: Stream[]
    cashAnnualUSD: number
    accruedAnnualUSD?: number
    unattributedInflows?: UnattributedInflows
    uncollected?: Uncollected | null
    excluded?: { label: string; reason: string }[]
    methodology?: string
  }
  burn: BurnModel & {
    projectsBasis: {
      quarterlyBudgetUSD: number
      quarter: number
      year: number
      note: string
    }
  }
  runway: {
    primary: RunwayScenario
    scenarios: RunwayScenario[]
  }
}

function usd(value: number, opts: { decimals?: number } = {}) {
  return value.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: opts.decimals ?? 0,
    maximumFractionDigits: opts.decimals ?? 0,
  })
}

function months(value: number | null) {
  if (value === null) return 'Cash-flow positive'
  return `${value.toFixed(1)} months`
}

function shortAddr(address: string) {
  if (!address || address.length < 10) return address
  return `${address.slice(0, 6)}…${address.slice(-4)}`
}

const EXPLORER: Record<string, { label: string; address: (address: string) => string }> = {
  ethereum: { label: 'Etherscan', address: (a) => `https://etherscan.io/address/${a}` },
  arbitrum: { label: 'Arbiscan', address: (a) => `https://arbiscan.io/address/${a}` },
  polygon: { label: 'Polygonscan', address: (a) => `https://polygonscan.com/address/${a}` },
  base: { label: 'Basescan', address: (a) => `https://basescan.org/address/${a}` },
  optimism: { label: 'Optimism', address: (a) => `https://optimistic.etherscan.io/address/${a}` },
}

const SAFE_CHAIN: Record<string, string> = {
  ethereum: 'eth',
  arbitrum: 'arb1',
  polygon: 'matic',
  base: 'base',
  optimism: 'oeth',
}

function safeUrl(chain: string, address: string) {
  const prefix = SAFE_CHAIN[chain]
  if (!prefix) return null
  return `https://app.safe.global/home?safe=${prefix}:${address}`
}

function holdingLabel(row: AssetClass) {
  if (row.amount != null && row.unit) {
    return `${row.amount.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${row.unit}`
  }
  return row.label
}

const TONES = {
  neutral: undefined,
  positive: styles.good,
  caution: styles.warn,
  critical: styles.bad,
}

function Figure({
  label,
  value,
  sub,
  tone = 'neutral',
}: {
  label: string
  value: string
  sub?: string
  tone?: keyof typeof TONES
}) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className={styles.figure}>
        <span className={TONES[tone]}>{value}</span>
      </dd>
      {sub && <dd>{sub}</dd>}
    </div>
  )
}

function Row({
  label,
  value,
  note,
  share,
  tone,
  sum = false,
  muted = false,
}: {
  label: string
  value: string
  note?: string
  /** 0 to 1, drawn as a bar. */
  share?: number
  /** For a line that is not cash. */
  tone?: 'quiet'
  /** The line everything above it adds up to. */
  sum?: boolean
  muted?: boolean
}) {
  return (
    <li className={sum ? styles.sum : undefined}>
      <div className={styles.barHead}>
        <span>{label}</span>
        <span className={muted ? styles.off : undefined}>{value}</span>
      </div>
      {note && <p className={styles.barNote}>{note}</p>}
      {typeof share === 'number' && share > 0 && (
        <div className={styles.track} data-tone={tone} aria-hidden>
          <span style={{ width: `${Math.min(100, share * 100)}%` }} />
        </div>
      )}
    </li>
  )
}

function Section({
  title,
  note,
  children,
}: {
  title: string
  note?: ReactNode
  children: ReactNode
}) {
  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>{title}</h2>
      {note && <p className={styles.note}>{note}</p>}
      {children}
    </section>
  )
}

export default function ExecutiveFinancials() {
  const [data, setData] = useState<FinancialSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const fetchIdRef = useRef(0)

  const load = useCallback(async () => {
    const fetchId = ++fetchIdRef.current
    setIsLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/eb/financial-summary', { credentials: 'include' })
      // A gateway timeout answers with a web page, not JSON.
      const json = await res.json().catch(() => null)
      if (fetchId !== fetchIdRef.current) return
      if (!res.ok || !json) throw new Error(json?.error || `The request failed (${res.status}).`)
      setData(json)
    } catch (err: any) {
      if (fetchId !== fetchIdRef.current) return
      setError(err?.message || 'The request failed.')
    } finally {
      if (fetchId === fetchIdRef.current) {
        setIsLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    load()
    return () => {
      fetchIdRef.current += 1
    }
  }, [load])

  if (isLoading && !data) {
    return (
      <p className={styles.message} role="status">
        Reading the treasury’s wallets. This can take a minute…
      </p>
    )
  }

  if (error && !data) {
    return (
      <div className={styles.message} role="alert">
        <h2 className={home.title}>The financial overview didn’t load</h2>
        <p className={styles.note}>{error}</p>
        <button type="button" className={home.ghost} onClick={load}>
          Try again
        </button>
      </div>
    )
  }

  if (!data) return null

  const { assets, revenue, burn, runway, meta } = data
  const budget = burn.ebBudgetSource
  const primaryMonths = runway.primary.months
  const runwayTone =
    primaryMonths === null
      ? 'positive'
      : primaryMonths < 6
      ? 'critical'
      : primaryMonths < 12
      ? 'caution'
      : 'neutral'

  const grossMonthly = burn.grossMonthlyUSD
  const maxStream = Math.max(...revenue.streams.map((s) => s.annualUSD), 1)
  const wallets = assets.wallets || []
  const { uncollected } = revenue
  const projectedTotal = uncollected
    ? uncollected.projectedUSD ?? uncollected.receivableUSD + uncollected.contingentUSD
    : null
  const lpNote =
    assets.defiLpUSD > 0 ? `${usd(assets.defiLpUSD)} in Uniswap LP (non-MOONEY side)` : undefined
  const partial = wallets.some((wallet) => wallet.usd == null)
  const readAt = new Date(meta.calculatedAt).toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })

  return (
    <div>
      <div className={styles.bar}>
        <p className={styles.live}>Read {readAt}</p>
        <button type="button" className={form.small} onClick={load} disabled={isLoading}>
          {isLoading ? 'Loading…' : 'Refresh'}
        </button>
      </div>

      {(error || meta.warnings.length > 0) && (
        <div className={styles.notices}>
          {error && (
            <div className={form.notice} data-tone="bad" role="alert">
              <p>
                <strong>That didn’t refresh.</strong> These are still the figures from {readAt}.{' '}
                {error}
              </p>
            </div>
          )}
          {meta.warnings.length > 0 && (
            <div className={form.notice} data-tone="warn">
              <p>
                <strong>Some of the data is incomplete</strong>
              </p>
              <ul>
                {meta.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className={styles.report} aria-busy={isLoading}>
        <section className={styles.section}>
          <h2 className={styles.heading}>Where things stand</h2>
          <dl className={styles.figures}>
            <Figure
              label={partial ? 'Assets (partial)' : 'Assets'}
              value={usd(assets.liquidUSD)}
              sub={lpNote}
            />
            <Figure
              label="Net burn per month"
              value={usd(burn.netMonthlyUSD)}
              sub={`${usd(grossMonthly)} gross, less ${usd(burn.revenueMonthlyUSD)} cash revenue`}
            />
            <Figure
              label={partial ? 'Runway (partial estimate)' : 'Runway'}
              value={months(primaryMonths)}
              tone={runwayTone}
              sub={
                runway.primary.exhaustionDate
                  ? `Runs out ${runway.primary.exhaustionDate} at constant burn`
                  : 'Revenue covers approved costs'
              }
            />
            <Figure
              label="Cash credited, trailing year"
              value={usd(revenue.cashAnnualUSD)}
              sub={`Covers ${(revenue.coverageOfGrossBurn * 100).toFixed(1)}% of gross cost`}
            />
            <Figure
              label="Projected launchpad revenue"
              value={projectedTotal === null ? 'Unavailable' : usd(projectedTotal)}
              tone={projectedTotal !== null && projectedTotal > 0 ? 'positive' : 'neutral'}
              sub={
                uncollected?.raisedBaseUSD
                  ? `7.5% of ${usd(uncollected.raisedBaseUSD)} raised or pledged. Not booked.`
                  : 'Not booked as revenue or runway'
              }
            />
            <Figure
              label="Revenue plus projected"
              value={
                projectedTotal === null || !revenue.isMeasured
                  ? 'Unavailable'
                  : usd(revenue.cashAnnualUSD + projectedTotal)
              }
              sub="Trailing-year cash plus everything launchpad raises would route to MoonDAO"
            />
          </dl>
        </section>

        <div className={styles.pair}>
          <Section title="Assets">
            <ul className={styles.bars}>
              {(assets.breakdown || []).map((row) => (
                <Row
                  key={row.label}
                  label={`${row.label}${
                    row.amount != null && row.unit ? `, ${holdingLabel(row)}` : ''
                  }`}
                  value={usd(row.usd)}
                  share={assets.liquidUSD > 0 ? row.usd / assets.liquidUSD : 0}
                />
              ))}
            </ul>
          </Section>
          <Section title="Assets over time">
            <div className={styles.history}>
              <AUMChart data={assets.history} height={280} isLoading={isLoading} />
            </div>
          </Section>
        </div>

        <Section
          title="Wallets counted"
          note={
            <>
              Official AUM is these {wallets.length} Safes on their home chains
              {assets.defiLpUSD > 0
                ? `, plus ${usd(
                    assets.defiLpUSD
                  )} Uniswap V3 LP (non-MOONEY side) held by the ETH and Polygon treasuries`
                : ''}
              . MOONEY is excluded.
            </>
          }
        >
          <div className={table.scroll} role="region" aria-label="Wallets counted" tabIndex={0}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col">Wallet</th>
                  <th scope="col">Address</th>
                  <th scope="col" className={table.number}>
                    Balance
                  </th>
                </tr>
              </thead>
              <tbody>
                {wallets.map((w) => {
                  const explorer = EXPLORER[w.chain]
                  const safe = safeUrl(w.chain, w.address)
                  return (
                    <tr key={`${w.chain}:${w.address}`}>
                      <th scope="row">
                        {w.name}
                        <small className={styles.network}>{w.chain}</small>
                      </th>
                      <td>
                        {explorer ? (
                          <a
                            href={explorer.address(w.address)}
                            title={`${w.address} on ${explorer.label}`}
                            target="_blank"
                            rel="noreferrer"
                            className={styles.link}
                          >
                            {shortAddr(w.address)}
                          </a>
                        ) : (
                          shortAddr(w.address)
                        )}
                        {safe && (
                          <>
                            {', '}
                            <a
                              href={safe}
                              target="_blank"
                              rel="noreferrer"
                              className={styles.link}
                              aria-label={`${w.name} in Safe`}
                            >
                              open in Safe
                            </a>
                          </>
                        )}
                      </td>
                      <td className={table.number}>{w.usd == null ? 'Unavailable' : usd(w.usd)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Section>

        <div className={styles.pair}>
          <Section
            title="Monthly budget"
            note={
              <>
                {budget.title}
                {'q4CoreUSD' in budget && (
                  <>
                    . Core: {usd(budget.q4CoreUSD)} in Q4 and {usd(budget.q1CoreUSD)} in Q1. No
                    program releases or salary elections assumed. Verified milestones replace the
                    growth reward. The 10% revenue reward continues separately.
                  </>
                )}
              </>
            }
          >
            <ul className={styles.bars}>
              {burn.ebCoreLines.map((line) => (
                <Row
                  key={line.label}
                  label={line.label}
                  value={usd(line.monthlyUSD)}
                  note={line.note}
                  share={line.monthlyUSD / grossMonthly}
                />
              ))}
              <Row label="Executive Branch core" value={usd(burn.ebCoreMonthlyUSD)} sum />
              <Row
                label={`Projects (Q${burn.projectsBasis.quarter} ${burn.projectsBasis.year})`}
                value={usd(burn.projectsMonthlyUSD)}
                note={`${usd(burn.projectsBasis.quarterlyBudgetUSD)} this quarter`}
                share={burn.projectsMonthlyUSD / grossMonthly}
              />
              <Row label="Gross burn" value={usd(grossMonthly)} sum />
              <Row label="Cash revenue" value={`(${usd(burn.revenueMonthlyUSD)})`} />
              <Row label="Net burn" value={usd(burn.netMonthlyUSD)} sum />
              {budget.gatedProgramsUSD > 0 && (
                <Row
                  label="Gated programs, term cap"
                  value={usd(budget.gatedProgramsUSD)}
                  note="Excluded from base burn and runway"
                />
              )}
              <Row
                label="Verified milestones, term cash cap"
                value={usd(budget.bonusCashCapUSD)}
                note={`Excluded from base burn. ${usd(
                  budget.bonusNonCashUSD
                )} in vMOONEY is non-cash.`}
              />
            </ul>
            <p className={styles.after}>
              {usd(burn.annual.grossUSD)} gross and {usd(burn.annual.netUSD)} net a year at this
              month’s rate.
            </p>
          </Section>

          <Section title="Revenue" note="Over the trailing year.">
            <ul className={styles.bars}>
              {revenue.streams.map((stream) => (
                <Row
                  key={stream.label}
                  label={stream.label}
                  value={stream.available === false ? 'Unavailable' : usd(stream.annualUSD)}
                  muted={stream.available === false}
                  note={[
                    stream.cash === false ? 'Accrued in the LP, not cash' : null,
                    typeof stream.txCount === 'number' && stream.available !== false
                      ? `${stream.txCount} payment${stream.txCount === 1 ? '' : 's'}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  share={stream.annualUSD / maxStream}
                  tone={stream.cash === false ? 'quiet' : undefined}
                />
              ))}
              <Row label="Cash credited against burn" value={usd(revenue.cashAnnualUSD)} sum />
            </ul>
            <p className={styles.after}>
              Cash covers <strong>{(revenue.coverageOfGrossBurn * 100).toFixed(1)}%</strong> of
              gross cost. The gap to break-even is{' '}
              <strong>
                {usd(Math.max(0, burn.annual.grossUSD - revenue.cashAnnualUSD))} a year
              </strong>
              .
            </p>
            {!revenue.isMeasured && (
              <div className={`${form.notice} ${styles.after}`} data-tone="warn">
                <p>
                  Cash data incomplete. Only measured receipts reduce burn; missing reads receive no
                  credit.
                </p>
              </div>
            )}

            {revenue.unattributedInflows && revenue.unattributedInflows.txCount > 0 && (
              <>
                <h3 className={styles.subheading}>
                  Unattributed inflows, {usd(revenue.unattributedInflows.totalUSD)}
                </h3>
                <ul className={styles.bars}>
                  {revenue.unattributedInflows.topSources.map((s) => (
                    <Row key={s.address} label={shortAddr(s.address)} value={usd(s.totalUSD)} />
                  ))}
                </ul>
              </>
            )}
          </Section>
        </div>

        <Section title="Projected revenue from launchpad raises" note={uncollected?.note}>
          {!uncollected || projectedTotal === null || uncollected.lines.length === 0 ? (
            <p className={styles.after}>
              No launchpad raise could be priced this time. See the notes on incomplete data above.
            </p>
          ) : (
            <>
              <ul className={styles.bars}>
                {uncollected.lines.map((line) => (
                  <Row
                    key={line.label}
                    label={`${line.label}${line.estimated ? ' (estimate)' : ''}`}
                    value={line.available ? usd(line.usd) : 'Not live'}
                    muted={!line.available}
                    note={line.detail}
                    share={projectedTotal > 0 ? line.usd / projectedTotal : 0}
                  />
                ))}
                <Row label="Projected to MoonDAO (7.5%)" value={usd(projectedTotal)} sum />
                {typeof uncollected.projectedTreasuryUSD === 'number' && (
                  <Row
                    label="Cash to the treasury (2.5%)"
                    value={usd(uncollected.projectedTreasuryUSD)}
                  />
                )}
                {typeof uncollected.projectedLiquidityUSD === 'number' && (
                  <Row
                    label="MoonDAO-owned liquidity (5%)"
                    value={usd(uncollected.projectedLiquidityUSD)}
                    note="Mints a Uniswap position; must be withdrawn before it can be spent"
                  />
                )}
              </ul>
              {typeof uncollected.raisedBaseUSD === 'number' && uncollected.raisedBaseUSD > 0 && (
                <p className={styles.after}>
                  Applied to {usd(uncollected.raisedBaseUSD)} raised or pledged across{' '}
                  {uncollected.lines.length} campaign
                  {uncollected.lines.length === 1 ? '' : 's'}.
                </p>
              )}
              {projectedTotal > 0 && burn.netMonthlyUSD > 0 && (
                <p className={styles.note}>
                  Collecting all of it would cover about{' '}
                  <strong>{(projectedTotal / burn.netMonthlyUSD).toFixed(1)} months</strong> of net
                  burn. Runway does not assume it.
                </p>
              )}
            </>
          )}
        </Section>

        <Section title="Runway" note={meta.basis}>
          <div className={table.scroll} role="region" aria-label="Runway" tabIndex={0}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th scope="col">Basis</th>
                  <th scope="col" className={table.number}>
                    Runway
                  </th>
                  <th scope="col" className={table.number}>
                    Runs out
                  </th>
                  <th scope="col" className={table.number}>
                    Available assets
                  </th>
                  <th scope="col" className={table.number}>
                    Net burn per month
                  </th>
                </tr>
              </thead>
              <tbody>
                {runway.scenarios.map((s) => (
                  <tr key={s.label}>
                    <th scope="row">{s.label}</th>
                    <td className={table.number}>{months(s.months)}</td>
                    <td className={table.number}>{s.exhaustionDate || 'No end date'}</td>
                    <td className={table.number}>{usd(s.assetsUSD)}</td>
                    <td className={table.number}>{usd(s.netMonthlyBurnUSD)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <p className={`${styles.section} ${styles.note}`}>
          {meta.ethPriceUSD > 0
            ? `ETH at ${usd(meta.ethPriceUSD, { decimals: 2 })}`
            : 'ETH price unavailable'}
          . Point-in-time, not an audited statement.
        </p>
      </div>
    </div>
  )
}
