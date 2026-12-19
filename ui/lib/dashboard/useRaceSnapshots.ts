import { useMemo } from 'react'
import useSWR from 'swr'
import {
  deprizeDetailHref,
  getDePrizeCompetition,
  getDePrizeRaceBinding,
} from '@/lib/deprize/competitions'
import { consensusQuery } from '@/lib/forecasts/consensusQuery'
import type { ForecastConsensus } from '@/lib/forecasts/consensusTypes'

// The public races live on Arbitrum; the testnet build mirrors them on Sepolia.
const CHAIN_SLUG = process.env.NEXT_PUBLIC_CHAIN === 'mainnet' ? 'arbitrum' : 'sepolia'
// Prize ids of the listed races, in the order /deprize shows them.
const RACE_IDS = [1, 2, 3]

export type RaceSnapshot = {
  deprizeId: number
  title: string
  /** The question the race settles, e.g. "Which commercial rover ... first?" */
  question: string
  href: string
  /** Crowd favorite; null until enough Citizens have predicted to reveal it. */
  leader: { label: string; share: number } | null
  participants: number
  /** What this wallet predicted; null when it has not (or is not a Citizen). */
  myPick: string | null
}

/** One Citizen's standing prediction in one race. */
export type RaceCall = {
  id: string
  name: string
  image?: string
  pick: string
  raceTitle: string
  href: string
  /** Unix milliseconds. */
  updatedAt: number
}

type Race = {
  deprizeId: number
  title: string
  question: string
  href: string
  labels: string[]
}

function listRaces(): Race[] {
  const races: Race[] = []
  for (const deprizeId of RACE_IDS) {
    const competition = getDePrizeCompetition(CHAIN_SLUG, deprizeId)
    const binding = getDePrizeRaceBinding(CHAIN_SLUG, deprizeId)
    if (!binding || competition.unlisted) continue
    const cut = competition.tagline.indexOf('?')
    races.push({
      deprizeId,
      title: competition.title,
      question: cut > 0 ? competition.tagline.slice(0, cut + 1) : competition.tagline,
      href: deprizeDetailHref(binding.sharedGoalId),
      labels: binding.outcomes.map((o) =>
        o.field ? 'Open Field' : o.vehicleLabel ?? 'Competitor'
      ),
    })
  }
  return races
}

function topIndex(values: number[]): number {
  let best = -1
  for (let i = 0; i < values.length; i++) {
    if (values[i] > 0 && (best < 0 || values[i] > values[best])) best = i
  }
  return best
}

async function loadConsensus(race: Race): Promise<ForecastConsensus | null> {
  try {
    const res = await fetch(
      consensusQuery({ chain: CHAIN_SLUG, deprizeId: race.deprizeId, outcomes: race.labels.length })
    )
    return res.ok ? ((await res.json()) as ForecastConsensus) : null
  } catch {
    return null
  }
}

/**
 * The open DePrize races with the Citizen crowd's favorite and this wallet's
 * own free prediction, from the cached consensus endpoint (no chain reads).
 * `races` is null while loading. One SWR key, so every dashboard card that
 * calls this shares a single round of requests.
 */
export function useRaceSnapshots(address?: string): {
  races: RaceSnapshot[] | null
  /** Every Citizen prediction across the open races, newest first. */
  calls: RaceCall[]
} {
  const { data } = useSWR(
    'dashboard-race-consensus',
    async () => {
      const races = listRaces()
      const results = await Promise.all(races.map(loadConsensus))
      return races.map((race, i) => ({ race, consensus: results[i] }))
    },
    { revalidateOnFocus: false, dedupingInterval: 60_000 }
  )

  // Memoized so consumers that key effects or memos on `calls` stay stable.
  const calls = useMemo(() => {
    const calls: RaceCall[] = []
    for (const { race, consensus } of data ?? []) {
      for (const caller of consensus?.leaderboard ?? []) {
        const pick = topIndex(caller.allocation)
        if (pick < 0 || !caller.citizenName || !caller.updatedAt) continue
        calls.push({
          id: `${race.deprizeId}-${caller.voterAddress}`,
          // Wallets without a Citizen come back named by their address.
          name: /^0x[0-9a-f]{40}$/i.test(caller.citizenName)
            ? `${caller.citizenName.slice(0, 6)}…${caller.citizenName.slice(-4)}`
            : caller.citizenName,
          image: caller.citizenImage,
          pick: race.labels[pick] ?? 'a competitor',
          raceTitle: race.title,
          href: race.href,
          updatedAt: caller.updatedAt * 1000,
        })
      }
    }
    return calls.sort((a, b) => b.updatedAt - a.updatedAt)
  }, [data])

  if (!data) return { races: null, calls }

  const me = address?.toLowerCase()
  return {
    calls,
    races: data.map(({ race, consensus }) => {
      const lead = consensus?.revealed ? topIndex(consensus.vector) : -1
      const mine = me
        ? consensus?.leaderboard.find((c) => c.voterAddress.toLowerCase() === me)
        : undefined
      const pick = mine ? topIndex(mine.allocation) : -1
      return {
        deprizeId: race.deprizeId,
        title: race.title,
        question: race.question,
        href: race.href,
        leader:
          lead >= 0 && consensus
            ? { label: race.labels[lead] ?? 'Competitor', share: consensus.vector[lead] }
            : null,
        participants: consensus?.participants ?? 0,
        myPick: pick >= 0 ? race.labels[pick] ?? null : null,
      }
    }),
  }
}
