import { useEffect, useState } from 'react'

const MINUTE_MS = 60 * 1000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS

type MissionDeadlineCountdownProps = {
  deadline: number
  className?: string
}

/** Time left to a mission's deadline. Seconds only show in the last hour. */
export default function MissionDeadlineCountdown({
  deadline,
  className = '',
}: MissionDeadlineCountdownProps) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  const left = Math.max(0, deadline - now)
  const days = Math.floor(left / DAY_MS)
  const hours = Math.floor((left % DAY_MS) / HOUR_MS)
  const minutes = Math.floor((left % HOUR_MS) / MINUTE_MS)
  const seconds = Math.floor((left % MINUTE_MS) / 1000)

  const text =
    days > 0
      ? `${days}d ${hours}h ${minutes}m`
      : hours > 0
      ? `${hours}h ${minutes}m`
      : `${minutes}m ${seconds}s`

  return (
    <span className={`whitespace-nowrap tabular-nums ${className}`} suppressHydrationWarning>
      {text}
    </span>
  )
}
