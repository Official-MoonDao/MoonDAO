export type DashboardProposal = {
  /** The MDP number, which is also its /project path. */
  id: number
  name: string
  stage: 'member-vote' | 'review' | 'funded'
}

export type DashboardEvent = { name: string; startAt: string; url: string }

type Person = { id: number; name: string; image?: string; mintTimestamp?: number | null }

/** What the dashboard shows, already cut down to size on the server. */
export type DashboardProps = {
  newestCitizens: Person[]
  newestTeams: Person[]
  newestListings: {
    id: number
    title: string
    image?: string
    teamId?: number
    timestamp?: number | null
  }[]
  newestJobs: { id: number; title: string; timestamp?: number | null }[]
  proposals: DashboardProposal[]
  /** The next event on the MoonDAO calendar; null if there isn't one or it can't be read. */
  nextEvent: DashboardEvent | null
  counts: {
    citizens: number
    countries: number
    teams: number
    jobs: number
    activeProjects: number
  }
}
