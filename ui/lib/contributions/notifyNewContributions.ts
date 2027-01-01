// Shared pieces of the Discord note for a new contribution: the message text, the
// Redis client used to announce each row once, and the post itself. The submit
// form calls `/api/contributions/notify`, which puts them together. Notes go to
// the contributions channel (CONTRIBUTIONS_CHANNEL_ID), separate from the
// #general feed used for citizens, teams, and jobs.
import { Redis } from '@upstash/redis'
import { CONTRIBUTIONS_CHANNEL_ID, DEPLOYED_ORIGIN, TEST_CHANNEL_ID } from 'const/config'
import type { Contribution } from '@/lib/contributions/getSheetContributions'
import { areaLabel } from '@/lib/contributions/onchain'

// Discord rejects messages whose `content` exceeds 2000 chars. Keep a margin so
// a single oversized submission can never become permanently un-postable.
const MAX_CONTENT_LENGTH = 1900

// Abort a hung Discord request so a single slow call can't run the route past
// its function time limit.
const DISCORD_FETCH_TIMEOUT_MS = 10_000

// The contributions channel on mainnet. Other chains post to the test channel.
const NOTIFICATION_CHANNEL_ID =
  process.env.NEXT_PUBLIC_CHAIN === 'mainnet' ? CONTRIBUTIONS_CHANNEL_ID : TEST_CHANNEL_ID

let redisClient: Redis | null = null

export function getRedis(): Redis | null {
  if (redisClient) return redisClient
  const url = process.env.UPSTASH_REDIS_URL
  const token = process.env.UPSTASH_REDIS_TOKEN
  if (!url || !token) return null
  redisClient = new Redis({ url, token })
  return redisClient
}

function truncate(text: string, max: number): string {
  const t = text.trim()
  if (t.length <= max) return t
  const slice = t.slice(0, max - 1).trimEnd()
  const space = slice.lastIndexOf(' ')
  const cut = space > max * 0.6 ? slice.slice(0, space) : slice
  return `${cut.trimEnd()}…`
}

// One Discord line. Strip the characters that would break the bold wrapper.
function oneLine(text: string): string {
  return text.replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim()
}

// A one-line headline. Titled submissions use the title. Older form rows have
// no title, so use the first real sentence of the description and leave the
// rest on the contributions page. A tiny first fragment such as "Dr." is not
// the sentence.
const SUMMARY_MAX = 160
const MIN_SENTENCE = 16

function firstSentence(text: string): string {
  const clean = oneLine(text)
  if (!clean) return ''
  const re = /[.!?](?=\s|$)/g
  let match: RegExpExecArray | null
  while ((match = re.exec(clean))) {
    const end = match.index + 1
    if (end >= MIN_SENTENCE || end === clean.length) {
      return truncate(clean.slice(0, end), SUMMARY_MAX)
    }
  }
  return truncate(clean, SUMMARY_MAX)
}

function contributorLabel(c: Contribution): string {
  const name = oneLine(c.name || '')
  if (name && name !== 'Anonymous') return truncate(name, 80)
  if (c.walletAddress) return `${c.walletAddress.slice(0, 6)}…${c.walletAddress.slice(-4)}`
  return 'Someone'
}

// Sheet rows store "Label (e.g., examples)". Onchain rows store a short code.
function summaryArea(area: string): string {
  const label = areaLabel(area.trim()).replace(/\s*\(e\.g\.[^)]*\)/gi, '')
  return truncate(oneLine(label), 120)
}

function summaryLine(c: Contribution): string {
  const headline = c.title?.trim()
    ? truncate(oneLine(c.title), SUMMARY_MAX)
    : firstSentence(c.description)
  const area = summaryArea(c.area || '')
  if (headline && area) return `**${headline}** · ${area}`
  if (headline) return `**${headline}**`
  return area
}

// Discord unfurls every bare http(s) URL into a preview card, which turns a
// single announcement into a wall of embeds. Wrapping a URL in angle brackets
// (`<https://…>`) keeps it clickable but suppresses the preview. Applies to any
// URL anywhere in the message, including links pasted into the description and
// masked `[text](url)` links. Already-bracketed URLs are left as-is.
const URL_PATTERN = /<?(https?:\/\/[^\s<>]+)>?/g
const TRAILING_PUNCTUATION = /[.,;:!?'"*_~]+$/

export function suppressLinkPreviews(text: string): string {
  return text.replace(URL_PATTERN, (_match, rawUrl: string) => {
    let url = rawUrl
    let trailing = ''
    // Peel sentence punctuation / markdown off the end so "see https://x.com."
    // doesn't swallow the period. Drop a closing paren only when it's
    // unbalanced, so wiki-style URLs like `.../Foo_(bar)` survive but the paren
    // closing a masked link `[text](url)` stays outside the brackets.
    for (;;) {
      const punct = url.match(TRAILING_PUNCTUATION)
      if (punct) {
        trailing = punct[0] + trailing
        url = url.slice(0, -punct[0].length)
        continue
      }
      if (url.endsWith(')')) {
        const opens = (url.match(/\(/g) || []).length
        const closes = (url.match(/\)/g) || []).length
        if (closes > opens) {
          trailing = ')' + trailing
          url = url.slice(0, -1)
          continue
        }
      }
      break
    }
    return `<${url}>${trailing}`
  })
}

export function buildContent(c: Contribution): string {
  const lines = [`## New contribution from **${contributorLabel(c)}**`]
  const summary = summaryLine(c)
  if (summary) lines.push(summary)
  lines.push(`Read it → ${DEPLOYED_ORIGIN}/contributions`)
  const content = suppressLinkPreviews(lines.join('\n'))
  // Discord rejects content over 2000 characters. A summary is capped well under
  // that; this last guard keeps one bad row from failing forever.
  return content.length > MAX_CONTENT_LENGTH
    ? `${content.slice(0, MAX_CONTENT_LENGTH - 1).trimEnd()}…`
    : content
}

export async function postToDiscord(content: string): Promise<boolean> {
  const token = process.env.DISCORD_BOT_TOKEN
  if (!token) {
    console.error('[contribution-notify] DISCORD_BOT_TOKEN not set')
    return false
  }
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), DISCORD_FETCH_TIMEOUT_MS)
  try {
    const resp = await fetch(
      `https://discord.com/api/v10/channels/${NOTIFICATION_CHANNEL_ID}/messages`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bot ${token}`,
        },
        // `allowed_mentions: { parse: [] }` disables ALL mention parsing so an
        // attacker-controlled form field (name/area/description/links) can't
        // make the bot ping @everyone/@here or arbitrary roles/users.
        body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
        signal: controller.signal,
      }
    )
    if (!resp.ok) {
      const body = await resp.text().catch(() => '')
      console.error(`[contribution-notify] Discord post failed (${resp.status}): ${body}`)
      return false
    }
    return true
  } catch (err) {
    console.error('[contribution-notify] Discord post error:', err)
    return false
  } finally {
    clearTimeout(timeout)
  }
}
