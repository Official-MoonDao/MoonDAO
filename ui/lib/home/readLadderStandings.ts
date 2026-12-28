/** Server-side only (getStaticProps). */
import { CAPABILITY_LADDER, type DePrizeLadderKey } from '@/lib/deprize/capabilityLadder'
import {
  deprizeDetailHref,
  deprizeForecastHref,
  findDePrizeIdForGoal,
  getDePrizeRaceBinding,
} from '@/lib/deprize/competitions'
import { projectById, SEED_ATLAS, sharedGoalById } from '@/lib/lunar-atlas'
import { orNull } from './orNull'
import { raceLeaders, type RaceLeader } from './raceLeaders'
import { readRacePrices } from './readRacePrices'

export type RaceStanding = {
  contenders: string[]
  /** Null when there is no market, it could not be read, or nobody is ahead yet. */
  leaders: RaceLeader[] | null
  /** Where the free prediction for this race is. */
  href: string
  /** Whether the prize has a market. */
  open: boolean
}

export type LadderStandings = Record<DePrizeLadderKey, RaceStanding>

/** The homepage links to the Arbitrum prizes. */
const CHAIN = 'arbitrum'

const outcomesOf = (deprizeId: number) => getDePrizeRaceBinding(CHAIN, deprizeId)?.outcomes ?? []

async function readLeaders(deprizeId: number): Promise<RaceLeader[] | null> {
  const outcomes = outcomesOf(deprizeId)
  const prices = await readRacePrices(deprizeId, outcomes.length)
  if (!prices) return null
  return raceLeaders(
    outcomes.map((outcome) =>
      outcome.field ? 'Any other team' : outcome.vehicleLabel ?? outcome.projectId
    ),
    prices
  )
}

type Rung = (typeof CAPABILITY_LADDER)[number]

/** Everything about a race that is known without reading the market. */
function plannedStanding(rung: Rung): RaceStanding {
  const goalId = rung.sharedGoalId ?? ''
  const id = findDePrizeIdForGoal(CHAIN, goalId)
  if (id !== undefined) {
    return {
      contenders: outcomesOf(id)
        .filter((outcome) => !outcome.field)
        .map((outcome) => outcome.vehicleLabel ?? outcome.projectId),
      leaders: null,
      href: deprizeForecastHref(id, CHAIN),
      open: true,
    }
  }
  return {
    contenders: (sharedGoalById(SEED_ATLAS, goalId)?.projectIds ?? []).map(
      (projectId) => projectById(SEED_ATLAS, projectId)?.name ?? projectId
    ),
    leaders: null,
    href: deprizeDetailHref(goalId),
    open: false,
  }
}

/** Every race on the ladder, with who the prize market favors right now. */
export async function readLadderStandings(): Promise<LadderStandings> {
  const entries = await Promise.all(
    CAPABILITY_LADDER.map(async (rung) => {
      const planned = plannedStanding(rung)
      const id = findDePrizeIdForGoal(CHAIN, rung.sharedGoalId ?? '')
      const leaders = id === undefined ? null : await orNull(readLeaders(id), `${rung.label} odds`)
      return [rung.key, { ...planned, leaders }] as const
    })
  )
  return Object.fromEntries(entries) as LadderStandings
}
