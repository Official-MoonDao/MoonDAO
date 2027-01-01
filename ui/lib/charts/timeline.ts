/** The points a timeline chart draws, worked out from raw rows. Times are in seconds. */

export const DAY_SECONDS = 24 * 60 * 60

export type TimelinePoint = { timestamp: number; value: number }

type Row = Record<string, unknown>

type TimelineOptions = {
  timestampField: string
  valueField: string
  /** `cumulative` counts the rows up to each moment; `direct` plots their own value. */
  dataProcessing: 'cumulative' | 'direct'
  /** One point a day, holding the last known value on days without one. */
  fillMissingDays: boolean
}

const startOfDay = (seconds: number) => Math.floor(seconds / DAY_SECONDS) * DAY_SECONDS

/** The last `days` days, today included. */
export function lastDays(days: number, now: number): [number, number] {
  const today = startOfDay(now)
  return [today - (days - 1) * DAY_SECONDS, today + DAY_SECONDS]
}

export function timelinePoints(
  rows: Row[],
  [from, to]: [number, number],
  { timestampField, valueField, dataProcessing, fillMissingDays }: TimelineOptions
): TimelinePoint[] {
  const sorted = rows
    .map((row) => ({ timestamp: Number(row[timestampField]), value: Number(row[valueField]) }))
    .filter(({ timestamp }) => Number.isFinite(timestamp))
    .sort((a, b) => a.timestamp - b.timestamp)

  const known: TimelinePoint[] =
    dataProcessing === 'cumulative'
      ? sorted.map(({ timestamp }, i) => ({ timestamp, value: i + 1 }))
      : sorted.filter(({ value }) => Number.isFinite(value))

  const inRange = known.filter(({ timestamp }) => timestamp >= from && timestamp <= to)
  const before = known.filter(({ timestamp }) => timestamp < from).pop()
  if (!inRange.length && !before) return []

  if (dataProcessing === 'cumulative' && !fillMissingDays) {
    const start = { timestamp: from, value: before?.value ?? 0 }
    const last = inRange[inRange.length - 1] ?? start
    return [start, ...inRange, { timestamp: to, value: last.value }]
  }
  if (!fillMissingDays) return inRange

  const byDay = new Map(
    inRange.map(({ timestamp, value }) => [startOfDay(timestamp), value] as const)
  )
  const filled: TimelinePoint[] = []
  // Nothing is drawn for the days before the first known value.
  let value = before?.value
  for (let day = startOfDay(from); day < to; day += DAY_SECONDS) {
    value = byDay.get(day) ?? value
    if (value !== undefined) filled.push({ timestamp: day, value })
  }
  return filled
}

/**
 * Axis labels such as 1.2M, with as many decimals as it takes to tell apart four or so marks
 * across `spread`.
 */
export function shortNumbers(highest: number, spread: number): (value: number) => string {
  const unit = 1000 ** Math.floor(Math.log10(Math.max(1, highest)) / 3)
  const step = spread / 4 / unit
  const decimals = step > 0 ? Math.min(3, Math.max(0, Math.ceil(-Math.log10(step)))) : 0
  const format = new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: decimals,
  })
  return (value) => format.format(value)
}
