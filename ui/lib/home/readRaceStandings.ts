/** Server-side only (getStaticProps). */
import { HOME_RACES } from 'const/citizenHomeContent'
import { getDePrizeRaceBinding } from '@/lib/deprize/competitions'
import { DePrizeState, MarketStage } from '@/lib/deprize/constants'
import { readServerMarket } from '@/lib/deprize/serverMarket'
import { arbitrum } from '@/lib/rpc/chains'
import { orNull } from './orNull'
import { raceLeaders, type RaceLeader } from './raceLeaders'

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
  const market = await readServerMarket({
    chainSlug: 'arbitrum',
    chainId: arbitrum.id,
    deprizeId,
    numOutcomes: outcomes.length,
    registryState: DePrizeState.OPEN,
  })
  if (!market || market.resolved || market.stage !== MarketStage.Running) return null
  return raceLeaders(
    outcomes.map((outcome) =>
      outcome.field ? 'Any other team' : outcome.vehicleLabel ?? outcome.projectId
    ),
    market.marginalPrices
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
