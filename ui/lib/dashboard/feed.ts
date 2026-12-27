// Turns what happened across MoonDAO into one list of posts for the dashboard.
import type { ContributionEntry } from '@/lib/contributions/archive'
import type { MatchupAuthor } from '@/lib/contributions/matchupAuthors'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'
import type { TownHallSummary } from '@/lib/townhall/summaries'
import { youtubeId } from '@/lib/updates/kitHtml'
import type { FeedPost } from './types'

const BODY_MAX_CHARS = 400
/** People who join within this long of each other share a post. */
const JOINED_TOGETHER_MS = 7 * 24 * 60 * 60 * 1000
const FACES_MAX = 6

const still = (id: string) => `https://img.youtube.com/vi/${id}/hqdefault.jpg`

function clip(text: string): string {
  const clean = text.trim()
  return clean.length > BODY_MAX_CHARS
    ? `${clean.slice(0, BODY_MAX_CHARS).replace(/\s+\S*$/, '')}…`
    : clean
}

/** Someone's contribution, with a still when it links to a video. */
export function workPost(entry: ContributionEntry, author?: MatchupAuthor): FeedPost {
  const links = entry.links.filter((link) => /^https?:\/\//i.test(link))
  const video = links.find((link) => youtubeId(link))
  const body = clip(entry.description)
  // Older entries have no title of their own, only the start of the description.
  const repeats = body.startsWith(entry.title.replace(/…$/, '').trim())
  return {
    key: entry.key,
    kind: 'work',
    at: entry.createdAt * 1000,
    faces: [
      {
        name: author?.name ?? entry.name,
        image: author?.image ?? undefined,
        href: author?.profileUrl ?? undefined,
      },
    ],
    title: repeats ? undefined : entry.title,
    body,
    videoStill: video ? still(youtubeId(video)!) : undefined,
    href: video ?? links[0],
  }
}

export function townHallPost(summary: TownHallSummary): FeedPost {
  return {
    key: `townhall-${summary.id}`,
    kind: 'townhall',
    at: new Date(summary.publishedAt).getTime(),
    faces: [{ name: 'MoonDAO Town Hall', href: '/townhall' }],
    title: summary.title,
    videoStill: summary.videoId ? still(summary.videoId) : undefined,
    href: summary.videoId ? `https://www.youtube.com/watch?v=${summary.videoId}` : '/townhall',
  }
}

type Minted = { id: number | string; name?: string; image?: string; mintTimestamp?: number | null }

/** New citizens, with those who joined around the same time in one post. */
export function citizenPosts(citizens: Minted[]): FeedPost[] {
  const posts: FeedPost[] = []
  const joined = citizens
    .filter((c) => c.name && c.mintTimestamp)
    .sort((a, b) => Number(b.mintTimestamp) - Number(a.mintTimestamp))
  for (const c of joined) {
    const at = Number(c.mintTimestamp) * 1000
    const face = {
      name: c.name!,
      image: c.image || undefined,
      href: `/citizen/${generatePrettyLinkWithId(c.name!, c.id)}`,
    }
    const last = posts[posts.length - 1]
    if (last && last.at - at < JOINED_TOGETHER_MS && last.faces.length < FACES_MAX) {
      last.faces.push(face)
    } else {
      posts.push({ key: `citizens-${c.id}`, kind: 'citizens', at, faces: [face] })
    }
  }
  return posts
}

export function teamPosts(teams: (Minted & { description?: string })[]): FeedPost[] {
  return teams
    .filter((t) => t.name && t.mintTimestamp)
    .map((t) => ({
      key: `team-${t.id}`,
      kind: 'team' as const,
      at: Number(t.mintTimestamp) * 1000,
      faces: [{ name: t.name!, image: t.image || undefined, href: `/team/${t.id}` }],
      body: clip(t.description ?? ''),
    }))
}

/** Newest first. A post without a real date is left out. */
export function mergeFeed(posts: FeedPost[], limit: number): FeedPost[] {
  return posts
    .filter((post) => post.at > 0)
    .sort((a, b) => b.at - a.at)
    .slice(0, limit)
}
