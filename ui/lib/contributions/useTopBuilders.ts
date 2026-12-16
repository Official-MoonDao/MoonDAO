import { useEffect, useState } from 'react'
import type { ContributorRow, StandingsResponse } from '@/pages/api/contributions/matchup-standings'

export type TopBuilders = {
  /** Null while the first load is in flight. */
  builders: ContributorRow[] | null
  /** False until at least one contributor has enough votes to be ranked. */
  ranked: boolean
}

// The top of the contributor standings from /contributions, for the dashboard.
// Bump `refreshKey` to reload after a pick; a failed reload keeps the last list.
export function useTopBuilders(count: number, refreshKey = 0): TopBuilders {
  const [state, setState] = useState<TopBuilders>({ builders: null, ranked: false })

  useEffect(() => {
    let cancelled = false
    fetch('/api/contributions/matchup-standings')
      .then((res) => (res.ok ? (res.json() as Promise<StandingsResponse>) : Promise.reject()))
      .then((data) => {
        if (cancelled) return
        setState({
          builders: data.contributors.slice(0, count),
          ranked: data.contributors.some((c) => c.share !== null),
        })
      })
      .catch(() => {
        if (!cancelled) setState((s) => (s.builders ? s : { builders: [], ranked: false }))
      })
    return () => {
      cancelled = true
    }
  }, [count, refreshKey])

  return state
}
