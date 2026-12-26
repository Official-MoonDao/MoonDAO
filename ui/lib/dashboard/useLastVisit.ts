import { useCallback, useEffect, useRef, useState } from 'react'

/** What the dashboard showed this Citizen, kept to compare against next time. */
export type VisitSnapshot = {
  /** 1-based rank among builders; null when unranked. */
  builderRank?: number | null
  /** 1-based rank on the Fly with Frank leaderboard; null when not on it. */
  frankRank?: number | null
  /** The Citizen crowd's favorite in each race, by race id. */
  raceLeaders?: Record<number, string>
}

export type Visit = { at: number; snapshot: VisitSnapshot }

type Stored = { current: Visit; previous: Visit | null }

// Reloads within this window count as the same visit, so "since your last
// visit" does not collapse to a few seconds ago after a refresh.
const SAME_VISIT_MS = 30 * 60 * 1000

function storageKey(address: string): string {
  return `dashboard:last-visit:v1:${address.toLowerCase()}`
}

function read(address: string): Stored | null {
  try {
    const raw = window.localStorage.getItem(storageKey(address))
    const parsed = raw ? JSON.parse(raw) : null
    return parsed && Number.isFinite(parsed.current?.at) ? (parsed as Stored) : null
  } catch {
    return null
  }
}

function write(address: string, stored: Stored) {
  try {
    window.localStorage.setItem(storageKey(address), JSON.stringify(stored))
  } catch {
    // Private mode or a full quota: the feature just stays quiet.
  }
}

/**
 * Remembers, per wallet on this device, when the dashboard was last opened
 * and what it showed. `previous` is the visit before this one (null on the
 * first visit, undefined until read); `record` saves what this visit shows.
 */
export function useLastVisit(address?: string): {
  previous: Visit | null | undefined
  record: (snapshot: VisitSnapshot) => void
} {
  const [previous, setPrevious] = useState<Visit | null | undefined>(undefined)
  const stored = useRef<Stored | null>(null)

  useEffect(() => {
    if (!address) {
      stored.current = null
      setPrevious(undefined)
      return
    }
    const now = Date.now()
    const saved = read(address)
    let next: Stored
    if (!saved) {
      next = { current: { at: now, snapshot: {} }, previous: null }
    } else if (now - saved.current.at > SAME_VISIT_MS) {
      next = { current: { at: now, snapshot: { ...saved.current.snapshot } }, previous: saved.current }
    } else {
      next = saved
    }
    stored.current = next
    write(address, next)
    setPrevious(next.previous)
  }, [address])

  const record = useCallback(
    (snapshot: VisitSnapshot) => {
      if (!address || !stored.current) return
      stored.current = {
        ...stored.current,
        current: {
          ...stored.current.current,
          snapshot: { ...stored.current.current.snapshot, ...snapshot },
        },
      }
      write(address, stored.current)
    },
    [address]
  )

  return { previous, record }
}
