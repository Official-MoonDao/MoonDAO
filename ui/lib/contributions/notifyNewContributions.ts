// Posts a Discord notification for each NEW community contribution submitted
// through the Community Circle Google Form.
//
// Why this exists / how it works:
//   Contributions are submitted via an external Google Form that writes rows to
//   a Google Sheet. The app only ever *reads* that sheet (see
//   `getSheetContributions`), so there is no server-side hook we can fire on
//   submit. Instead this module is polled on a schedule (a GitHub Actions cron
//   hits `/api/cron/contribution-notifications`), diffs the sheet against the
//   set of rows we've already announced, and posts a short summary of each new
//   one to the contributions channel (CONTRIBUTIONS_CHANNEL_ID), separate from
//   the #general feed used for citizens, teams, and jobs. The full write-up
//   stays on /contributions.
//
//   Dedup + first-run seeding live in Upstash Redis (the same store used for
//   citizen invites and rate limiting):
//     - `contributions:notified`        SET of already-announced row hashes
//     - `contributions:notified:seeded` flag set after the initial backfill
//   On the very first run we record older rows as "seen" WITHOUT posting, so
//   turning this on doesn't dump the entire historical backlog into Discord.
//   Rows inside FIRST_RUN_ANNOUNCE_WINDOW_MS stay unseen and are posted,
//   because this poller 307'd on apex moondao.com for months and never
//   announced anything. After that, only genuinely new rows are announced.
import { Redis } from '@upstash/redis'
import { CONTRIBUTIONS_CHANNEL_ID, DEPLOYED_ORIGIN, TEST_CHANNEL_ID } from 'const/config'
import crypto from 'crypto'
import { getSheetContributions, type Contribution } from '@/lib/contributions/getSheetContributions'
import { areaLabel } from '@/lib/contributions/onchain'

const NOTIFIED_SET_KEY = 'contributions:notified'
const SEEDED_FLAG_KEY = 'contributions:notified:seeded'

// First successful poll announces this much recent history and marks everything
// older as already seen. Fourteen days covers the submissions people are
// waiting on without replaying the sheet back to April.
export const FIRST_RUN_ANNOUNCE_WINDOW_MS = 14 * 24 * 60 * 60 * 1000

// Per-run lock so overlapping cron invocations can't both read the seen-set and
// double-post the same row (the gap between SMEMBERS and SADD). The release is a
// compare-and-delete keyed on a unique token, so a slow run can never delete a
// lock that a later run has already acquired.
const LOCK_KEY = 'contributions:notify:lock'
const LOCK_TTL_SECONDS = 120
const RELEASE_LOCK_SCRIPT =
  'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) else return 0 end'

// Cap posts per run so a sudden burst (or a misconfiguration) can't spam the
// channel or trip Discord's rate limiter. Anything beyond this is picked up on
// the next poll, since rows are only marked seen after a successful post.
const MAX_PER_RUN = 8

// Discord rejects messages whose `content` exceeds 2000 chars. Keep a margin so
// a single oversized submission can never become permanently un-postable and
// stall the queue.
const MAX_CONTENT_LENGTH = 1900

// Abort a hung Discord request so a single slow call can't run the whole cron
// past its function time limit.
const DISCORD_FETCH_TIMEOUT_MS = 10_000

// The contributions channel on mainnet. Other chains post to the test channel.
const NOTIFICATION_CHANNEL_ID =
  process.env.NEXT_PUBLIC_CHAIN === 'mainnet' ? CONTRIBUTIONS_CHANNEL_ID : TEST_CHANNEL_ID

export type NotifyResult = {
  ok: boolean
  /** Set when the run only seeded the dedup store (first run). */
  seeded?: boolean
  /** Number of contributions posted to Discord this run. */
  posted?: number
  /** Total contribution rows currently in the sheet. */
  total?: number
  /** New rows that remain unposted (deferred to the next run / failed). */
  pending?: number
  /** Set when another run held the lock and this invocation was skipped. */
  locked?: boolean
  /** Populated when ok is false. */
  reason?: string
}

let redisClient: Redis | null = null

export function getRedis(): Redis | null {
  if (redisClient) return redisClient
  const url = process.env.UPSTASH_REDIS_URL
  const token = process.env.UPSTASH_REDIS_TOKEN
  if (!url || !token) return null
  redisClient = new Redis({ url, token })
  return redisClient
}

// Stable per-row identity. Timestamp + wallet + description is unique enough to
// survive sheet re-ordering and never collides for distinct submissions.
function contributionKey(c: Contribution): string {
  return crypto
    .createHash('sha1')
    .update(`${c.timestamp}|${c.walletAddress}|${c.description}`)
    .digest('hex')
}

// Google Form / Sheets timestamps look like "10/6/2026 15:44:02" (24-hour,
// spreadsheet timezone). Returns UTC epoch ms, or null when the cell isn't a
// timestamp we can trust for the first-run window.
export function parseContributionTimestamp(timestamp: string): number | null {
  const match = timestamp
    .trim()
    .match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:\s*([AaPp][Mm]))?/)
  if (!match) return null

  const month = Number(match[1])
  const day = Number(match[2])
  const year = Number(match[3])
  let hour = Number(match[4])
  const minute = Number(match[5])
  const second = Number(match[6] ?? '0')
  const ampm = match[7]?.toLowerCase()

  if (ampm === 'pm' && hour < 12) hour += 12
  if (ampm === 'am' && hour === 12) hour = 0

  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    return null
  }

  const ms = Date.UTC(year, month - 1, day, hour, minute, second)
  const check = new Date(ms)
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null
  }
  return ms
}

export function isWithinAnnounceWindow(
  timestamp: string,
  nowMs: number,
  windowMs = FIRST_RUN_ANNOUNCE_WINDOW_MS
): boolean {
  const parsed = parseContributionTimestamp(timestamp)
  if (parsed == null) return false
  // A day of clock skew is fine. Far-future cells are bad data, not announcements.
  if (parsed > nowMs + 24 * 60 * 60 * 1000) return false
  return nowMs - parsed <= windowMs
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
  // that; this last guard keeps one bad row from failing forever and stalling
  // the queue.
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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function notifyNewContributions(): Promise<NotifyResult> {
  const redis = getRedis()
  if (!redis) {
    console.error(
      '[contribution-notify] Redis not configured (UPSTASH_REDIS_URL / UPSTASH_REDIS_TOKEN)'
    )
    return { ok: false, reason: 'redis-unconfigured' }
  }

  const lockToken = crypto.randomBytes(16).toString('hex')
  const acquired = await redis.set(LOCK_KEY, lockToken, {
    nx: true,
    ex: LOCK_TTL_SECONDS,
  })
  if (acquired !== 'OK') {
    // Another run is in flight; skip rather than risk a double-post.
    return { ok: true, locked: true, posted: 0 }
  }

  try {
    const contributions = await getSheetContributions()
    // `getSheetContributions` returns newest-first; post oldest-first so the
    // Discord feed reads chronologically.
    const ordered = [...contributions].reverse()
    const keys = ordered.map(contributionKey)

    let didSeed = false
    let seen: Set<string>
    const seeded = await redis.get(SEEDED_FLAG_KEY)
    if (!seeded) {
      // Only seed once we've actually read rows. `getSheetContributions()`
      // returns `[]` both for a genuinely empty sheet AND for a transient fetch
      // failure / momentarily-unset CSV URL; flipping the flag in that case
      // would make the next successful run dump the entire historical backlog.
      if (keys.length === 0) {
        return { ok: true, seeded: false, posted: 0, total: 0 }
      }
      const now = Date.now()
      const seedKeys = keys.filter((_, i) => !isWithinAnnounceWindow(ordered[i].timestamp, now))
      if (seedKeys.length > 0) {
        await redis.sadd(NOTIFIED_SET_KEY, seedKeys[0], ...seedKeys.slice(1))
      }
      await redis.set(SEEDED_FLAG_KEY, '1')
      didSeed = true
      // Use the keys we just wrote. Re-reading the set in this same call could
      // miss them and announce the backlog the seed exists to suppress.
      seen = new Set(seedKeys)
    } else {
      if (ordered.length === 0) {
        return { ok: true, seeded: false, posted: 0, total: 0 }
      }
      seen = new Set((await redis.smembers(NOTIFIED_SET_KEY)) as string[])
    }
    const newOnes: { c: Contribution; key: string }[] = []
    for (let i = 0; i < ordered.length; i++) {
      if (!seen.has(keys[i])) newOnes.push({ c: ordered[i], key: keys[i] })
    }

    let posted = 0
    for (const { c, key } of newOnes.slice(0, MAX_PER_RUN)) {
      const ok = await postToDiscord(buildContent(c))
      if (!ok) break // leave unseen so the next run retries
      await redis.sadd(NOTIFIED_SET_KEY, key)
      posted++
      await sleep(400) // be gentle with Discord's rate limiter
    }

    return {
      ok: true,
      seeded: didSeed,
      posted,
      total: keys.length,
      pending: Math.max(0, newOnes.length - posted),
    }
  } finally {
    try {
      await redis.eval(RELEASE_LOCK_SCRIPT, [LOCK_KEY], [lockToken])
    } catch (err) {
      console.warn('[contribution-notify] lock release failed:', err)
    }
  }
}
