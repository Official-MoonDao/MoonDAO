import EthUsd from '@/components/deprize/EthUsd'
import { SCROLL_LIST, TOUCH } from '@/components/deprize/detail/primitives'
import CitizenIdentity from '@/components/layout/CitizenIdentity'
import { useCitizenRowsByOwners } from '@/lib/citizen/useCitizenRowsByOwners'
import { PATRONS_STALE_AFTER_MS, UNIT } from '@/lib/deprize/constants'
import type { PrizePatronsState } from '@/lib/deprize/usePrizePatrons'

function relativeAsOf(asOf: number): string {
  const delta = Date.now() - asOf
  if (delta < 60_000) return 'just now'
  if (delta < 3_600_000) return `${Math.round(delta / 60_000)}m ago`
  return `${Math.round(delta / 3_600_000)}h ago`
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

  if (patrons.status === 'loading') {
    return (
      <div className="space-y-2" aria-busy="true">
        <div className="h-4 w-32 rounded bg-white/10" />
        <div className="h-3 w-full rounded bg-white/5" />
        <div className="h-3 w-5/6 rounded bg-white/5" />
      </div>
    )
  }

  if (patrons.status === 'error') {
    return (
      <div className="space-y-2">
        <p className="text-amber-300 text-sm">Couldn&apos;t load patrons right now.</p>
        <button
          type="button"
          className={`inline-flex items-center text-sm text-indigo-300 underline ${TOUCH}`}
          onClick={() => patrons.refresh()}
        >
          Retry
        </button>
      </div>
    )
  }

  if (patrons.status === 'incomplete' || !patrons.complete) {
    return (
      <div className="space-y-2">
        <p className="text-amber-300 text-sm">
          This prize has more contributions than we can list right now.
        </p>
        <button
          type="button"
          className={`inline-flex items-center text-sm text-indigo-300 underline ${TOUCH}`}
          onClick={() => patrons.refresh({ fresh: true })}
        >
          Retry
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[15px] font-semibold text-white">Total Juicebox payments</h3>
        <EthUsd eth={patrons.totalPaidEth} decimals={6} className="text-sm text-white" />
      </div>
      <dl className="space-y-1 text-sm text-gray-300">
        <div className="flex justify-between gap-3">
          <dt>Automatic transfers from bets and fee routers ({patrons.automatic.count})</dt>
          <dd>
            <EthUsd eth={patrons.automatic.totalEth} decimals={6} />
          </dd>
        </div>
        {patrons.safePayments.count > 0 && (
          <div className="flex justify-between gap-3">
            <dt>
              Via MoonDAO Safes ({patrons.safePayments.count})
              <span className="block text-xs text-gray-400">May include seeds or swept fees</span>
            </dt>
            <dd>
              <EthUsd eth={patrons.safePayments.totalEth} decimals={6} />
            </dd>
          </div>
        )}
        {patrons.otherRoutes.count > 0 && (
          <div className="flex justify-between gap-3">
            <dt>Unattributed or unlisted ({patrons.otherRoutes.count})</dt>
            <dd>
              <EthUsd eth={patrons.otherRoutes.totalEth} decimals={6} />
            </dd>
          </div>
        )}
        <div className="flex justify-between gap-3">
          <dt>
            Direct payments · {patrons.patronCount}{' '}
            {patrons.patronCount === 1 ? 'wallet' : 'wallets'}
          </dt>
          <dd>
            <EthUsd eth={patrons.totalDirectEth} decimals={6} />
          </dd>
        </div>
      </dl>
      {pendingOwn && (
        <p className="text-indigo-200 text-xs">
          Your contribution is confirming — the wall updates within a minute.
        </p>
      )}
      <ul aria-label="Direct payments by wallet" className={`space-y-1.5 ${SCROLL_LIST}`}>
        {patrons.patrons.map((row) => (
          <li
            key={row.payer}
            className="flex items-center justify-between gap-2 sm:gap-3 text-sm"
          >
            <span className="min-w-0 flex-1">
              <CitizenIdentity
                address={row.payer}
                citizen={citizens.get(row.payer.toLowerCase())}
                fallbackName={row.displayName}
              />
              <span className="block text-xs text-gray-400">Funding source unverified</span>
            </span>
            <span className="shrink-0 text-[15px] font-semibold tabular-nums text-white">
              <EthUsd eth={Number(BigInt(row.totalWei)) / Number(UNIT)} decimals={6} />
            </span>
          </li>
        ))}
      </ul>
      {patrons.asOf != null && (
        <p className={`text-xs ${stale ? 'text-amber-300' : 'text-gray-500'}`}>
          Updated {relativeAsOf(patrons.asOf)}
          {stale && (
            <>
              {' '}
              <button type="button" className="underline" onClick={() => patrons.refresh({ fresh: true })}>
                Refresh
              </button>
            </>
          )}
        </p>
      )}
    </div>
  )
}
