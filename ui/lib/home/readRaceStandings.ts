/** Server-side only (getStaticProps). */
import { HOME_RACES } from 'const/citizenHomeContent'
import { getDePrizeRaceBinding } from '@/lib/deprize/competitions'
import { orNull } from './orNull'
import { raceLeaders, type RaceLeader } from './raceLeaders'
import { readRacePrices } from './readRacePrices'

export type RaceStanding = {
  contenders: string[]
  /** Null when the market could not be read, or nobody is ahead yet. */
  leaders: RaceLeader[] | null
}
export type RaceStandings = Record<number, RaceStanding>

const outcomesOf = (deprizeId: number) =>
  getDePrizeRaceBinding('arbitrum', deprizeId)?.outcomes ?? []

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

/** Who the prize markets favor right now. The homepage links to the Arbitrum prizes. */
export async function readRaceStandings(): Promise<RaceStandings> {
  const entries = await Promise.all(
    HOME_RACES.map(async ({ id, name }): Promise<[number, RaceStanding]> => {
      const contenders = outcomesOf(id)
        .filter((outcome) => !outcome.field)
        .map((outcome) => outcome.vehicleLabel ?? outcome.projectId)
      return [id, { contenders, leaders: await orNull(readLeaders(id), `${name} odds`) }]
    })
  )
  return Object.fromEntries(entries)
}
