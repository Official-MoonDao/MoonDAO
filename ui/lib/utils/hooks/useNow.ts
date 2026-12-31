import { useEffect, useState } from 'react'

/** The time, read again every minute. For things that open and close while a page is up. */
export default function useNow(everyMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(timer)
  }, [everyMs])

  return now
}
