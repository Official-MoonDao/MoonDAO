import { useMemo, useState } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart as RechartsLineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { DAY_SECONDS, lastDays, shortNumbers, timelinePoints } from '@/lib/charts/timeline'
import { useTimelineRange } from '@/lib/juicebox/useTimelineRange'
import { LoadingSpinner } from './LoadingSpinner'
import RangeSelector from './RangeSelector'
import styles from './LineChart.module.css'

export type LineChartData = {
  [key: string]: any
}

export type LineChartProps = {
  data: LineChartData[]
  dataCategories?: any[]
  isLoading: boolean
  height: number
  /** The line alone, without axes. */
  compact?: boolean
  createdAt?: number
  defaultRange?: number
  config: {
    timestampField: string
    valueField: string
    dataProcessing: 'cumulative' | 'direct'
    labels: {
      title: string
      valueLabel: string
      emptyMessage: string
    }
    styling?: {
      /** @deprecated Every chart uses the house colors now. */
      stroke?: string
      /** @deprecated Every chart uses the house colors now. */
      color?: string
      /** @deprecated Every chart uses the house colors now. */
      backgroundColor?: string
      /** @deprecated Every chart uses the same readable size now. */
      fontSize?: string
      strokeWidth?: number
      compactStrokeWidth?: number
    }
    timeRange?: {
      compactDays?: number
      defaultRange?: number
    }
    fillMissingDays?: boolean
  }
}

const LINE = 'var(--sun)'
const AXIS_TEXT = { fill: 'var(--muted)', fontSize: 14 }
const TICKS = 6

function formatDay(seconds: number, options: Intl.DateTimeFormatOptions): string {
  return new Date(seconds * 1000).toLocaleDateString('en-US', { ...options, timeZone: 'UTC' })
}

/** One value over time, with a switch for how far back to look. */
export default function LineChart({
  data,
  dataCategories,
  isLoading,
  height,
  compact = false,
  createdAt = 0,
  defaultRange,
  config,
}: LineChartProps) {
  const {
    timestampField,
    valueField,
    dataProcessing,
    labels,
    styling = {},
    timeRange = {},
    fillMissingDays = false,
  } = config

  const [suggested] = useTimelineRange({ createdAt }) as [number, unknown]
  const [chosen, setChosen] = useState<number | null>(null)
  const range = chosen ?? defaultRange ?? suggested
  const days = compact ? timeRange.compactDays || 365 : range

  const domain = useMemo(() => lastDays(days, Date.now() / 1000), [days])
  const points = useMemo(
    () =>
      data?.length && !isLoading
        ? timelinePoints(data, domain, {
            timestampField,
            valueField,
            dataProcessing,
            fillMissingDays,
          })
        : [],
    [data, domain, isLoading, dataProcessing, timestampField, valueField, fillMissingDays]
  )

  const values = points.map(({ value }) => value)
  const empty = !values.some((value) => value !== 0)
  const highest = Math.max(...values, 0)
  const lowest = Math.min(...values)
  // A small change on a large number would look flat from zero, so the axis starts nearer to it.
  const zoomed = highest - lowest < highest * 0.15
  const valueDomain: [number | 'auto', 'auto'] = [zoomed ? 'auto' : 0, 'auto']

  if (compact) {
    return (
      <ResponsiveContainer height={height} width="100%">
        <RechartsLineChart margin={{ top: 4, right: 4, bottom: 4, left: 4 }} data={points}>
          <YAxis hide domain={valueDomain} type="number" />
          <XAxis hide domain={domain} type="number" dataKey="timestamp" />
          <Line
            dot={false}
            stroke={LINE}
            strokeWidth={styling.compactStrokeWidth || 1.5}
            type="linear"
            dataKey="value"
            isAnimationActive={false}
          />
        </RechartsLineChart>
      </ResponsiveContainer>
    )
  }

  const step = Math.max(1, Math.round(days / TICKS))
  const ticks: number[] = []
  for (let day = domain[0]; day < domain[1]; day += step * DAY_SECONDS) ticks.push(day)
  const tickFormat: Intl.DateTimeFormatOptions =
    days > 90 ? { month: 'short', year: 'numeric' } : { month: 'short', day: 'numeric' }

  return (
    <div id={`${valueField}-timeline-chart`}>
      <div className={styles.controls}>
        <div id="range-selector" className={styles.range}>
          <RangeSelector range={range} setRange={setChosen} />
        </div>
        {dataCategories && (
          <div className={styles.legend}>
            {dataCategories.map(({ name }: { name: string }) => (
              <span key={name}>{name}</span>
            ))}
          </div>
        )}
      </div>
      {isLoading ? (
        <div className={styles.message} style={{ height }}>
          <LoadingSpinner />
        </div>
      ) : empty ? (
        <p id="no-activity-message" className={styles.message} style={{ height }}>
          {labels.emptyMessage}
        </p>
      ) : (
        <ResponsiveContainer height={height} id="chart-container">
          <RechartsLineChart margin={{ top: 8, right: 16, bottom: 4, left: 0 }} data={points}>
            <CartesianGrid stroke="var(--rule)" strokeOpacity={0.6} vertical={false} />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={AXIS_TEXT}
              tickFormatter={shortNumbers(highest, zoomed ? highest - lowest : highest)}
              domain={valueDomain}
              type="number"
              width={60}
            />
            <XAxis
              axisLine={{ stroke: 'var(--rule)' }}
              tickLine={false}
              tick={AXIS_TEXT}
              tickMargin={8}
              height={34}
              minTickGap={12}
              ticks={ticks}
              domain={domain}
              tickFormatter={(value: number) => formatDay(value, tickFormat)}
              type="number"
              dataKey="timestamp"
            />
            <Line
              dot={false}
              activeDot={{ r: 5, fill: LINE, stroke: 'var(--night)', strokeWidth: 2 }}
              stroke={LINE}
              strokeWidth={Math.min(styling.strokeWidth || 2.5, 2.5)}
              strokeLinecap="round"
              strokeLinejoin="round"
              type="linear"
              dataKey="value"
              isAnimationActive={false}
            />
            <Tooltip
              cursor={{ stroke: 'var(--muted)' }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null
                const { timestamp, value } = payload[0].payload
                return (
                  <div className={styles.tip}>
                    <strong>
                      {value.toLocaleString('en-US', { maximumFractionDigits: 2 })}{' '}
                      {labels.valueLabel}
                    </strong>
                    <span>
                      {formatDay(timestamp, { month: 'long', day: 'numeric', year: 'numeric' })}
                    </span>
                  </div>
                )
              }}
              isAnimationActive={false}
            />
          </RechartsLineChart>
        </ResponsiveContainer>
      )}
    </div>
  )
}
