import { HOME_RACES } from 'const/citizenHomeContent'
import { deprizeForecastHref, getDePrizeCompetition } from '@/lib/deprize/competitions'
import { fetchForecastConsensus } from '@/lib/deprize/fetchForecastConsensus'
import { orgById, projectById, SEED_ATLAS } from '@/lib/lunar-atlas'

const CHAIN = 'arbitrum'

export type HomeRaceContender = {
  projectId: string
  name: string
  /** Null when the vehicle already carries the company's name. */
  maker: string | null
  /** Share of Citizen forecasts from 0 to 1. Null until enough people have called it. */
  share: number | null
}

export type HomeRaceData = {
  id: number
  title: string
  href: string
  forecasters: number
  contenders: HomeRaceContender[]
}

async function readRace(id: number): Promise<HomeRaceData> {
  const race = getDePrizeCompetition(CHAIN, id)
  const outcomes = race.outcomes ?? []
  const consensus = await fetchForecastConsensus({
    chainSlug: CHAIN,
    deprizeId: id,
    outcomeCount: outcomes.length,
  })

  const contenders = outcomes
    .map((outcome, i) => {
      const project = projectById(SEED_ATLAS, outcome.projectId)
      const maker = project ? orgById(SEED_ATLAS, project.orgId)?.name : undefined
      const name = outcome.field ? 'Anyone else' : outcome.vehicleLabel ?? project?.name ?? ''
      return {
        projectId: outcome.projectId,
        name,
        maker: maker && maker !== name ? maker : null,
        share: consensus.revealed ? consensus.vector[i] ?? 0 : null,
      }
    })
    .sort((a, b) => (b.share ?? 0) - (a.share ?? 0))

  return {
    id,
    title: race.title,
    href: deprizeForecastHref(id, CHAIN),
    forecasters: consensus.participants,
    contenders,
  }
}

/** The three open Moon races with what Citizens currently forecast. Server only. */
export function readHomeRaces(): Promise<HomeRaceData[]> {
  return Promise.all(HOME_RACES.map((race) => readRace(race.id)))
}
