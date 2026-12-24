import { useEffect, useState } from 'react'
import type { ContributorRow, StandingsResponse } from '@/pages/api/contributions/matchup-standings'

export type TopBuilders = {
  /** Null while the first load is in flight. */
  builders: ContributorRow[] | null
  /** False until at least one contributor has enough votes to be ranked. */
  ranked: boolean
  /** The open contribution cycle, for the reward pool; null until known. */
  cycleId: number | null
}

// The top of the contributor standings from /contributions, for the dashboard.
export function useTopBuilders(count: number): TopBuilders {
  const [state, setState] = useState<TopBuilders>({
    builders: null,
    ranked: false,
    cycleId: null,
  })

  useEffect(() => {
    let cancelled = false
    fetch('/api/contributions/matchup-standings')
      .then((res) => (res.ok ? (res.json() as Promise<StandingsResponse>) : Promise.reject()))
      .then((data) => {
        if (cancelled) return
        setState({
          builders: data.contributors.slice(0, count),
          ranked: data.contributors.some((c) => c.share !== null),
          cycleId: data.cycleId,
        })
      })
      .catch(() => {
        if (!cancelled) setState({ builders: [], ranked: false, cycleId: null })
      })
    return () => {
      cancelled = true
    }
  }, [count])

  return state
}
