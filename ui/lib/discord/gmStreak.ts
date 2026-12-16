import type { Redis } from '@upstash/redis'

// Keys are written by gm-bot/src/store.ts.
const GM_STREAKS_KEY = 'gm:streaks'
const gmUserKey = (userId: string) => `gm:user:${userId}`

const USER_ID_RE = /^\d{17,20}$/

type GmRecord = { streak: number; best: number; last: string; total: number }

function utcDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10)
}

function previousDay(day: string): string {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() - 1)
  return utcDay(date.getTime())
}

function parseRecord(raw: Record<string, unknown> | null): GmRecord | null {
  if (!raw || raw.last == null) return null
  return {
    streak: Number(raw.streak) || 0,
    best: Number(raw.best) || 0,
    last: String(raw.last),
    total: Number(raw.total) || 0,
  }
}

/** A streak stays live until a full UTC day passes without a gm. */
export function liveGmStreak(record: GmRecord | null, nowMs: number): number {
  if (!record) return 0
  const today = utcDay(nowMs)
  return record.last === today || record.last === previousDay(today) ? record.streak : 0
}

export async function gmStreakMessage(redis: Redis, userId: string, nowMs: number) {
  if (!USER_ID_RE.test(userId)) return 'Could not find that member.'
  const record = parseRecord(await redis.hgetall<Record<string, unknown>>(gmUserKey(userId)))
  if (!record) return `<@${userId}> hasn't said gm in #gm yet.`
  const streak = liveGmStreak(record, nowMs)
  return `<@${userId}> is on a **${streak}-day** gm streak 🌞 (best ${record.best}, ${record.total} gms total)`
}

export async function gmLeaderboardEmbed(redis: Redis, nowMs: number, limit = 10) {
  const ranked = await redis.zrange<string[]>(GM_STREAKS_KEY, 0, limit * 5 - 1, { rev: true })
  const records = await Promise.all(
    ranked.map(async (userId) => ({
      userId,
      record: parseRecord(await redis.hgetall<Record<string, unknown>>(gmUserKey(userId))),
    }))
  )
  const lines = records
    .map(({ userId, record }) => ({ userId, streak: liveGmStreak(record, nowMs) }))
    .filter(({ streak }) => streak > 0)
    .slice(0, limit)
    .map(
      ({ userId, streak }, i) =>
        `${i + 1}. <@${userId}> — ${streak} ${streak === 1 ? 'day' : 'days'}`
    )

  return {
    title: '🌞 GM streaks',
    description: lines.length ? lines.join('\n') : 'No live streaks yet. Say gm in #gm!',
  }
}
