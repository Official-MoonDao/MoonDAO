/** A date input's value as the start of that day where the author is, in seconds. */
export function dateToUnix(value: string): number | undefined {
  if (!value) return undefined
  const [year, month, day] = value.split('-').map(Number)
  if (!year || !month || !day) return undefined
  const date = new Date(year, month - 1, day)
  if (Number.isNaN(date.getTime())) return undefined
  return Math.floor(date.getTime() / 1000)
}

/** The other way around. 0 means "no date" in the jobs and listings tables. */
export function unixToDate(timestamp?: number): string {
  if (!timestamp || timestamp <= 0) return ''
  const date = new Date(timestamp * 1000)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** The first date whose start is at least 24 hours away, for a date input's `min`. */
export function firstDayAfterTomorrow(now = Date.now()): string {
  const date = new Date(now)
  return unixToDate(
    Math.floor(new Date(date.getFullYear(), date.getMonth(), date.getDate() + 2).getTime() / 1000)
  )
}
