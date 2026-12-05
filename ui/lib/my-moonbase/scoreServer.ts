/**
 * Scores a saved base, on the server.
 *
 * Nothing the browser says is counted. The layout is the one saved to the
 * account, the picks are read from the Forecasts table and the live markets,
 * and how long each pick has been held is the timestamp the chain put on it.
 *
 * Server only.
 */
import type { Redis } from '@upstash/redis'
import { DEFAULT_CHAIN_V5, FORECASTS_TABLE_NAMES } from 'const/config'
import { SEED_ATLAS } from '@/lib/lunar-atlas/seed'
import { tablelandQueryEndpoint } from '@/lib/tableland/endpoint'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { readBaseByOwner } from './baseStore'
import { analyzeBase, assetRoles } from './operations'
import { raceBooks, type RaceBook } from './picks'
import { computeBaseScore, type BaseScore } from './score'
import { scoredPicks, tallyCrowd, type Crowd } from './scorePicks'
import { crowdCacheKey } from './scoreStore'
import { readVisitorPicks } from './serverPicks'
import { publicBaseName } from './share'
import { placeableAssetIds, sanitizeIncomingLayout } from './storedLayout'

const READ_TIMEOUT_MS = 6_000
const CROWD_CACHE_SECONDS = 300
const WALLET_RE = /^0x[0-9a-f]{40}$/

const ASSET_IDS = placeableAssetIds(SEED_ATLAS)
const ROLES = assetRoles(SEED_ATLAS.sharedGoals)

async function tablelandRows(chainId: number, statement: string): Promise<any[]> {
  const res = await fetch(
    `${tablelandQueryEndpoint(chainId)}?statement=${encodeURIComponent(statement)}`,
    { signal: AbortSignal.timeout(READ_TIMEOUT_MS) }
  )
  // This gateway answers an empty result with 200 and []. Others answer 404.
  if (res.status === 404) return []
  if (!res.ok) throw new Error(`forecast read failed: ${res.status}`)
  const rows = await res.json()
  if (!Array.isArray(rows)) throw new Error('forecast read returned no rows array')
  return rows
}

function parseCrowd(raw: unknown): Crowd | null {
  let value = raw
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value)
    } catch {
      return null
    }
  }
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Crowd) : null
}

async function readCrowd(
  redis: Redis,
  chainId: number,
  table: string,
  books: readonly RaceBook[]
): Promise<Crowd> {
  const cached = parseCrowd(await redis.get(crowdCacheKey()).catch(() => null))
  if (cached) return cached
  const voteIds = books.map((book) => book.voteId).join(',')
  const rows = await tablelandRows(
    chainId,
    `SELECT voteId, vote FROM ${table} WHERE voteId IN (${voteIds})`
  )
  const crowd = tallyCrowd(
    rows.map((row) => ({ voteId: Number(row?.voteId), vote: row?.vote })),
    books
  )
  await redis.set(crowdCacheKey(), JSON.stringify(crowd), { ex: CROWD_CACHE_SECONDS }).catch(() => {})
  return crowd
}

export type ScoredBase = {
  id: string
  /** Safe to show to anyone. */
  name: string
  percent: number
  races: number
  totalRaces: number
  score: BaseScore
}

/**
 * Null when the wallet has no saved base. Throws when the predictions could
 * not be read: a score built on half of them would be wrong, not low.
 */
export async function scoreSavedBase(
  redis: Redis,
  owner: string,
  nowMs = Date.now()
): Promise<ScoredBase | null> {
  const wallet = owner.toLowerCase()
  // The wallet goes into a SQL statement.
  if (!WALLET_RE.test(wallet)) return null
  const saved = await readBaseByOwner(redis, wallet)
  const layout = saved ? sanitizeIncomingLayout(saved.layout, ASSET_IDS) : null
  if (!saved || !layout) return null

  const chain = DEFAULT_CHAIN_V5
  const chainSlug = getChainSlug(chain)
  const table = FORECASTS_TABLE_NAMES[chainSlug] as string | undefined
  if (!table) throw new Error('no forecasts table on this chain')
  const books = raceBooks(chainSlug, SEED_ATLAS.sharedGoals)

  const [backed, ownRows, crowd] = await Promise.all([
    readVisitorPicks(redis, wallet),
    tablelandRows(
      chain.id,
      `SELECT voteId, vote, timestamp FROM ${table} WHERE address = '${wallet}'`
    ),
    readCrowd(redis, chain.id, table, books),
  ])
  if (!backed) throw new Error('could not read predictions')

  // Hardware the builder no longer backs is an empty lot, and does no job.
  // Only when every source was read: see `VisitorPicks.complete`.
  const backedIds = new Set(backed.picks.map((pick) => pick.projectId))
  const inactiveIds = new Set<string>()
  if (backed.complete) {
    for (const item of layout.items) {
      if (item.kind === 'asset' && !backedIds.has(item.ref)) inactiveIds.add(item.id)
    }
  }
  const report = analyzeBase(layout, {
    rolesOf: (ref) => ROLES.get(ref),
    nameOf: () => '',
    inactiveIds,
  })

  const picks = scoredPicks({
    books,
    backed: backed.picks,
    rows: ownRows.map((row) => ({
      voteId: Number(row?.voteId),
      vote: row?.vote,
      timestamp: Number(row?.timestamp) || 0,
    })),
    crowd,
    nowSeconds: nowMs / 1000,
  })
  const score = computeBaseScore({
    operationalPercent: report.percent,
    picks,
    totalRaces: books.length,
  })
  return {
    id: saved.id,
    name: publicBaseName(layout.name, process.env.TOUCHDOWN_NAME_BLOCKLIST),
    percent: report.percent,
    races: score.picks.length,
    totalRaces: books.length,
    score,
  }
}
