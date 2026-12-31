import { useMemo } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import Segmented from '@/components/directory/Segmented'
import styles from './Mission.module.css'

export type MissionTimelineChartProps = {
  points: any[]
  isLoadingPoints: boolean
  /** The history could not be read, which is not the same as having none. */
  failed?: boolean
  height: number
  createdAt?: number
  range: number
  setRange: (range: number) => void
}

const RANGES = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '365', label: '1 year' },
]

const TICK = { fill: 'rgb(255 255 255 / 0.74)', fontSize: 14 }

const dayLabel = (seconds: number) =>
  new Date(seconds * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

const ethLabel = (eth: number) => eth.toLocaleString('en-US', { maximumFractionDigits: 3 })

/** Total raised over time, in ETH. */
export default function MissionTimelineChart({
  points,
  isLoadingPoints,
  failed = false,
  height,
  createdAt,
  range,
  setRange,
}: MissionTimelineChartProps) {
  const data = useMemo(
    () =>
      (points ?? [])
        .map((point) => ({ timestamp: point.timestamp, volume: point.volume ?? 0 }))
        .sort((a, b) => a.timestamp - b.timestamp),
    [points]
  )
  const hasActivity = data.some((point) => point.volume > 0)

  return (
    <div id="mission-timeline-chart">
      <div className={styles.chartHead}>
        <div id="range-selector">
          <Segmented
            label="Time range"
            options={RANGES}
            value={String(range)}
            onChange={(value) => setRange(Number(value))}
          />
        </div>
        {!!createdAt && (
          <p id="creation-date" className={styles.when}>
            Created{' '}
            {new Date(createdAt * 1000).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}
          </p>
        )}
      </div>
      {!hasActivity ? (
        <p id="no-activity-message" className={styles.notice} role="status">
          {isLoadingPoints
            ? 'Loading the chart…'
            : failed
            ? 'The chart can’t be loaded right now.'
            : 'No Activity Yet. The total raised will be drawn here once there is some.'}
        </p>
      ) : (
        <ResponsiveContainer width="100%" height={height} id="chart-container">
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid stroke="rgb(255 255 255 / 0.14)" vertical={false} />
            <YAxis
              width={52}
              tick={TICK}
              tickLine={false}
              axisLine={false}
              tickFormatter={ethLabel}
              domain={['auto', 'auto']}
            />
            <XAxis
              dataKey="timestamp"
              type="number"
              scale="time"
              domain={['dataMin', 'dataMax']}
              tick={TICK}
              tickLine={false}
              axisLine={{ stroke: 'rgb(255 255 255 / 0.24)' }}
              tickFormatter={dayLabel}
              minTickGap={40}
              tickMargin={8}
            />
            <Tooltip
              cursor={{ stroke: 'rgb(255 255 255 / 0.5)' }}
              isAnimationActive={false}
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <div className={styles.chartTip}>
                    <strong>{ethLabel(payload[0].payload.volume)} ETH raised</strong>
                    <span>{dayLabel(payload[0].payload.timestamp)}</span>
                  </div>
                ) : null
              }
            />
            <Line
              dataKey="volume"
              type="stepAfter"
              stroke="#ffce5c"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 5, fill: '#ffce5c', stroke: '#070b34', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  )
}
