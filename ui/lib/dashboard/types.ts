export type DashboardEvent = { name: string; startAt: string; url: string }

/** Someone or something with a name, a picture and a page. */
export type Face = { name: string; image?: string; href?: string }

/** One post in the feed. */
export type FeedPost = {
  key: string
  kind: 'work' | 'townhall' | 'citizens' | 'team' | 'news' | 'announcement' | 'backing'
  /** Unix milliseconds. */
  at: number
  faces: Face[]
  /** People counted but not named. */
  others?: number
  title?: string
  body?: string
  /** Discord text, which may name these people as <@id>. */
  mentions?: { id: string; username?: string; global_name?: string }[]
  picture?: string
  /** The picture is a still from the video it links to. */
  video?: boolean
  href?: string
}

export type ProposalPreview = { mdp: number; name: string }
/** `funded` is the quarter, such as "Q4 2026". */
export type ProjectPreview = ProposalPreview & { funded: string }
export type JobPreview = { id: number; title: string; detail: string; team?: Face }
export type ListingPreview = { id: number; title: string; price: string; image?: string }

/** What the dashboard shows, already cut down to size on the server. */
export type DashboardProps = {
  feed: FeedPost[]
  jobs: JobPreview[]
  listings: ListingPreview[]
  /** This quarter's proposals: open to the member vote, and still with the Senate. */
  proposals: { open: ProposalPreview[]; inReview: ProposalPreview[] }
  /** One of the projects under way, a different one each day. */
  project: ProjectPreview | null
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
