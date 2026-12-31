import { useEffect, useMemo, useState } from 'react'
import { useCitizenRowsByOwners } from '@/lib/citizen/useCitizenRowsByOwners'
import { citizenFromCaller } from '@/lib/forecasts/callerIdentity'
import { consensusQuery } from '@/lib/forecasts/consensusQuery'
import type { ForecastCaller, ForecastConsensus } from '@/lib/forecasts/consensusTypes'
import { FORECAST_COPY } from '@/lib/forecasts/forecastCopy'
import {
  leadingPickLabel,
  mergeCallerRoster,
  pruneRosterOverlays,
  readRosterNeedsFresh,
  subscribeRoster,
  type RosterOverlay,
} from '@/lib/forecasts/rosterRefresh'
import { SCROLL_LIST, TOUCH } from '@/components/deprize/detail/primitives'
import CitizenIdentity from '@/components/layout/CitizenIdentity'
import p from './Prize.module.css'

/** `/api/voting-power` takes at most 100 addresses per call. */
const MAX_ADDRESSES = 100

type CallerRow = {
  address: string
  /** Label of the outcome they predicted, when they wrote one. */
  pick?: string
  bet: boolean
  votingPower: number
}

function formatVotingPower(vp: number): string {
  if (!Number.isFinite(vp) || vp <= 0) return '0'
  return vp.toLocaleString(undefined, { maximumFractionDigits: vp < 10 ? 1 : 0 })
}

/**
 * Who predicted this prize, ranked by voting power rather than ETH. Citizens who
 * wrote a prediction and wallets that placed an ETH bet both belong here.
 */
export default function DePrizeCallers(props: {
  chainSlug: string
  deprizeId?: number
  labels: string[]
  bettorAddresses: readonly string[]
}) {
  return <DePrizeCallersList key={`${props.chainSlug}:${props.deprizeId ?? ''}`} {...props} />
}

function DePrizeCallersList(props: {
  chainSlug: string
  deprizeId?: number
  labels: string[]
  bettorAddresses: readonly string[]
}) {
  const { chainSlug, deprizeId, labels, bettorAddresses } = props
  const outcomes = labels.length
  const [leaderboard, setLeaderboard] = useState<ForecastCaller[]>([])
  const [overlays, setOverlays] = useState<RosterOverlay[]>([])
  const [votingPowers, setVotingPowers] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [noticeFresh, setNoticeFresh] = useState(false)
  const [rosterTick, setRosterTick] = useState(0)

  const sessionFresh = deprizeId != null && readRosterNeedsFresh(chainSlug, deprizeId)
  const needsFresh = sessionFresh || noticeFresh
  const labelKey = JSON.stringify(labels)

  const bettorKey = useMemo(
    () => [...new Set(bettorAddresses.map((address) => address.toLowerCase()))].sort().join(','),
    [bettorAddresses]
  )

  useEffect(() => {
    if (deprizeId == null) return
    return subscribeRoster((notice) => {
      if (notice.chain !== chainSlug || notice.deprizeId !== deprizeId) return
      const address = notice.address.toLowerCase()
      setOverlays((prev) => [
        ...prev.filter((row) => row.address.toLowerCase() !== address),
        { address, pick: notice.pick, removed: notice.removed },
      ])
      setNoticeFresh(true)
      setRosterTick((tick) => tick + 1)
    })
  }, [chainSlug, deprizeId])

  useEffect(() => {
    let cancelled = false
    const labelList = JSON.parse(labelKey) as string[]
    async function load() {
      if (deprizeId == null || outcomes < 2) {
        setLoading(false)
        return
      }
      setLoading(true)
      try {
        // First paint uses the shared non-fresh URL unless this prize was just
        // written. needsFresh busts s-maxage after a roster notice or a recent save.
        const res = await fetch(
          consensusQuery({
            chain: chainSlug,
            deprizeId,
            outcomes,
            fresh: needsFresh,
          })
        )
        if (!res.ok) throw new Error(`consensus ${res.status}`)
        const body = (await res.json()) as ForecastConsensus
        if (cancelled) return
        const server = body.leaderboard ?? []
        setFailed(false)
        setLeaderboard(server)
        setOverlays((prev) => pruneRosterOverlays(prev, server, labelList))
      } catch {
        // Say so below. An empty list would read as "nobody predicted".
        if (!cancelled) setFailed(true)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [chainSlug, deprizeId, outcomes, needsFresh, rosterTick, labelKey])

  const merged = useMemo(
    () => mergeCallerRoster(leaderboard, overlays, JSON.parse(labelKey) as string[]),
    [labelKey, leaderboard, overlays]
  )

  const addresses = useMemo(() => {
    const seen = new Set<string>()
    for (const row of merged) seen.add(row.voterAddress.toLowerCase())
    // A cleared forecast drops that row. An ETH position on the same wallet stays.
    for (const address of bettorKey ? bettorKey.split(',') : []) {
      seen.add(address)
    }
    return [...seen].slice(0, MAX_ADDRESSES)
  }, [bettorKey, merged])

  const addressKey = addresses.join(',')

  useEffect(() => {
    let cancelled = false
    async function load() {
      if (!addressKey) return
      try {
        const res = await fetch(`/api/voting-power?addresses=${addressKey}`)
        if (!res.ok || cancelled) return
        const body = (await res.json()) as { votingPowers?: number[] }
        if (cancelled || !Array.isArray(body.votingPowers)) return
        const list = addressKey.split(',')
        const next: Record<string, number> = {}
        list.forEach((address, i) => {
          const value = body.votingPowers?.[i]
          next[address] = Number.isFinite(value) ? (value as number) : 0
        })
        setVotingPowers(next)
      } catch {
        // Voting power is decoration here; the roster still renders without it.
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [addressKey])

  const citizens = useCitizenRowsByOwners(addresses, chainSlug)

  const callerByAddress = useMemo(() => {
    const map = new Map<string, ForecastCaller>()
    for (const row of merged) map.set(row.voterAddress.toLowerCase(), row)
    return map
  }, [merged])

  const overlayPick = useMemo(() => {
    const map = new Map<string, string>()
    for (const row of overlays) {
      if (!row.removed && row.pick) map.set(row.address.toLowerCase(), row.pick)
    }
    return map
  }, [overlays])

  const rows = useMemo<CallerRow[]>(() => {
    const bettors = new Set(bettorKey ? bettorKey.split(',') : [])
    const pickByAddress = new Map<string, string | undefined>()
    for (const row of merged) {
      const address = row.voterAddress.toLowerCase()
      pickByAddress.set(
        address,
        overlayPick.get(address) ?? leadingPickLabel(row.allocation, labels)
      )
    }
    return addresses
      .map((address) => ({
        address,
        pick: pickByAddress.get(address),
        bet: bettors.has(address),
        votingPower: votingPowers[address] ?? 0,
      }))
      .sort((a, b) => b.votingPower - a.votingPower || a.address.localeCompare(b.address))
  }, [addresses, bettorKey, labels, merged, overlayPick, votingPowers])

  const heading = <h3 className={p.listTitle}>{FORECAST_COPY.callersHeading}</h3>

  if (rows.length === 0) {
    return (
      <div aria-busy={loading}>
        {heading}
        <p role="status" className={p.panelNote}>
          {loading
            ? 'Loading the predictions…'
            : failed
            ? 'The predictions did not load.'
            : FORECAST_COPY.callersEmpty}
        </p>
        {failed && !loading && (
          <button
            type="button"
            className={`${p.link} ${TOUCH}`}
            onClick={() => setRosterTick((tick) => tick + 1)}
          >
            Try again
          </button>
        )}
      </div>
    )
  }

  return (
    <div className={p.group}>
      <div className={p.line}>
        {heading}
        <span>{FORECAST_COPY.callersCount(rows.length)}</span>
      </div>
      <ul className={`${p.people} ${SCROLL_LIST}`}>
        {rows.map((row) => {
          const owner = citizens.get(row.address)
          const consensusCitizen = owner
            ? undefined
            : citizenFromCaller(callerByAddress.get(row.address))
          return (
            <li key={row.address} className={p.person}>
              <span className="min-w-0 flex-1">
                <CitizenIdentity
                  address={row.address}
                  citizen={owner ?? consensusCitizen?.citizen}
                  fallbackName={owner ? undefined : consensusCitizen?.fallbackName}
                />
                <span className={p.personNote}>
                  {row.pick ? row.pick : FORECAST_COPY.backedWithEth}
                  {row.pick && row.bet ? ', and bet ETH' : ''}
                </span>
              </span>
              <span className={`${p.num} shrink-0`}>
                {formatVotingPower(row.votingPower)}
                <span className="sr-only"> {FORECAST_COPY.votingPower}</span>
              </span>
            </li>
          )
        })}
      </ul>
      <p className={p.panelNote}>The number is each person’s voting power.</p>
      {failed && !loading && (
        <p className={p.panelNote} role="status">
          Some predictions did not load.{' '}
          <button
            type="button"
            className={p.inline}
            onClick={() => setRosterTick((tick) => tick + 1)}
          >
            Try again
          </button>
        </p>
      )}
    </div>
  )
}
