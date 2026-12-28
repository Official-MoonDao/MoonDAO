import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  availableOddsRanges,
  buildOddsTimeDomain,
  buildOddsValueDomain,
  formatOddsTick,
  formatOddsTooltip,
  resampleOddsHistory,
  sliceOddsTimeDomain,
  type OddsSample,
  type OddsTimeRange,
} from '@/lib/deprize/odds-chart'
import p from './Prize.module.css'

export type { OddsSample }

export type OddsMarker = { t: number; index: number; buy?: boolean }

type Props = {
  history: OddsSample[]
  labels: string[]
  colors: string[]
  height?: number
  /** Anchor the X domain to the market open time (ms since epoch). */
  domainStartMs?: number
  /** Retained for caller compatibility; trade events are smoothed into the curve. */
  markers?: OddsMarker[]
  /** True while the on-chain history is still loading. */
  loading?: boolean
  /** True when the history could not be read, so an empty chart isn't "no trades". */
  failed?: boolean
  /**
   * 'detail' — market page: interactive legend, live scrub values, timeframe pills.
   * 'hero' — on the list of prizes, next to rows that name each line.
   * 'default' — minimal standalone chart.
   */
  variant?: 'default' | 'hero' | 'detail'
}

/** Outcomes ranked within this tier render at full visual weight by default. */
const PROMINENT_OUTCOMES = 4

type ChartRow = Record<string, number>

function LiveEndDot(props: {
  cx?: number
  cy?: number
  index?: number
  lastIndex: number
  color: string
  prominent: boolean
  dimmed: boolean
}) {
  const { cx, cy, index, lastIndex, color, prominent, dimmed } = props
  if (index !== lastIndex || cx == null || cy == null) return null

  if (dimmed) {
    return <circle cx={cx} cy={cy} r={2.25} fill={color} fillOpacity={0.2} />
  }

  if (!prominent) {
    return <circle cx={cx} cy={cy} r={2.5} fill={color} fillOpacity={0.65} />
  }

  return (
    <g>
      <circle cx={cx} cy={cy} r={6.5} fill={color} fillOpacity={0.22} />
      <circle cx={cx} cy={cy} r={3.25} fill={color} stroke="#070b34" strokeWidth={1.5} />
    </g>
  )
}

function OddsTooltip({
  active,
  payload,
  labels,
  colors,
  outcomeCount,
  spanMs,
  focusedOutcome,
}: {
  active?: boolean
  payload?: Array<{ payload?: ChartRow }>
  labels: string[]
  colors: string[]
  outcomeCount: number
  spanMs: number
  focusedOutcome: number | null
}) {
  const row = payload?.[0]?.payload
  if (!active || !row || typeof row.t !== 'number') return null

  const items = Array.from({ length: outcomeCount }, (_, i) => ({
    index: i,
    name: labels[i] ?? `Outcome #${i + 1}`,
    color: colors[i % colors.length],
    value: row[`v${i}`],
  }))
    .filter((item) => typeof item.value === 'number' && Number.isFinite(item.value))
    .sort((a, b) => b.value - a.value)

  if (!items.length) return null

  return (
    <div className={p.tip}>
      <p>{formatOddsTooltip(row.t, spanMs)}</p>
      {items.map((item) => (
        <div
          key={item.index}
          className={
            focusedOutcome !== null && focusedOutcome !== item.index ? p.tipDim : undefined
          }
        >
          <span>
            <span className={p.swatch} style={{ backgroundColor: item.color }} />
            {item.name}
          </span>
          <strong>{item.value.toFixed(1)}%</strong>
        </div>
      ))}
    </div>
  )
}

export default function OddsHistoryChart({
  history,
  labels,
  colors,
  height = 220,
  domainStartMs,
  loading = false,
  failed = false,
  variant = 'default',
}: Props) {
  const detail = variant === 'detail'
  const hero = variant === 'hero'
  const rightAxis = detail || hero
  const outcomeCount = labels.length

  const rawId = useId()
  const gradPrefix = useMemo(() => `odds-area-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`, [rawId])

  const [range, setRange] = useState<OddsTimeRange>('ALL')
  const [hoveredOutcome, setHoveredOutcome] = useState<number | null>(null)
  const [pinnedOutcome, setPinnedOutcome] = useState<number | null>(null)
  const [scrubPoint, setScrubPoint] = useState<{ t: number; values: number[] } | null>(null)

  const fullDomain = useMemo(
    () => buildOddsTimeDomain(history, domainStartMs),
    [history, domainStartMs],
  )

  const ranges = useMemo(() => availableOddsRanges(fullDomain.spanMs), [fullDomain.spanMs])

  useEffect(() => {
    if (!ranges.includes(range)) setRange('ALL')
  }, [ranges, range])

  useEffect(() => {
    if (pinnedOutcome !== null && pinnedOutcome >= outcomeCount) setPinnedOutcome(null)
  }, [pinnedOutcome, outcomeCount])

  const activeRange: OddsTimeRange = detail && ranges.includes(range) ? range : 'ALL'

  const { data, samples, tMin, tMax, ticks, spanMs } = useMemo(() => {
    if (!history.length) {
      return {
        data: [] as ChartRow[],
        samples: [] as OddsSample[],
        tMin: 0,
        tMax: 0,
        ticks: [] as number[],
        spanMs: 0,
      }
    }

    const domain =
      activeRange === 'ALL'
        ? fullDomain
        : sliceOddsTimeDomain(history, activeRange, domainStartMs, fullDomain.tMax)
    const resampled = resampleOddsHistory(history, domain)

    const rows = resampled.map((s) => {
      const row: ChartRow = { t: s.t }
      for (let i = 0; i < outcomeCount; i++) row[`v${i}`] = s.p[i]
      return row
    })

    return { data: rows, samples: resampled, ...domain }
  }, [history, activeRange, fullDomain, domainStartMs, outcomeCount])

  const yDomain = useMemo(
    () => buildOddsValueDomain(samples, outcomeCount),
    [samples, outcomeCount],
  )

  // Latest values drive legend ordering and visual hierarchy (leader drawn on top).
  const latestValues = useMemo(() => {
    const last = data[data.length - 1]
    return Array.from({ length: outcomeCount }, (_, i) => last?.[`v${i}`] ?? NaN)
  }, [data, outcomeCount])

  const rankedIndices = useMemo(
    () =>
      Array.from({ length: outcomeCount }, (_, i) => i).sort(
        (a, b) => (latestValues[b] || 0) - (latestValues[a] || 0),
      ),
    [outcomeCount, latestValues],
  )

  const rankOf = useMemo(() => {
    const m = new Map<number, number>()
    rankedIndices.forEach((outcomeIdx, rank) => m.set(outcomeIdx, rank))
    return m
  }, [rankedIndices])

  const focusedOutcome = hoveredOutcome ?? pinnedOutcome
  const leaderIndex = rankedIndices[0]
  const areaIndex = focusedOutcome ?? leaderIndex

  // Draw order: lower-ranked lines first, leader near the top, focused line last (on top).
  const drawOrder = useMemo(() => {
    return [...rankedIndices].reverse().sort((a, b) => {
      if (a === focusedOutcome) return 1
      if (b === focusedOutcome) return -1
      return 0
    })
  }, [rankedIndices, focusedOutcome])

  // Compact hero charts have less width; keep ticks comfortably separated.
  const xTicks = useMemo(() => {
    if (spanMs <= 0) return ticks
    const minGapRatio = hero ? 4 : 5
    const kept: number[] = []
    for (const t of ticks) {
      if (!kept.length || t - kept[kept.length - 1] >= spanMs / minGapRatio) {
        kept.push(t)
      }
    }
    return kept
  }, [hero, ticks, spanMs])

  const handleMouseMove = useCallback(
    (state: any) => {
      if (!detail) return
      const row = state?.activePayload?.[0]?.payload as ChartRow | undefined
      if (!state?.isTooltipActive || !row || typeof row.t !== 'number') {
        setScrubPoint(null)
        return
      }
      setScrubPoint((prev) => {
        if (prev && prev.t === row.t) return prev
        const values = Array.from({ length: outcomeCount }, (_, i) => row[`v${i}`])
        return { t: row.t, values }
      })
    },
    [detail, outcomeCount],
  )

  const handleMouseLeave = useCallback(() => {
    if (!detail) return
    setScrubPoint(null)
  }, [detail])

  if (data.length < 2) {
    return (
      <div className={p.chartEmpty} style={{ height }} role="status">
        {loading
          ? 'Loading the odds…'
          : failed
          ? 'The bets did not load. Refresh the page to try again.'
          : 'No trades yet.'}
      </div>
    )
  }

  const displayValues = scrubPoint ? scrubPoint.values : latestValues
  const lastIndex = data.length - 1
  const areaColor = areaIndex !== undefined ? colors[areaIndex % colors.length] : undefined

  return (
    <div>
      {detail && outcomeCount > 0 && (
        <div className={p.legend} role="group" aria-label="Show one competitor on the chart">
          {rankedIndices.map((i) => {
            const color = colors[i % colors.length]
            const val = displayValues[i]
            const isPinned = pinnedOutcome === i
            const isDimmed = focusedOutcome !== null && focusedOutcome !== i
            const formattedVal = Number.isFinite(val)
              ? scrubPoint
                ? `${val.toFixed(1)}%`
                : `${Math.round(val)}%`
              : '—'
            return (
              <button
                key={i}
                type="button"
                aria-pressed={isPinned}
                onMouseEnter={() => setHoveredOutcome(i)}
                onMouseLeave={() => setHoveredOutcome((prev) => (prev === i ? null : prev))}
                onClick={() => setPinnedOutcome((prev) => (prev === i ? null : i))}
                className={`${p.key} ${isDimmed ? p.keyDim : ''}`}
              >
                <span className={p.swatch} style={{ backgroundColor: color }} />
                {labels[i] ?? `Outcome #${i + 1}`}
                <strong>{formattedVal}</strong>
              </button>
            )
          })}
        </div>
      )}

      <ResponsiveContainer width="100%" height={height}>
        <ComposedChart
          data={data}
          margin={
            rightAxis
              ? { top: 10, right: 2, bottom: 2, left: 4 }
              : { top: 8, right: 14, bottom: 4, left: 0 }
          }
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
        >
          <defs>
            {areaIndex !== undefined && areaColor && (
              <linearGradient id={`${gradPrefix}-${areaIndex}`} x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={areaColor}
                  stopOpacity={focusedOutcome !== null ? 0.22 : 0.13}
                />
                <stop offset="85%" stopColor={areaColor} stopOpacity={0.02} />
                <stop offset="100%" stopColor={areaColor} stopOpacity={0} />
              </linearGradient>
            )}
          </defs>

          <CartesianGrid stroke="rgba(255, 255, 255, 0.14)" vertical={false} />

          <XAxis
            dataKey="t"
            type="number"
            scale="linear"
            domain={[tMin, tMax]}
            ticks={xTicks}
            tickFormatter={(t) => formatOddsTick(Number(t), spanMs)}
            tick={{ fill: 'rgba(255, 255, 255, 0.74)', fontSize: 14 }}
            axisLine={false}
            tickLine={false}
            tickMargin={8}
            minTickGap={40}
            padding={{ left: 6, right: 10 }}
          />

          <YAxis
            domain={[yDomain.min, yDomain.max]}
            ticks={yDomain.ticks}
            tickFormatter={(v) => `${v}%`}
            tick={{ fill: 'rgba(255, 255, 255, 0.74)', fontSize: 14 }}
            orientation={rightAxis ? 'right' : 'left'}
            axisLine={false}
            tickLine={false}
            width={rightAxis ? 48 : 52}
          />

          <Tooltip
            isAnimationActive={false}
            cursor={{
              stroke: 'rgba(255, 255, 255, 0.4)',
              strokeWidth: 1,
            }}
            content={
              <OddsTooltip
                labels={labels}
                colors={colors}
                outcomeCount={outcomeCount}
                spanMs={spanMs}
                focusedOutcome={focusedOutcome}
              />
            }
          />

          {areaIndex !== undefined && areaColor && (
            <Area
              type="monotone"
              dataKey={`v${areaIndex}`}
              stroke="none"
              fill={`url(#${gradPrefix}-${areaIndex})`}
              fillOpacity={1}
              baseValue={yDomain.min}
              isAnimationActive={false}
              dot={false}
              activeDot={false}
              tooltipType="none"
              connectNulls
            />
          )}

          {drawOrder.map((i) => {
            const color = colors[i % colors.length]
            const rank = rankOf.get(i) ?? outcomeCount
            const isFocused = focusedOutcome === i
            const isDimmed = focusedOutcome !== null && !isFocused
            const isProminent = isFocused || (focusedOutcome === null && rank < PROMINENT_OUTCOMES)
            const strokeWidth = isFocused
              ? 2.5
              : isDimmed
                ? 1.5
                : rank === 0
                  ? 2.25
                  : isProminent
                    ? 2
                    : 1.5
            const strokeOpacity = isFocused
              ? 1
              : isDimmed
                ? 0.16
                : isProminent
                  ? 0.95
                  : 0.45

            return (
              <Line
                key={i}
                type="monotone"
                dataKey={`v${i}`}
                stroke={color}
                strokeWidth={strokeWidth}
                strokeOpacity={strokeOpacity}
                strokeLinecap="round"
                strokeLinejoin="round"
                isAnimationActive={false}
                connectNulls
                dot={(dotProps: any) => (
                  <LiveEndDot
                    key={dotProps.index}
                    cx={dotProps.cx}
                    cy={dotProps.cy}
                    index={dotProps.index}
                    lastIndex={lastIndex}
                    color={color}
                    prominent={isProminent}
                    dimmed={isDimmed}
                  />
                )}
                activeDot={
                  isDimmed
                    ? false
                    : {
                        r: isFocused ? 4.5 : 3.5,
                        fill: color,
                        stroke: '#070b34',
                        strokeWidth: 2,
                      }
                }
              />
            )
          })}
        </ComposedChart>
      </ResponsiveContainer>

      {detail && (ranges.length > 1 || scrubPoint || pinnedOutcome !== null) && (
        <div className={p.chartFoot}>
          {scrubPoint ? (
            <span>{formatOddsTooltip(scrubPoint.t, spanMs)}</span>
          ) : pinnedOutcome !== null ? (
            <button type="button" onClick={() => setPinnedOutcome(null)} className={p.link}>
              Show every competitor
            </button>
          ) : (
            <span>Pick a name to follow one line.</span>
          )}

          {ranges.length > 1 && (
            <div className={p.ranges} role="group" aria-label="Chart timeframe">
              {ranges.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={activeRange === r}
                  onClick={() => setRange(r)}
                >
                  {r === 'ALL' ? 'All' : r}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
