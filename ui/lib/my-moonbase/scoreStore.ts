/**
 * Base Scores and their boards, on the site's existing Upstash Redis.
 *
 *   <prefix>:h              hash         share id -> JSON { name, score, percent, races, at }
 *   <prefix>:listed         set          share ids whose builder joined the leaderboard
 *   <prefix>:z:all          sorted set   share id -> current score
 *   <prefix>:z:w:<week>     sorted set   share id -> best score that week
 *
 * A base is on a board only once its builder joins: a share link is otherwise
 * reached only by whoever was given it. Members are share ids, never wallets,
 * so a board row can link to its base without naming anyone.
 *
 * Only the production deployment uses the live prefix (isLiveBoard, shared
 * with the game leaderboards and the base store).
 *
 * Server only.
 */
import { Ratelimit } from '@upstash/ratelimit'
import type { Redis } from '@upstash/redis'
import { isLiveBoard } from '@/lib/touchdown/leaderboardStore'
import { isBaseId } from './share'

export const BOARD_SIZE = 25
const WEEK_TTL_SECONDS = 5 * 7 * 24 * 60 * 60

export type ScoreBoardName = 'week' | 'all'

export type ScoreMeta = {
  name: string
  score: number
  /** Operational %, 0 to 100. */
  percent: number
  /** Races with a pick. */
  races: number
  /** When it was scored, in ms. */
  at: number
}

export type BoardRow = { id: string; name: string; score: number; percent: number; races: number }

function prefix(env: Record<string, string | undefined> = process.env): string {
  return `moonbase:score:${isLiveBoard(env) ? 'prod' : 'dev'}`
}

const metaKey = () => `${prefix()}:h`
const listedKey = () => `${prefix()}:listed`
const boardKey = (board: ScoreBoardName, week: number) =>
  board === 'all' ? `${prefix()}:z:all` : `${prefix()}:z:w:${week}`

export function crowdCacheKey(): string {
  return `${prefix()}:crowd`
}

/** Scoring reads a wallet's predictions each time, so it is kept to a few a minute. */
export function scoreLimiter(redis: Redis): Ratelimit {
  return new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(20, '10 m'),
    prefix: `${prefix()}:rl`,
  })
}

function parseMeta(raw: unknown): ScoreMeta | null {
  let value = raw
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value)
    } catch {
      return null
    }
  }
  const meta = value as Partial<ScoreMeta> | null
  if (!meta || typeof meta !== 'object') return null
  if (typeof meta.name !== 'string' || !Number.isFinite(meta.score)) return null
  return {
    name: meta.name,
    score: Number(meta.score),
    percent: Number(meta.percent) || 0,
    races: Number(meta.races) || 0,
    at: Number(meta.at) || 0,
  }
}

export async function readScoreMeta(redis: Redis, id: string): Promise<ScoreMeta | null> {
  if (!isBaseId(id)) return null
  return parseMeta(await redis.hget(metaKey(), id))
}

export async function isListed(redis: Redis, id: string): Promise<boolean> {
  return (await redis.sismember(listedKey(), id)) === 1
}

/**
 * Keeps the latest score for a base. When `listed`, it goes on both boards:
 * the all-time board holds the base as it stands, the week's holds its best.
 * When not, it is taken off them.
 */
export async function recordScore(
  redis: Redis,
  id: string,
  meta: ScoreMeta,
  listed: boolean,
  week: number
): Promise<void> {
  const all = boardKey('all', week)
  const weekly = boardKey('week', week)
  await redis.hset(metaKey(), { [id]: JSON.stringify(meta) })
  if (!listed) {
    await Promise.all([redis.srem(listedKey(), id), redis.zrem(all, id), redis.zrem(weekly, id)])
    return
  }
  await Promise.all([
    redis.sadd(listedKey(), id),
    redis.zadd(all, { score: meta.score, member: id }),
    redis.zadd(weekly, { gt: true }, { score: meta.score, member: id }),
  ])
  await redis.expire(weekly, WEEK_TTL_SECONDS)
}

/** The place `score` holds on a board: one more than the number of strictly better scores. */
export async function rankOn(
  redis: Redis,
  board: ScoreBoardName,
  week: number,
  score: number
): Promise<{ rank: number; total: number; ahead: number | null }> {
  const key = boardKey(board, week)
  const [better, total, next] = await Promise.all([
    redis.zcount(key, `(${score}`, '+inf'),
    redis.zcard(key),
    // The nearest strictly better score: what it takes to move up a place.
    redis.zrange<(string | number)[]>(key, `(${score}`, '+inf', {
      byScore: true,
      offset: 0,
      count: 1,
      withScores: true,
    }),
  ])
  const ahead = next.length >= 2 && Number.isFinite(Number(next[1])) ? Number(next[1]) : null
  return { rank: better + 1, total, ahead }
}

export async function readScoreBoard(
  redis: Redis,
  board: ScoreBoardName,
  week: number
): Promise<{ top: BoardRow[]; total: number }> {
  const key = boardKey(board, week)
  const [flat, total] = await Promise.all([
    redis.zrange<(string | number)[]>(key, 0, BOARD_SIZE - 1, { rev: true, withScores: true }),
    redis.zcard(key),
  ])
  const ids: string[] = []
  const scores: number[] = []
  for (let i = 0; i + 1 < flat.length; i += 2) {
    ids.push(String(flat[i]))
    scores.push(Number(flat[i + 1]))
  }
  if (!ids.length) return { top: [], total: 0 }
  const metas = await redis.hmget<Record<string, unknown>>(metaKey(), ...ids)
  const top = ids.flatMap((id, i) => {
    const meta = parseMeta(metas?.[id])
    // A row with nothing to call it is a base whose record was removed.
    if (!meta) return []
    return [{ id, name: meta.name, score: scores[i], percent: meta.percent, races: meta.races }]
  })
  return { top, total }
}
