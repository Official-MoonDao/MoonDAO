// The ticket beside the competitor list. It picks a competitor and, when ETH
// betting is open, a starting amount. The button opens the same window as
// tapping a competitor's row. A phone uses the list itself instead.
import { useEffect, useState } from 'react'
import { DEPRIZE_PREDICT_CTA } from '@/lib/deprize/constants'
import { fmt, payoutMultiple } from '@/lib/deprize/format'
import EthUsd from '@/components/deprize/EthUsd'
import home from '@/components/home/citizen/CitizenHome.module.css'
import { TOUCH } from './primitives'
import p from '../Prize.module.css'

const QUICK_ADD_ETH = [0.001, 0.01, 0.05]

export default function TradeTicket({
  labels,
  colors,
  probabilities,
  order,
  resolved,
  showFreePrediction,
  bettingAllowed,
  betUnavailableReason,
  amountEth,
  onAmountChange,
  onPredict,
}: {
  labels: string[]
  colors: string[]
  /** ETH chance per outcome, outcome-index order. */
  probabilities: number[]
  /** Outcome indexes, best first. */
  order: number[]
  resolved: boolean
  showFreePrediction: boolean
  bettingAllowed: boolean
  /** Why the ETH market is closed to this visitor, without a trailing period. */
  betUnavailableReason?: string
  amountEth: string
  onAmountChange: (eth: string) => void
  onPredict: (index: number) => void
}) {
  const [selected, setSelected] = useState<number | null>(null)
  useEffect(() => {
    if (selected === null && order.length) setSelected(order[0])
  }, [order, selected])

  if (!order.length || resolved) return null
  const index = selected ?? order[0]
  const name = labels[index] || 'this competitor'
  const probability = probabilities[index]
  const amount = Number(amountEth)
  const payout =
    bettingAllowed && amount > 0 && Number.isFinite(probability) && probability > 0
      ? (amount * 100) / probability
      : undefined

  const addAmount = (delta: number) => {
    const next = (Number.isFinite(amount) ? amount : 0) + delta
    onAmountChange(String(Number(next.toFixed(6))))
  }

  return (
    <section aria-labelledby="deprize-ticket-heading" className={`${p.panel} ${p.ticket}`}>
      <div>
        <h2 id="deprize-ticket-heading" className={p.panelTitle}>
          {showFreePrediction ? 'Predict for free' : 'Pick a winner'}
        </h2>
        {showFreePrediction && (
          <p className={p.panelNote}>
            {bettingAllowed
              ? 'Adding ETH is optional. You review the amount in the next step.'
              : 'Pick who you think wins. You don’t need any ETH.'}
          </p>
        )}
      </div>

      <div className={p.options} role="group" aria-label="Competitors">
        {order.map((i) => {
          const pct = probabilities[i]
          return (
            <button
              key={i}
              type="button"
              aria-pressed={i === index}
              onClick={() => setSelected(i)}
              className={`${p.option} ${TOUCH}`}
            >
              <span className={p.outcomeName}>
                <span aria-hidden className={p.swatch} style={{ background: colors[i] }} />
                <span>{labels[i] || `Outcome ${i + 1}`}</span>
              </span>
              <span>{Number.isFinite(pct) ? `${fmt(pct, 0)}%` : '—'}</span>
            </button>
          )
        })}
      </div>

      {bettingAllowed && (
        <div>
          <label htmlFor="deprize-ticket-amount" className={p.label}>
            Amount (optional)
          </label>
          <div className={p.amountBox}>
            <div className={p.amountRow}>
              <input
                id="deprize-ticket-amount"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                placeholder="0"
                value={amountEth}
                onChange={(e) => onAmountChange(e.target.value)}
                className="text-2xl"
              />
              <span className={p.unit}>ETH</span>
            </div>
          </div>
          <div className={`${p.presets} mt-2`}>
            {QUICK_ADD_ETH.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => addAmount(d)}
                aria-label={`Add ${d} ETH`}
                className={`${p.small} ${TOUCH}`}
              >
                +{d}
              </button>
            ))}
          </div>
        </div>
      )}

      {bettingAllowed && (
        <p className={p.line}>
          <span>{payout !== undefined ? 'Pays about, if it wins' : 'Pays per 1 ETH'}</span>
          <span>
            {payout !== undefined ? <EthUsd eth={payout} /> : payoutMultiple(probability) ?? '—'}
          </span>
        </p>
      )}

      {!bettingAllowed && betUnavailableReason && (
        <p className={p.panelNote}>{betUnavailableReason}.</p>
      )}

      <button
        type="button"
        onClick={() => onPredict(index)}
        className={`${home.button} ${p.full} ${TOUCH}`}
      >
        {DEPRIZE_PREDICT_CTA} {name}
      </button>
    </section>
  )
}
