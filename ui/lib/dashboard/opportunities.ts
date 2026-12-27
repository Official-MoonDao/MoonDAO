import type { NextStepKey } from './nextStep'
import type { DashboardProps, ProposalPreview } from './types'

export type Opportunity = {
  key: string
  /** What kind of thing it is, in a word or two. */
  label: string
  title: string
  detail: string
  href: string
  image?: string
  /** A logo is shown whole; a photo fills its frame. */
  logo?: boolean
  /** Shown big in place of a picture. */
  figure?: string
  /** A date to show as a calendar page in place of a picture. */
  date?: string
}

export const OPPORTUNITIES_SHOWN = 7

const SOON_MS = 7 * 24 * 60 * 60 * 1000

/** $10,000 as $10K, so it fits on a small card. */
const shortUsd = (n: number) => (n >= 1000 && n % 500 === 0 ? `$${n / 1000}K` : `$${n}`)

/** "A", "A and B" or "A, B and 2 more". */
export function listNames(proposals: ProposalPreview[]): string {
  const names = proposals.map((p) => p.name)
  if (names.length <= 2) return names.join(' and ')
  return `${names[0]}, ${names[1]} and ${names.length - 2} more`
}

/**
 * What a citizen could take up now, most pressing first. Whatever is pinned
 * at the top of the page is left out, and so is anything with nothing in it.
 */
export function opportunities({
  pinned,
  voting,
  canVote,
  proposals,
  project,
  inviteReward,
  pitch,
  nextEvent,
  jobs,
  listings,
  claimableQuests,
  frankSeatOpen,
  now,
}: {
  pinned: NextStepKey
  voting: boolean
  canVote: boolean
  proposals: DashboardProps['proposals']
  project: DashboardProps['project']
  /** In dollars, such as "$20"; null while it isn't known. */
  inviteReward: string | null
  /** Null when pitches are closed. */
  pitch: { deadline: string; budgetUsd: number | null; maxUsd: number } | null
  nextEvent: DashboardProps['nextEvent']
  jobs: DashboardProps['jobs']
  listings: DashboardProps['listings']
  claimableQuests: number
  frankSeatOpen: boolean
  now: number
}): Opportunity[] {
  const jobCards = jobs.map((job) => ({
    key: `job-${job.id}`,
    label: 'Job',
    title: job.title,
    detail: job.detail,
    href: `/jobs/${job.id}`,
    image: job.team?.image,
    logo: true,
  }))
  const listingCards = listings.map((listing) => ({
    key: `listing-${listing.id}`,
    label: 'Marketplace',
    title: listing.title,
    detail: listing.price,
    href: `/marketplace/${listing.id}`,
    image: listing.image,
  }))
  const eventAt = nextEvent ? new Date(nextEvent.startAt).getTime() : 0
  const event = nextEvent &&
    eventAt > now && {
      key: 'event',
      label: 'Event',
      title: nextEvent.name,
      detail: new Date(eventAt).toLocaleString(undefined, {
        weekday: 'long',
        hour: 'numeric',
        minute: '2-digit',
      }),
      href: nextEvent.url,
      date: nextEvent.startAt,
    }
  const soon = eventAt - now <= SOON_MS

  const cards: (Opportunity | false | null | undefined)[] = [
    voting &&
      proposals.open.length > 0 &&
      pinned !== 'vote' &&
      (canVote
        ? {
            key: 'vote',
            label: 'Vote',
            title: 'Vote on proposals',
            detail: listNames(proposals.open),
            href: '/projects',
            figure: String(proposals.open.length),
          }
        : {
            key: 'vote',
            label: 'Vote',
            title: 'Get a vote',
            detail: 'Voting is open. Lock MOONEY to take part.',
            href: '/lock',
            figure: String(proposals.open.length),
          }),
    soon && event,
    pitch &&
      pinned !== 'pitch' && {
        key: 'pitch',
        label: 'Funding',
        title: 'Get your project funded',
        detail: `Up to $${pitch.maxUsd.toLocaleString('en-US')} each. Pitch by ${pitch.deadline}.`,
        href: '/proposals',
        figure: shortUsd(pitch.budgetUsd ?? pitch.maxUsd),
      },
    claimableQuests > 0 && {
      key: 'quests',
      label: 'Quests',
      title: 'Claim your XP',
      detail: `${claimableQuests} ${claimableQuests === 1 ? 'quest' : 'quests'} ready`,
      href: '/quests',
      figure: String(claimableQuests),
    },
    proposals.inReview.length > 0 &&
      (proposals.inReview.length === 1
        ? {
            key: 'review',
            label: 'New proposal',
            title: proposals.inReview[0].name,
            detail: 'With the Senate now',
            href: `/project/${proposals.inReview[0].mdp}`,
            figure: '1',
          }
        : {
            key: 'review',
            label: 'New proposals',
            title: 'See what people are pitching',
            detail: listNames(proposals.inReview),
            href: '/projects',
            figure: String(proposals.inReview.length),
          }),
    jobCards[0],
    {
      key: 'invite',
      label: 'Invite',
      title: 'Bring a friend to MoonDAO',
      detail: `They get a free month. You get ${inviteReward ?? 'paid'} if they stay.`,
      href: '/invite',
      figure: inviteReward ?? 'Free',
    },
    project && {
      key: 'project',
      label: 'Project',
      title: project.name,
      detail: `Funded in ${project.funded}`,
      href: `/project/${project.mdp}`,
      figure: project.funded.split(' ')[0],
    },
    frankSeatOpen && {
      key: 'frank',
      label: 'Flight',
      title: 'Win the seat beside Frank White',
      detail: 'A balloon flight 25 km up',
      href: '/updates/frank-white-seat-to-near-space#how-the-community-picks-franks-seatmate',
      image: '/assets/home-frank-flight.webp',
    },
    listingCards[0],
    !soon && event,
    ...jobCards.slice(1),
    ...listingCards.slice(1),
  ]
  return cards.filter((card): card is Opportunity => !!card).slice(0, OPPORTUNITIES_SHOWN)
}
