import type { HeatmapSpec, LedgerSpec, StatsSpec } from '@/lib/updates/blocks'
import Figure, { type LegendItem } from './Figure'
import styles from './Blocks.module.css'

export function Stats({ spec }: { spec: StatsSpec }) {
  return (
    <div className={styles.stats} style={{ ['--n' as string]: Math.min(4, spec.items.length) }}>
      {spec.items.map((item) => (
        <div key={item.label}>
          <p className={styles.value}>{item.value}</p>
          <p>{item.label}</p>
        </div>
      ))}
    </div>
  )
}

function heat(value: number, span: number): string {
  const a = Math.min(1, Math.abs(value) / span) * 0.5 + 0.06
  return value >= 0 ? `rgb(52 211 153 / ${a})` : `rgb(255 90 90 / ${a})`
}

function RowName({ color, label, sub }: { color?: string; label: string; sub?: string }) {
  return (
    <span className={styles.name}>
      <span aria-hidden className={styles.dot} style={{ background: color }} />
      {label}
      {sub && <small>{sub}</small>}
    </span>
  )
}

export function Heatmap({ spec }: { spec: HeatmapSpec }) {
  const span = Math.max(...spec.rows.flatMap((r) => r.cells.map((c) => Math.abs(c.value)))) || 1
  return (
    <Figure figure={spec.figure} title={spec.title} subtitle={spec.subtitle} source={spec.source}>
      <table className={styles.heat}>
        <thead>
          <tr>
            <th className={`${styles.corner} ${styles.onlyWide}`} />
            {spec.columns.map((col, i) => (
              <th key={col} scope="col">
                <span className={styles.onlyNarrow}>{spec.shortColumns?.[i] || col}</span>
                <span className={styles.onlyWide}>{col}</span>
              </th>
            ))}
          </tr>
        </thead>
        {spec.rows.map((row) => (
          <tbody key={row.label}>
            <tr className={styles.onlyNarrow}>
              <th scope="rowgroup" colSpan={spec.columns.length} className={styles.row}>
                <RowName {...row} />
              </th>
            </tr>
            <tr>
              <th scope="row" className={`${styles.rowWide} ${styles.onlyWide}`}>
                <RowName {...row} />
              </th>
              {row.cells.map((cell, i) => (
                <td
                  key={i}
                  title={cell.note ? `${spec.columns[i]}: ${cell.note}` : undefined}
                  style={{ background: heat(cell.value, span) }}
                >
                  {cell.value > 0 ? '+' : ''}
                  {cell.value.toFixed(1)}
                  {cell.mark && <span role="img" aria-label="bought" className={styles.mark} />}
                </td>
              ))}
            </tr>
          </tbody>
        ))}
      </table>
      <p className={styles.unit}>Values in {spec.unit || 'points'}</p>
    </Figure>
  )
}

export function Ledger({ spec }: { spec: LedgerSpec }) {
  const slots = spec.max ?? Math.max(...spec.rows.map((r) => r.trades.length))
  const biggest = Math.max(...spec.rows.flatMap((r) => r.trades.map((t) => t.size))) || 1
  const outcomes = new Map<string, string | undefined>()
  spec.rows.forEach((r) => r.trades.forEach((t) => outcomes.set(t.outcome, t.color)))
  const legend: LegendItem[] = Array.from(outcomes, ([name, color]) => ({
    name,
    color,
    shape: 'square',
  }))
  const unit = spec.unit ? ` ${spec.unit}` : ''
  return (
    <Figure
      figure={spec.figure}
      title={spec.title}
      subtitle={spec.subtitle}
      source={spec.source}
      legend={legend}
    >
      <div className={styles.ledger}>
        {spec.rows.map((row) => (
          <div key={row.label} className={styles.ledgerRow}>
            <RowName color={row.color} label={row.label} />
            <div
              className={styles.trades}
              style={{ gridTemplateColumns: `repeat(${slots}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: slots }, (_, i) => {
                const trade = row.trades[i]
                if (!trade) return <span key={i} className={styles.free} aria-hidden />
                return (
                  <span key={i} title={`${trade.outcome}: ${trade.size}${unit}`}>
                    <span
                      style={{
                        background: trade.color,
                        height: `${Math.max(28, (trade.size / biggest) * 100)}%`,
                      }}
                    />
                  </span>
                )
              })}
            </div>
            <span className={styles.total}>
              {row.trades.reduce((sum, trade) => sum + trade.size, 0).toFixed(4)}
              {unit}
            </span>
          </div>
        ))}
      </div>
    </Figure>
  )
}
