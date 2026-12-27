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
  /** This quarter's proposals: open to the member vote, and still with the Senate. */
  proposals: { open: number; inReview: number }
  /** The quarter new contributions land in, such as 20264; null if it can't be read. */
  contributionCycle: number | null
  /** The next event on the MoonDAO calendar; null if there isn't one or it can't be read. */
  nextEvent: DashboardEvent | null
  /** Zero means not known, and the number is left out. */
  counts: {
    citizens: number
    countries: number
    teams: number
    jobs: number
    activeProjects: number
  }
}
