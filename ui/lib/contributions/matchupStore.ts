// Upstash Redis storage for the head-to-head contribution matchup prototype.
// The v2 keys hold picks on in-app contributions (ids like `chain:12`); the
// unversioned keys from the Google Sheet prototype are left alone.
//
// Keys:
//   contrib-vote:v2:wins                 HASH contributionId -> matchups won
//   contrib-vote:v2:matchups             HASH contributionId -> matchups judged
//   contrib-vote:v2:log                  LIST of JSON picks {voter, winner, loser, ts}
//                                     ("Neither" logs winner: null, losers: [a, b])
//   contrib-vote:v2:flags                HASH contributionId -> distinct voters who flagged it
//   contrib-vote:v2:flaggers:<id>        SET of voters who flagged that contribution
//   contrib-vote:v2:flag-log             LIST of JSON flags {voter, contribution, reason, ts}
//   contrib-vote:v2:judges:<id>          SET of voters who judged that contribution
//   contrib-vote:v2:judges-backfilled    set once the judge sets were rebuilt from the log
//   contrib-vote:v2:issued:<matchupId>   JSON {a, b, voter}, expires after an hour
//   contrib-vote:v2:voter:<id>:pairs     SET of pair keys this voter has judged
//   contrib-vote:v2:voter:<id>:pick-times ZSET pair key -> time of the pick (ms)
//   contrib-vote:v2:voter:<id>:skipped   SET of pair keys this voter skipped
//   contrib-vote:v2:voter:<id>:day:<d>   picks this voter made on UTC day d
//   contrib-vote:v2:voter:<id>:skips:<d> skips this voter used on UTC day d
//   contrib-vote:v2:revisions            HASH contribution key -> JSON {hash, rev}; an edit
//                                     bumps rev, which gives the entry a fresh id
//
// A pick must reference a matchup the server issued to the same voter, and an
// issued matchup can be used once, so a client can't vote on arbitrary pairs
// or replay a pick.
import { Redis } from '@upstash/redis'
import crypto from 'crypto'
import {
  ENTRY_CAP_WINDOW_MS,
  MAX_SKIPS_PER_DAY,
  MAX_VOTES_PER_DAY,
  pairKey,
  type FlagReason,
  type GateOutcome,
  type MatchupStats,
  type Revision,
} from './matchups'

const WINS_KEY = 'contrib-vote:v2:wins'
const MATCHUPS_KEY = 'contrib-vote:v2:matchups'
const LOG_KEY = 'contrib-vote:v2:log'
const FLAGS_KEY = 'contrib-vote:v2:flags'
const FLAG_LOG_KEY = 'contrib-vote:v2:flag-log'
const REVISIONS_KEY = 'contrib-vote:v2:revisions'
const ISSUED_TTL_SECONDS = 60 * 60
const DAY_TTL_SECONDS = 2 * 24 * 60 * 60

type IssuedMatchup = { a: string; b: string; voter: string }

let redisClient: Redis | null = null

export function getMatchupRedis(): Redis | null {
  if (redisClient) return redisClient
  const url = process.env.UPSTASH_REDIS_URL
  const token = process.env.UPSTASH_REDIS_TOKEN
  if (!url || !token) return null
  redisClient = new Redis({ url, token })
  return redisClient
}

const issuedKey = (id: string) => `contrib-vote:v2:issued:${id}`
const pairsKey = (voter: string) => `contrib-vote:v2:voter:${voter}:pairs`
// Each pick with its time, so evaluations can be counted from a given date.
const pickTimesKey = (voter: string) => `contrib-vote:v2:voter:${voter}:pick-times`
const skippedKey = (voter: string) => `contrib-vote:v2:voter:${voter}:skipped`
const flaggersKey = (id: string) => `contrib-vote:v2:flaggers:${id}`
const judgesKey = (id: string) => `contrib-vote:v2:judges:${id}`
const JUDGES_BACKFILLED_KEY = 'contrib-vote:v2:judges-backfilled'
const dayKey = (voter: string, now = new Date()) =>
  `contrib-vote:v2:voter:${voter}:day:${now.toISOString().slice(0, 10)}`
const skipsKey = (voter: string, now = new Date()) =>
  `contrib-vote:v2:voter:${voter}:skips:${now.toISOString().slice(0, 10)}`

const GATE_TTL_SECONDS = 180 * 24 * 60 * 60
const gateKey = (now = new Date()) => `contrib-vote:v2:gate:${now.toISOString().slice(0, 10)}`
const gateVotersKey = (now = new Date()) =>
  `contrib-vote:v2:gate-voters:${now.toISOString().slice(0, 10)}`

/**
 * Tallies one page visit by what the gate decided, per UTC day, so we can tell
 * "nobody came" from "people came and were turned away". Counts only: nothing
 * identifies a visitor who was turned away. Allowed Citizens also go into a
 * HyperLogLog, which gives a distinct count per day.
 */
export async function recordGateOutcome(redis: Redis, outcome: GateOutcome, voter?: string) {
  const pipeline = redis.pipeline()
  pipeline.hincrby(gateKey(), outcome, 1)
  pipeline.expire(gateKey(), GATE_TTL_SECONDS)
  if (outcome === 'allowed' && voter) {
    pipeline.pfadd(gateVotersKey(), voter)
    pipeline.expire(gateVotersKey(), GATE_TTL_SECONDS)
  }
  await pipeline.exec()
}

function toCounts(raw: Record<string, unknown> | null): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(raw || {})) out[k] = Number(v) || 0
  return out
}

export async function getRevisions(redis: Redis): Promise<Record<string, Revision>> {
  const raw = await redis.hgetall<Record<string, Revision | string>>(REVISIONS_KEY)
  const out: Record<string, Revision> = {}
  for (const [key, value] of Object.entries(raw || {})) {
    const v = typeof value === 'string' ? JSON.parse(value) : value
    if (v && typeof v.hash === 'string') out[key] = { hash: v.hash, rev: Number(v.rev) || 0 }
  }
  return out
}

export async function saveRevisions(redis: Redis, changed: Record<string, Revision>) {
  const fields = Object.fromEntries(
    Object.entries(changed).map(([key, value]) => [key, JSON.stringify(value)])
  )
  if (Object.keys(fields).length > 0) await redis.hset(REVISIONS_KEY, fields)
}

export async function getMatchupStats(redis: Redis): Promise<MatchupStats> {
  const [wins, matchups, flags] = await Promise.all([
    redis.hgetall<Record<string, unknown>>(WINS_KEY),
    redis.hgetall<Record<string, unknown>>(MATCHUPS_KEY),
    redis.hgetall<Record<string, unknown>>(FLAGS_KEY),
  ])
  return {
    wins: toCounts(wins),
    matchups: toCounts(matchups),
    flags: toCounts(flags),
  }
}

type LoggedPick = { voter: string; winner: string | null; loser?: string; losers?: string[] }

// The judge sets started with this code; picks made before it are only in the
// log. Rebuild the sets from the log once (SADD is idempotent, so picks saved
// meanwhile are safe). A crashed run releases its claim after five minutes.
let judgesBackfilled = false
async function ensureJudgesBackfilled(redis: Redis) {
  if (judgesBackfilled) return
  if ((await redis.get(JUDGES_BACKFILLED_KEY)) === 'done') {
    judgesBackfilled = true
    return
  }
  const claimed = await redis.set(JUDGES_BACKFILLED_KEY, 'running', { nx: true, ex: 300 })
  if (!claimed) return
  const log = await redis.lrange<LoggedPick | string>(LOG_KEY, 0, -1)
  const judges = new Map<string, Set<string>>()
  for (const raw of log) {
    const p: LoggedPick = typeof raw === 'string' ? JSON.parse(raw) : raw
    if (!p?.voter) continue
    const ids = p.winner ? [p.winner, p.loser] : p.losers || []
    for (const id of ids) {
      if (!id) continue
      if (!judges.has(id)) judges.set(id, new Set())
      judges.get(id)!.add(p.voter)
    }
  }
  if (judges.size > 0) {
    const pipeline = redis.pipeline()
    judges.forEach((voters, id) => {
      const [first, ...rest] = Array.from(voters)
      pipeline.sadd(judgesKey(id), first, ...rest)
    })
    await pipeline.exec()
  }
  await redis.set(JUDGES_BACKFILLED_KEY, 'done')
  judgesBackfilled = true
}

/** Distinct voters who judged each of `ids`. */
export async function getVoterCounts(redis: Redis, ids: string[]): Promise<Record<string, number>> {
  await ensureJudgesBackfilled(redis)
  if (ids.length === 0) return {}
  const pipeline = redis.pipeline()
  for (const id of ids) pipeline.scard(judgesKey(id))
  const counts = await pipeline.exec<number[]>()
  return Object.fromEntries(ids.map((id, i) => [id, Number(counts[i]) || 0]))
}

/** Picks this voter has made since `sinceMs`. */
export async function countPicksSince(
  redis: Redis,
  voter: string,
  sinceMs: number
): Promise<number> {
  return Number(await redis.zcount(pickTimesKey(voter), sinceMs, '+inf')) || 0
}

export async function getVoterState(
  redis: Redis,
  voter: string,
  /** Count `picksSince` from this time (ms); null counts every pick. */
  sinceMs: number | null = null
): Promise<{
  /** Pairs not to offer again: judged or skipped. */
  judgedPairs: Set<string>
  /** Every pick this voter has made, all time. */
  picksTotal: number
  /** Picks made since `sinceMs`. */
  picksSince: number
  votesToday: number
  skipsToday: number
  /** Pair keys of the picks made in the last `ENTRY_CAP_WINDOW_MS`. */
  recentPairs: string[]
}> {
  const [pairs, skipped, today, skips, since, recent] = await Promise.all([
    redis.smembers(pairsKey(voter)),
    redis.smembers(skippedKey(voter)),
    redis.get<number>(dayKey(voter)),
    redis.get<number>(skipsKey(voter)),
    sinceMs == null ? null : redis.zcount(pickTimesKey(voter), sinceMs, '+inf'),
    redis.zrange<string[]>(pickTimesKey(voter), Date.now() - ENTRY_CAP_WINDOW_MS, '+inf', {
      byScore: true,
    }),
  ])
  return {
    judgedPairs: new Set([...(pairs as string[]), ...(skipped as string[])]),
    picksTotal: pairs.length,
    picksSince: since ?? pairs.length,
    votesToday: Number(today) || 0,
    skipsToday: Number(skips) || 0,
    recentPairs: (recent as string[]).map(String),
  }
}

export async function issueMatchup(
  redis: Redis,
  voter: string,
  a: string,
  b: string
): Promise<string> {
  const id = crypto.randomUUID()
  const value: IssuedMatchup = { a, b, voter }
  await redis.set(issuedKey(id), JSON.stringify(value), {
    ex: ISSUED_TTL_SECONDS,
  })
  return id
}

export type PickChoice = string | 'neither' | null

export type RecordPickResult =
  | { ok: true; votesToday: number; skipsToday: number; contributionIds: [string, string] }
  | { ok: false; status: number; message: string }

// `choice` is the winning contribution id, 'neither' (both count as a loss),
// or null for a skip: nothing is counted, but it uses one of the day's skips
// and the voter doesn't get that pair again.
// `ignoreDailyLimit` is a development-only override; picks past the limit
// still count toward votesToday so they show up as e.g. 12 / 10.
export async function recordPick(
  redis: Redis,
  voter: string,
  matchupId: string,
  choice: PickChoice,
  options: { ignoreDailyLimit?: boolean } = {}
): Promise<RecordPickResult> {
  const raw = await redis.getdel<IssuedMatchup | string>(issuedKey(matchupId))
  const issued: IssuedMatchup | null = typeof raw === 'string' ? JSON.parse(raw) : raw
  if (!issued || issued.voter !== voter) {
    return {
      ok: false,
      status: 410,
      message: 'This matchup expired or was already used. Load a new one.',
    }
  }
  const contributionIds: [string, string] = [issued.a, issued.b]

  const today = dayKey(voter)
  const skipsDay = skipsKey(voter)
  if (choice === null) {
    const skipsToday = await redis.incr(skipsDay)
    if (skipsToday === 1) await redis.expire(skipsDay, DAY_TTL_SECONDS)
    if (skipsToday > MAX_SKIPS_PER_DAY) {
      // Put the matchup back so the voter can still answer it.
      await Promise.all([
        redis.decr(skipsDay),
        redis.set(issuedKey(matchupId), JSON.stringify(issued), { ex: ISSUED_TTL_SECONDS }),
      ])
      return {
        ok: false,
        status: 429,
        message: `You've used your ${MAX_SKIPS_PER_DAY} skips today. Pick one, or Neither.`,
      }
    }
    await redis.sadd(skippedKey(voter), pairKey(issued.a, issued.b))
    const votesToday = Number(await redis.get<number>(today)) || 0
    return { ok: true, votesToday, skipsToday, contributionIds }
  }

  if (choice !== 'neither' && choice !== issued.a && choice !== issued.b) {
    return { ok: false, status: 400, message: 'Winner is not in this matchup.' }
  }

  const votesToday = await redis.incr(today)
  if (votesToday === 1) await redis.expire(today, DAY_TTL_SECONDS)
  if (votesToday > MAX_VOTES_PER_DAY && !options.ignoreDailyLimit) {
    await redis.decr(today)
    return {
      ok: false,
      status: 429,
      message: `You've made ${MAX_VOTES_PER_DAY} picks today. Come back tomorrow.`,
    }
  }

  const pipeline = redis.pipeline()
  pipeline.hincrby(MATCHUPS_KEY, issued.a, 1)
  pipeline.hincrby(MATCHUPS_KEY, issued.b, 1)
  pipeline.sadd(pairsKey(voter), pairKey(issued.a, issued.b))
  pipeline.zadd(pickTimesKey(voter), { score: Date.now(), member: pairKey(issued.a, issued.b) })
  pipeline.sadd(judgesKey(issued.a), voter)
  pipeline.sadd(judgesKey(issued.b), voter)
  if (choice === 'neither') {
    pipeline.lpush(
      LOG_KEY,
      JSON.stringify({ voter, winner: null, losers: [issued.a, issued.b], ts: Date.now() })
    )
  } else {
    const loser = choice === issued.a ? issued.b : issued.a
    pipeline.hincrby(WINS_KEY, choice, 1)
    pipeline.lpush(LOG_KEY, JSON.stringify({ voter, winner: choice, loser, ts: Date.now() }))
  }
  await pipeline.exec()

  const skipsToday = Number(await redis.get<number>(skipsDay)) || 0
  return { ok: true, votesToday, skipsToday, contributionIds }
}

// One flag per voter per contribution. Flags go to the Senate for review and
// don't change scores, so they can't be used to bury a competitor.
export async function recordFlag(
  redis: Redis,
  voter: string,
  contributionId: string,
  reason: FlagReason
): Promise<{ alreadyFlagged: boolean }> {
  const added = await redis.sadd(flaggersKey(contributionId), voter)
  if (!added) return { alreadyFlagged: true }
  const pipeline = redis.pipeline()
  pipeline.hincrby(FLAGS_KEY, contributionId, 1)
  pipeline.lpush(
    FLAG_LOG_KEY,
    JSON.stringify({ voter, contribution: contributionId, reason, ts: Date.now() })
  )
  await pipeline.exec()
  return { alreadyFlagged: false }
}
