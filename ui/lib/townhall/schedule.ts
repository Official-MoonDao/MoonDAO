const TIME_ZONE = 'America/Chicago'
const THURSDAY = 4
const START_HOUR = 14
const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

/** The clock in Chicago at `at`, stored as if it were UTC. */
function centralClock(at: number): number {
  const parts: Record<string, number> = {}
  new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  })
    .formatToParts(at)
    .forEach(({ type, value }) => (parts[type] = Number(value)))
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second)
}

export type TownHallCall = { start: Date; end: Date; live: boolean }

/** The call under way, or else the next one: Thursdays, 2 to 3 PM Central. */
export function nextTownHall(now: number): TownHallCall {
  const today = Math.floor(centralClock(now) / DAY) * DAY
  const untilThursday = (THURSDAY - new Date(today).getUTCDay() + 7) % 7
  const startOn = (day: number) => {
    const clock = day + START_HOUR * HOUR
    return clock - (centralClock(clock) - clock)
  }
  let start = startOn(today + untilThursday * DAY)
  if (now >= start + HOUR) start = startOn(today + (untilThursday + 7) * DAY)
  return { start: new Date(start), end: new Date(start + HOUR), live: now >= start }
}

/** The start in Central time, and in the visitor's own when it reads differently. */
export function callTimes(start: Date, timeZone?: string): { central: string; local?: string } {
  const show = (zone?: string, weekday?: 'long') =>
    start.toLocaleString('en-US', {
      weekday,
      hour: 'numeric',
      minute: '2-digit',
      timeZone: zone,
      timeZoneName: 'short',
    })
  const day = (zone?: string) =>
    start.toLocaleDateString('en-US', { weekday: 'long', timeZone: zone })
  const central = show(TIME_ZONE)
  // 2 PM Thursday in Chicago is already Friday from Pakistan eastward.
  const local = day(timeZone) === day(TIME_ZONE) ? show(timeZone) : show(timeZone, 'long')
  return { central, local: local === central ? undefined : local }
}

/** "3 days 4 hours", in the two largest units that matter. */
export function timeUntil(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60000))
  const units: [number, string][] = [
    [Math.floor(minutes / 1440), 'day'],
    [Math.floor(minutes / 60) % 24, 'hour'],
    [minutes % 60, 'minute'],
  ]
  const from = units.findIndex(([n]) => n > 0)
  return units
    .slice(from, from + 2)
    .filter(([n]) => n > 0)
    .map(([n, unit]) => `${n} ${unit}${n === 1 ? '' : 's'}`)
    .join(' ')
}
