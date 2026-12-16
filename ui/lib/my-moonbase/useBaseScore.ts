import { useCallback, useEffect, useRef, useState } from 'react'
import type { BaseScore } from './score'
import type { Standing } from './standing'
import type { BaseSyncStatus } from './useMoonbaseSync'

export type BoardStanding = Standing

export type ScoreReply = {
  id: string
  /** The name the board shows this base under. */
  name?: string
  listed: boolean
  score: BaseScore
  percent: number
  races: number
  totalRaces: number
  rank: { week: BoardStanding; all: BoardStanding }
}

export type BaseScoreStatus =
  /** No base saved to an account yet, so there is nothing the server can score. */
  | 'unsaved'
  | 'loading'
  | 'ready'
  | 'error'
  /** Scores are not set up on this server. */
  | 'unavailable'

/** Scoring reads the chain, so the builder asks at most this often on its own. */
const MIN_GAP_MS = 45_000
/** And less often still while the score panel is shut: enough to keep the rank line honest. */
const IDLE_GAP_MS = 120_000

/**
 * The Base Score of the base saved to this account. The server works it out
 * from the saved layout and the predictions on chain, so it follows a save,
 * not an edit: this asks once when a saved base is found, and again after
 * later saves, sooner while `watching`.
 */
export function useBaseScore(input: {
  address: string | undefined
  syncStatus: BaseSyncStatus
  shareId: string | null
  /** The score panel is open, so follow saves closely. */
  watching: boolean
  getToken: () => Promise<string | null>
}) {
  const { address, syncStatus, shareId, watching } = input
  const [status, setStatus] = useState<BaseScoreStatus>('unsaved')
  const [data, setData] = useState<ScoreReply | null>(null)
  const [error, setError] = useState('')
  const inputRef = useRef(input)
  inputRef.current = input
  const lastAt = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const asked = useRef(0)

  const ask = useCallback(async (listed?: boolean) => {
    const wallet = inputRef.current.address
    if (!wallet) return
    const mine = ++asked.current
    lastAt.current = Date.now()
    setStatus((current) => (current === 'ready' ? current : 'loading'))
    try {
      const token = await inputRef.current.getToken().catch(() => null)
      const res = await fetch('/api/moonbase/score', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ wallet, ...(listed === undefined ? {} : { listed }) }),
      })
      const body = await res.json().catch(() => null)
      // A later request, or another account, has taken over.
      if (mine !== asked.current || wallet !== inputRef.current.address) return
      if (res.ok && body?.score) {
        setData(body as ScoreReply)
        setError('')
        setStatus('ready')
      } else if (res.status === 501) {
        setStatus('unavailable')
      } else if (res.status === 404) {
        setStatus('unsaved')
      } else {
        setError(typeof body?.error === 'string' ? body.error : 'Could not score your base.')
        setStatus((current) => (current === 'ready' ? current : 'error'))
      }
    } catch {
      if (mine !== asked.current) return
      setError('Could not reach the score service.')
      setStatus((current) => (current === 'ready' ? current : 'error'))
    }
  }, [])

  // Another account's score is not this one's.
  useEffect(() => {
    asked.current++
    lastAt.current = 0
    setData(null)
    setError('')
    setStatus('unsaved')
  }, [address])

  const saved = syncStatus === 'saved' && !!shareId && !!address
  const first = saved && lastAt.current === 0
  useEffect(() => {
    if (!saved) return
    const gap = watching ? MIN_GAP_MS : IDLE_GAP_MS
    const wait = Math.max(0, lastAt.current + gap - Date.now())
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void ask(), first ? 0 : wait)
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
    // `syncStatus` leaves and returns to 'saved' around every save.
  }, [saved, first, watching, syncStatus, ask])

  const refresh = useCallback(() => void ask(), [ask])
  const setListed = useCallback((listed: boolean) => ask(listed), [ask])

  return { status, data, error, refresh, setListed }
}
