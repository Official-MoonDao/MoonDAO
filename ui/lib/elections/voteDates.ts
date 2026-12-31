import { useEffect, useState } from 'react'

/** "Nov 8, 2026, 4:00 PM UTC". Without a time zone it uses the reader's own. */
export function formatVoteDate(iso: string | null | undefined, timeZone?: string): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
    timeZone,
  })
}

/** UTC until the page has loaded, so the first paint matches the server, then the reader's own. */
export function useVoteTimeZone(): string | undefined {
  const [timeZone, setTimeZone] = useState<string | undefined>('UTC')
  useEffect(() => setTimeZone(undefined), [])
  return timeZone
}
