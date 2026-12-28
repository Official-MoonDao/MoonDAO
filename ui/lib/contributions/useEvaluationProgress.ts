import { useEffect, useState } from 'react'
import type { EvaluationsResponse } from '@/pages/api/contributions/evaluations'
import { authFetch } from './authFetch'

/** How much of their peers' work a voter has judged. Null until known, or if it can't be read. */
export function useEvaluationProgress(voter: string | null): EvaluationsResponse | null {
  const [progress, setProgress] = useState<EvaluationsResponse | null>(null)

  useEffect(() => {
    setProgress(null)
    if (!voter) return
    let cancelled = false
    authFetch(`/api/contributions/evaluations?${new URLSearchParams({ voter })}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (!cancelled) setProgress(body)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [voter])

  return progress
}
