// One outcome on an index market: the name, what a win pays, and the chance,
// with a rule underneath that fills to the chance. The button opens an ETH
// bet, not the free prediction panel.
import { fmt, payoutMultiple } from '@/lib/deprize/format'
import { TOUCH } from '@/components/deprize/detail/primitives'
import p from './Prize.module.css'

type Props = {
  name: string
  color: string
  /** Percent, 0–100. */
  probability: number | undefined
  /** False for a race with no market yet — names only, no prices. */
  showOdds: boolean
  /** Odds not read yet: placeholders instead of a 0% that looks real. */
  loading?: boolean
  heldQty?: number
  /** Set only while this outcome can be bet on. */
  onBet?: () => void
}

export default function MarketOutcomeRow({
  name,
  color,
  probability,
  showOdds,
  loading = false,
  heldQty,
  onBet,
}: Props) {
  const pending = showOdds && loading
  const pct = probability != null && Number.isFinite(probability) ? `${fmt(probability, 0)}%` : '—'
  const multiple = showOdds && !pending ? payoutMultiple(probability) : undefined

  return (
    <li className={p.outcome}>
      <span className={p.outcomeName}>
        <span aria-hidden className={p.swatch} style={{ background: color }} />
        <span>
          {name}
          {!!heldQty && <span className={p.holding}>You hold {fmt(heldQty, 3)}</span>}
        </span>
      </span>
      {multiple ? (
        <span
          className={p.pays}
          title="ETH paid per 1 ETH predicted if this wins, at the current price"
        >
          pays {multiple}
        </span>
      ) : (
        <span className={p.pays} />
      )}
      <span className={p.odds}>
        {showOdds && (
          <span className={p.pct}>
            {pending ? <span className={p.pulse} role="img" aria-label="Loading odds" /> : pct}
          </span>
        )}
        {onBet && (
          <button
            type="button"
            onClick={onBet}
            aria-label={`Bet ETH on ${name}${showOdds && !pending ? `, ${pct} chance` : ''}`}
            className={`${p.small} ${TOUCH}`}
          >
            <span>Bet ETH</span>
          </button>
        )}
      </span>
      {showOdds && !pending && (
        <span
          aria-hidden
          className={p.fill}
          style={{
            width: `${Math.max(0, Math.min(100, probability ?? 0))}%`,
            background: color,
          }}
        />
      )}
    </li>
  )
}
