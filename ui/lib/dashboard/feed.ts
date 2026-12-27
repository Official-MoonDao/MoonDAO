// Turns what happened across MoonDAO into one list of posts for the dashboard.
import type { ContributionEntry } from '@/lib/contributions/archive'
import type { MatchupAuthor } from '@/lib/contributions/matchupAuthors'
import type { DiscordMessage } from '@/lib/discord/announcements'
import type { MissionInfo, RecentDonation } from '@/lib/mission/recentDonations'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'
import type { TownHallSummary } from '@/lib/townhall/summaries'
import { youtubeId } from '@/lib/updates/kitHtml'
import type { UpdateMeta } from '@/lib/updates/types'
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
    picture: video ? still(youtubeId(video)!) : undefined,
    video: !!video,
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
    picture: summary.videoId ? still(summary.videoId) : undefined,
    video: !!summary.videoId,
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

/** An article or a newsletter issue. */
export function newsPost(entry: UpdateMeta): FeedPost {
  return {
    key: `news-${entry.slug}`,
    kind: 'news',
    at: new Date(entry.date).getTime(),
    faces: [{ name: 'MoonDAO', href: '/news' }],
    title: entry.title,
    body: clip(entry.description),
    picture: entry.image || undefined,
    href: entry.externalUrl || `/updates/${entry.slug}`,
  }
}

const DISCORD_MEDIA = /^https:\/\/(cdn\.discordapp\.com|media\.discordapp\.net)\//

/** Null for a message with nothing to show, such as one whose text the bot can't read. */
export function announcementPost(message: DiscordMessage, guildId: string): FeedPost | null {
  const { author, embeds = [], attachments = [] } = message
  const text = (message.content ?? '')
    .replace(/@(everyone|here)\b/g, '')
    .replace(/\n+/g, '\n')
    .trim()
  const video = embeds.map((e) => e.url ?? '').find((url) => youtubeId(url))
  const image = [
    ...attachments.filter((a) => a.content_type?.startsWith('image/')).map((a) => a.url),
    ...embeds.flatMap((e) => [e.image?.url, e.thumbnail?.url]),
  ].find((url) => url && DISCORD_MEDIA.test(url))
  const body = text || (embeds[0]?.description ?? '')
  const title = text ? undefined : embeds[0]?.title
  if (!body && !title && !image && !video) return null
  return {
    key: `announcement-${message.id}`,
    kind: 'announcement',
    at: new Date(message.timestamp).getTime(),
    faces: [
      {
        name: author?.global_name || author?.username || 'MoonDAO',
        image: author?.avatar
          ? `https://cdn.discordapp.com/avatars/${author.id}/${author.avatar}.png?size=128`
          : undefined,
      },
    ],
    title,
    body,
    mentions: message.mentions?.map(({ id, username, global_name }) => ({
      id,
      username,
      global_name,
    })),
    picture: image ?? (video ? still(youtubeId(video)!) : undefined),
    video: !image && !!video,
    href:
      !image && video
        ? video
        : `https://discord.com/channels/${guildId}/${message.channel_id}/${message.id}`,
  }
}

/** Leaves out test payments of next to nothing. */
const MIN_BACKING_WEI = 10n ** 14n

/**
 * People who backed the same mission around the same time share a post. Only
 * citizens are named, as on the mission's own page.
 */
export function backingPosts(
  donations: RecentDonation[],
  missions: Record<string, MissionInfo>,
  authors: Record<string, MatchupAuthor>
): FeedPost[] {
  const groups: { mission: RecentDonation; at: number; wallets: Set<string> }[] = []
  for (const donation of [...donations].sort((a, b) => b.timestamp - a.timestamp)) {
    if (!missions[donation.projectId] || BigInt(donation.amountWei) < MIN_BACKING_WEI) continue
    const group = groups.find(
      (g) =>
        g.mission.projectId === donation.projectId && g.at - donation.timestamp < JOINED_TOGETHER_MS
    )
    const wallet = donation.from.toLowerCase()
    if (group) group.wallets.add(wallet)
    else {
      groups.push({ mission: donation, at: donation.timestamp, wallets: new Set([wallet]) })
    }
  }
  return groups.map(({ mission, at, wallets }) => {
    const { name, image } = missions[mission.projectId]
    const citizens = [...wallets]
      .map((wallet) => authors[wallet])
      .filter((author) => author?.profileUrl)
      .slice(0, FACES_MAX)
    const others = wallets.size - citizens.length
    return {
      key: `backing-${mission.projectId}-${at}`,
      kind: 'backing',
      at,
      faces: citizens.length
        ? citizens.map((c) => ({
            name: c.name,
            image: c.image ?? undefined,
            href: c.profileUrl ?? undefined,
          }))
        : [{ name: others === 1 ? 'A supporter' : `${others} supporters`, image }],
      others: citizens.length ? others : 0,
      title: name,
      href: `/mission/${mission.missionId}`,
    }
  })
}

/**
 * Newest first, up to a limit. The latest of each kind always makes the cut,
 * so a busy week of one kind can't push the rest out. A post without a real
 * date is left out.
 */
export function mergeFeed(posts: FeedPost[], limit: number): FeedPost[] {
  const newest = (a: FeedPost, b: FeedPost) => b.at - a.at
  const sorted = posts.filter((post) => post.at > 0).sort(newest)
  const latest = sorted.filter((post, i) => sorted.findIndex((p) => p.kind === post.kind) === i)
  const rest = sorted.filter((post) => !latest.includes(post))
  return [...latest, ...rest].slice(0, limit).sort(newest)
}
