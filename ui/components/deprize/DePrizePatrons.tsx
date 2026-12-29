import { useCitizenRowsByOwners } from '@/lib/citizen/useCitizenRowsByOwners'
import { PATRONS_STALE_AFTER_MS, UNIT } from '@/lib/deprize/constants'
import type { PrizePatronsState } from '@/lib/deprize/usePrizePatrons'
import EthUsd from '@/components/deprize/EthUsd'
import { SCROLL_LIST, TOUCH } from '@/components/deprize/detail/primitives'
import CitizenIdentity from '@/components/layout/CitizenIdentity'
import p from './Prize.module.css'

function relativeAsOf(asOf: number): string {
  const delta = Date.now() - asOf
  if (delta < 3_600_000) return `${Math.max(1, Math.round(delta / 60_000))} min ago`
  return `${Math.round(delta / 3_600_000)} h ago`
}

export default function DePrizePatrons(props: {
  patrons: PrizePatronsState
  pendingOwn?: boolean
  chainSlug?: string
}) {
  const { patrons, pendingOwn, chainSlug = 'arbitrum' } = props
  const citizens = useCitizenRowsByOwners(
    patrons.patrons.map((row) => row.payer),
    chainSlug
  )
  const stale =
    patrons.status === 'ready' &&
    patrons.asOf != null &&
    Date.now() - patrons.asOf > PATRONS_STALE_AFTER_MS

  const heading = <h3 className={p.listTitle}>Where the prize money came from</h3>

  if (patrons.status === 'loading') {
    return (
      <div className={p.group} aria-busy="true">
        {heading}
        <p role="status">Loading the payments…</p>
      </div>
    )
  }

  if (patrons.status === 'error' || patrons.status === 'incomplete' || !patrons.complete) {
    const failed = patrons.status === 'error'
    return (
      <div>
        {heading}
        <p className={p.panelNote}>
          {failed
            ? 'The payments did not load.'
            : 'There are more payments than we can list right now.'}
        </p>
        <button
          type="button"
          className={`${p.link} ${TOUCH}`}
          onClick={() => patrons.refresh(failed ? undefined : { fresh: true })}
        >
          Try again
        </button>
      </div>
    )
  }

  const sources = [
    {
      label: 'Bets and market fees',
      eth: patrons.automatic.totalEth,
      count: patrons.automatic.count,
    },
    {
      label: 'MoonDAO',
      eth: patrons.safePayments.totalEth,
      count: patrons.safePayments.count,
      note: 'May include starting money and fees passed on',
    },
    {
      label: 'Other payments',
      eth: patrons.otherRoutes.totalEth,
      count: patrons.otherRoutes.count,
    },
    {
      label: patrons.patronCount === 1 ? '1 wallet' : `${patrons.patronCount} wallets`,
      eth: patrons.totalDirectEth,
      count: patrons.patronCount,
    },
  ].filter((source) => source.count > 0)

  if (sources.length === 0 && !pendingOwn) {
    return (
      <div>
        {heading}
        <p className={p.panelNote}>Nobody has paid in yet.</p>
      </div>
    )
  }

  return (
    <div className={p.group}>
      {heading}
      <dl className={p.lines}>
        {sources.map((source) => (
          <div key={source.label} className={p.line}>
            <dt>
              {source.label}
              {source.note && <span className={p.sub}>{source.note}</span>}
            </dt>
            <dd>
              <EthUsd eth={source.eth} decimals={6} />
            </dd>
          </div>
        ))}
        <div className={p.line}>
          <dt>Total paid in</dt>
          <dd>
            <EthUsd eth={patrons.totalPaidEth} decimals={6} />
          </dd>
        </div>
      </dl>
      {pendingOwn && (
        <p role="status">Your payment is confirming. It shows here within a minute.</p>
      )}
      {patrons.patrons.length > 0 && (
        <div>
          <ul aria-label="Wallets that paid in" className={`${p.people} ${SCROLL_LIST}`}>
            {patrons.patrons.map((row) => (
              <li key={row.payer} className={p.person}>
                <span className="min-w-0 flex-1">
                  <CitizenIdentity
                    address={row.payer}
                    citizen={citizens.get(row.payer.toLowerCase())}
                    fallbackName={row.displayName}
                  />
                </span>
                <span className={`${p.num} shrink-0`}>
                  <EthUsd eth={Number(BigInt(row.totalWei)) / Number(UNIT)} decimals={6} />
                </span>
              </li>
            ))}
          </ul>
          <p className={p.panelNote}>We can’t tell where a wallet’s money came from.</p>
        </div>
      )}
      {patrons.asOf != null && stale && (
        <p>
          Updated {relativeAsOf(patrons.asOf)}.{' '}
          <button
            type="button"
            className={p.inline}
            onClick={() => patrons.refresh({ fresh: true })}
          >
            Refresh
          </button>
        </p>
      )}
    </div>
  )
}
