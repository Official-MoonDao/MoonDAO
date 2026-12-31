import type { ActivityRow, BetRow, SellRow } from '@/lib/deprize/activity-math'
import {
  userActiveOutcomes,
  userActivity,
  userPosition,
  userSummary,
} from '@/lib/deprize/activity-math'
import { fmt } from '@/lib/deprize/format'
import type { Outcome } from '@/lib/deprize/useDePrizeMarket'
import EthUsd from '@/components/deprize/EthUsd'
import { TOUCH } from '@/components/deprize/detail/primitives'
import p from './Prize.module.css'

type Props = {
  outcomes: Outcome[]
  labels: string[]
  /** Color per outcome index (same source as the cards and the chart). */
  colors: string[]
  bets: BetRow[]
  sells: SellRow[]
  user: string
  /** Live cash-out value per outcome index while trading. */
  sellQuotes: Map<number, number>
  /** Redeem value per outcome index once resolved. */
  redeemValues?: Map<number, number>
  resolved: boolean
  isRefundVector: boolean
  winningIndex: number
  tradingHalted: boolean
  explorerTxBase: string
  onCashOut: (index: number) => void
  loading: boolean
}

function PnlSuffix({ pnl }: { pnl: number | undefined }) {
  if (pnl === undefined || !Number.isFinite(pnl)) return null
  return (
    <span className={pnl >= 0 ? p.up : p.down}>
      {' '}
      (<EthUsd eth={pnl} signed usdClassName="font-normal" />)
    </span>
  )
}

function Figure({
  label,
  title,
  children,
}: {
  label: string
  title?: string
  children: React.ReactNode
}) {
  return (
    <div title={title}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

const waiting = <span className={p.pulse} role="img" aria-label="Loading" />

function fmtWhen(ms: number): string {
  if (!Number.isFinite(ms)) return ''
  return new Date(ms).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

/**
 * The connected wallet's money on this prize, in one place: net result so far,
 * spent / current value / cashed out / best-case payout, per-outcome rows with
 * cash-out, and the on-chain activity feed. Renders nothing for wallets with no
 * activity and no balance.
 */
export default function DePrizePositionPanel({
  outcomes,
  labels,
  colors,
  bets,
  sells,
  user,
  sellQuotes,
  redeemValues,
  resolved,
  isRefundVector,
  winningIndex,
  tradingHalted,
  explorerTxBase,
  onCashOut,
  loading,
}: Props) {
  const active = userActiveOutcomes(bets, sells, user)
  const heldIdx = outcomes
    .filter((o) => Number.isFinite(o.balance) && o.balance > 0)
    .map((o) => o.index)
  const rowsIdx = Array.from(new Set([...active, ...heldIdx])).sort((a, b) => a - b)
  if (rowsIdx.length === 0) return null

  const valueByIndex = new Map<number, number>()
  for (const i of rowsIdx) {
    const v = resolved ? redeemValues?.get(i) : sellQuotes.get(i)
    if (v !== undefined && Number.isFinite(v)) valueByIndex.set(i, v)
  }
  const summary = userSummary(bets, sells, user, valueByIndex)
  const valueKnown = rowsIdx.every((i) => {
    const held = outcomes[i]?.balance
    if (!Number.isFinite(held)) return false
    return !(held > 0) || valueByIndex.has(i)
  })
  const figuresReady = !loading && valueKnown

  // Best case: the single largest held position pays 1 ETH per token.
  const bestCase = heldIdx.reduce((m, i) => Math.max(m, outcomes[i]?.balance ?? 0), 0)
  const positive = summary.netPnlEth >= 0

  const rows = rowsIdx
    .map((i) => ({
      index: i,
      pos: userPosition(bets, sells, user, i),
      held: outcomes[i]?.balance ?? 0,
      value: valueByIndex.get(i),
    }))
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0) || b.held - a.held)

  const feed: ActivityRow[] = userActivity(bets, sells, user)

  return (
    <section aria-labelledby="deprize-position-heading" className={p.panel}>
      <div className={p.line}>
        <h2 id="deprize-position-heading" className={p.panelTitle}>
          Your position
        </h2>
        <p title="What your shares are worth now plus what you've already cashed out, minus everything you've spent (including the 5% prize slice).">
          {figuresReady ? (
            <span className={positive ? p.up : p.down}>
              <EthUsd eth={summary.netPnlEth} signed usdClassName="font-normal" /> so far
            </span>
          ) : (
            waiting
          )}
        </p>
      </div>

      <dl className={p.figures}>
        <Figure
          label="Spent"
          title="Everything you've paid in, including the 5% that went to the prize pool."
        >
          {loading ? waiting : <EthUsd eth={summary.totalSpentEth} usdClassName={p.sub} />}
        </Figure>
        <Figure
          label={resolved ? 'You can claim' : 'Worth now'}
          title={
            resolved
              ? 'What your shares pay out now.'
              : 'What the market would pay you to sell everything right now.'
          }
        >
          {figuresReady ? <EthUsd eth={summary.currentValueEth} usdClassName={p.sub} /> : waiting}
        </Figure>
        <Figure label="Cashed out">
          {loading ? waiting : <EthUsd eth={summary.realizedEth} usdClassName={p.sub} />}
        </Figure>
        <Figure
          label={resolved ? 'Result' : 'If your pick wins'}
          title={
            resolved
              ? undefined
              : 'Each share pays 1 ETH if this competitor is selected as the winner. Paid from the betting market, not the prize pool.'
          }
        >
          {resolved ? (
            loading ? (
              waiting
            ) : isRefundVector ? (
              'No winner'
            ) : heldIdx.includes(winningIndex) ? (
              'Won'
            ) : (
              'Lost'
            )
          ) : figuresReady ? (
            <EthUsd eth={bestCase} usdClassName={p.sub} />
          ) : (
            waiting
          )}
        </Figure>
      </dl>

      <div>
        {rows.map(({ index, pos, held, value }) => {
          const balanceKnown = Number.isFinite(held)
          const canSell = !resolved && !tradingHalted && balanceKnown && held > 0
          return (
            <div key={index} className={p.held}>
              <div>
                <p className={p.outcomeName}>
                  <span
                    aria-hidden
                    className={p.swatch}
                    style={{ background: colors[index % colors.length] }}
                  />
                  <span>{labels[index]}</span>
                </p>
                <p className={p.sub}>
                  {loading || !balanceKnown ? (
                    'Loading…'
                  ) : held > 0 && pos.heldCostEth > 0 ? (
                    <>
                      You bet <EthUsd eth={pos.heldCostEth} />
                      {value !== undefined && (
                        <>
                          . {resolved ? 'Pays' : 'Worth'} <EthUsd eth={value} />
                          <PnlSuffix pnl={value - pos.heldCostEth} />
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      {fmt(held, 4)} shares
                      {pos.qtyBought > 0 && <>, {fmt(pos.avgCostEth, 3)} ETH each on average</>}
                    </>
                  )}
                </p>
              </div>
              {canSell && (
                <button
                  type="button"
                  onClick={() => onCashOut(index)}
                  disabled={value === undefined}
                  className={`${p.small} ${TOUCH}`}
                >
                  Cash out
                </button>
              )}
            </div>
          )
        })}
      </div>

      {feed.length > 0 && (
        <details className={p.details}>
          <summary>
            Activity
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
              <path d="m5 9 7 7 7-7" fill="none" stroke="currentColor" strokeWidth="2.6" />
            </svg>
          </summary>
          <ul className={p.lines}>
            {feed.map((r) => (
              <li key={`${r.txHash}-${r.logIndex}`} className={p.line}>
                <span>
                  {r.kind === 'bet' ? (
                    <>
                      Bet <EthUsd eth={r.costEth + r.sliceEth} /> on {labels[r.outcomeIndex]}
                    </>
                  ) : (
                    <>
                      Cashed out {fmt(r.qty, 4)} shares of {labels[r.outcomeIndex]} for{' '}
                      <EthUsd eth={r.proceedsEth} />
                    </>
                  )}
                </span>
                <a
                  href={`${explorerTxBase}${r.txHash}`}
                  target="_blank"
                  rel="noreferrer"
                  className={p.inline}
                >
                  {fmtWhen(r.timestampMs) || 'See it'}
                  <span className="sr-only"> on the block explorer</span>
                </a>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
