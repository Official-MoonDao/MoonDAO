import { useCallback, useEffect, useState } from 'react'
import { UNIT } from './constants'

export type PatronApiRow = {
  payer: string
  displayName?: string
  totalWei: string
  count: number
  firstTs: number
  lastTs: number
}

export type PrizePatronsStatus = 'loading' | 'ready' | 'error' | 'incomplete'

export type PrizePatronsState = {
  patrons: PatronApiRow[]
  totalPaidEth: number
  totalDirectEth: number
  patronCount: number
  automatic: { count: number; totalEth: number }
  safePayments: { count: number; totalEth: number }
  otherRoutes: { count: number; totalEth: number }
  asOf: number | null
  complete: boolean
  status: PrizePatronsStatus
  refresh: (opts?: { fresh?: boolean }) => void
}

const EMPTY_PAYMENTS = {
  patrons: [],
  totalPaidEth: 0,
  totalDirectEth: 0,
  patronCount: 0,
  automatic: { count: 0, totalEth: 0 },
  safePayments: { count: 0, totalEth: 0 },
  otherRoutes: { count: 0, totalEth: 0 },
  asOf: null,
  complete: true,
}

export function usePrizePatrons(opts: {
  deprizeId?: number
  chainId?: number
  jbProjectId?: number
  refreshNonce?: number
  enabled?: boolean
}): PrizePatronsState {
  const [state, setState] = useState<Omit<PrizePatronsState, 'refresh'>>({
    ...EMPTY_PAYMENTS,
    status: 'loading',
  })

  const load = useCallback(
    async (fresh?: boolean) => {
      if (!opts.enabled || !opts.deprizeId || !opts.chainId || !opts.jbProjectId) {
        setState({ ...EMPTY_PAYMENTS, status: 'ready' })
        return
      }
      setState((prev) => ({ ...prev, status: prev.asOf ? prev.status : 'loading' }))
      try {
        const qs = new URLSearchParams({
          deprizeId: String(opts.deprizeId),
          chainId: String(opts.chainId),
          jbProjectId: String(opts.jbProjectId),
          // Avoid reusing cached sender-based totals during rollout.
          attribution: 'caller-safe',
        })
        if (fresh) qs.set('fresh', '1')
        const res = await fetch(`/api/deprize/patrons?${qs}`)
        const body = await res.json()
        if (!res.ok) {
          setState((prev) => ({ ...prev, status: 'error', complete: true }))
          return
        }
        if (body.complete === false) {
          setState((prev) => ({ ...prev, status: 'incomplete', complete: false }))
          return
        }
        setState({
          patrons: body.patrons || [],
          totalPaidEth: Number(BigInt(body.totalPaidWei)) / Number(UNIT),
          totalDirectEth: Number(BigInt(body.totalDirectWei || '0')) / Number(UNIT),
          patronCount: body.patronCount || 0,
          automatic: {
            count: body.automatic.count,
            totalEth: Number(BigInt(body.automatic.totalWei)) / Number(UNIT),
          },
          safePayments: {
            count: body.safePayments.count,
            totalEth: Number(BigInt(body.safePayments.totalWei)) / Number(UNIT),
          },
          otherRoutes: {
            count: body.otherRoutes?.count || 0,
            totalEth: Number(BigInt(body.otherRoutes?.totalWei || '0')) / Number(UNIT),
          },
          asOf: body.asOf ?? Date.now(),
          complete: true,
          status: 'ready',
        })
      } catch {
        setState((prev) => ({ ...prev, status: 'error' }))
      }
    },
    [opts.enabled, opts.deprizeId, opts.chainId, opts.jbProjectId]
  )

  useEffect(() => {
    load(opts.refreshNonce ? true : false)
  }, [load, opts.refreshNonce])

  return {
    ...state,
    refresh: (args) => {
      load(args?.fresh)
    },
  }
}
