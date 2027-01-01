//server-side only
import { Redis } from '@upstash/redis'
import { randomBytes } from 'crypto'
import {
  DEAL_CHANGED,
  DEAL_DELETED,
  PITCH_TOKEN,
  companyKey,
  publicPitch,
  soldOutPackages,
  type Deal,
  type DealInput,
  type PackageId,
  type PublicPitch,
} from './deals'

// The subset of the Upstash client this module uses, so tests can pass a fake.
export type DealRedis = {
  hgetall<T>(key: string): Promise<Record<string, T> | null>
  hget<T>(key: string, field: string): Promise<T | null>
  hset(key: string, values: Record<string, unknown>): Promise<unknown>
  hdel(key: string, ...fields: string[]): Promise<unknown>
  hincrby(key: string, field: string, by: number): Promise<number>
  eval(script: string, keys: string[], args: string[]): Promise<unknown>
}

export function getDealRedis(): DealRedis | null {
  const url = process.env.UPSTASH_REDIS_URL
  const token = process.env.UPSTASH_REDIS_TOKEN
  if (!url || !token) return null
  return new Redis({ url, token }) as unknown as DealRedis
}

// Previews and local dev share the production database, so keys carry the
// environment. Otherwise a test edit would change a real deal.
function keys() {
  const prefix = `sponsor-deals:v1:${process.env.VERCEL_ENV || 'development'}`
  return { deals: `${prefix}:deals`, tokens: `${prefix}:tokens`, views: `${prefix}:views` }
}

export type DealWithViews = Deal & { views: number }

// Starts with a letter: Upstash turns values that look like numbers into numbers.
const newId = () => `d${randomBytes(8).toString('hex')}`

export class DealConflict extends Error {}

// Checks the version and writes in one step, so two saves cannot both pass.
// An empty new value deletes the deal.
export const SWAP_DEAL_SCRIPT = `
local current = redis.call('HGET', KEYS[1], ARGV[1])
if not current then return 0 end
if cjson.decode(current).updatedAt ~= tonumber(ARGV[2]) then return 0 end
if ARGV[3] == '' then
  redis.call('HDEL', KEYS[1], ARGV[1])
else
  redis.call('HSET', KEYS[1], ARGV[1], ARGV[3])
end
return 1`

async function swapDeal(redis: DealRedis, saved: Deal, next: Deal | null): Promise<void> {
  const swapped = await redis.eval(
    SWAP_DEAL_SCRIPT,
    [keys().deals],
    [saved.id, String(saved.updatedAt), next ? JSON.stringify(next) : '']
  )
  if (Number(swapped) !== 1) throw new DealConflict(DEAL_CHANGED)
}

export async function listDeals(redis: DealRedis): Promise<DealWithViews[]> {
  const { deals, views } = keys()
  const [stored, counts] = await Promise.all([
    redis.hgetall<Deal>(deals),
    redis.hgetall<number>(views),
  ])
  return Object.values(stored ?? {})
    .map((deal) => ({ ...deal, views: Number(counts?.[deal.id] ?? 0) }))
    .sort((a, b) => a.company.localeCompare(b.company))
}

/**
 * Creates a deal, or replaces the one with this id. `seenUpdatedAt` is the
 * version the operator was looking at, so two people cannot silently
 * overwrite each other.
 */
export async function saveDeal(
  redis: DealRedis,
  input: DealInput,
  existing?: { id: string; seenUpdatedAt: number },
  now = Date.now()
): Promise<Deal> {
  const { deals } = keys()
  if (!existing) {
    const deal: Deal = {
      ...input,
      id: newId(),
      createdAt: now,
      updatedAt: now,
    }
    await redis.hset(deals, { [deal.id]: deal })
    return deal
  }
  const saved = await redis.hget<Deal>(deals, existing.id)
  if (!saved) throw new DealConflict(DEAL_DELETED)
  if (saved.updatedAt !== existing.seenUpdatedAt) {
    throw new DealConflict(DEAL_CHANGED)
  }
  if (saved.pitchToken && !input.pitch) {
    throw new DealConflict('Turn off the pitch page before you clear its pitch.')
  }
  const deal: Deal = {
    ...input,
    id: saved.id,
    createdAt: saved.createdAt,
    updatedAt: Math.max(now, saved.updatedAt + 1),
    ...(saved.pitchToken ? { pitchToken: saved.pitchToken } : {}),
  }
  await swapDeal(redis, saved, deal)
  return deal
}

/** Adds new companies. One that is already in the pipeline is left alone. */
export async function importDeals(
  redis: DealRedis,
  inputs: DealInput[],
  now = Date.now()
): Promise<{ added: number; skipped: number }> {
  const known = new Set((await listDeals(redis)).map((deal) => companyKey(deal.company)))
  const fresh = inputs.filter((input) => !known.has(companyKey(input.company)))
  if (fresh.length > 0) {
    await redis.hset(
      keys().deals,
      Object.fromEntries(
        fresh.map((input) => {
          const id = newId()
          return [id, { ...input, id, createdAt: now, updatedAt: now }]
        })
      )
    )
  }
  return { added: fresh.length, skipped: inputs.length - fresh.length }
}

/**
 * Turns the pitch page on or off. Turning it off kills the old link for good.
 * Turning it on checks `seenUpdatedAt`, so nobody publishes a pitch they have
 * not read. Turning it off never does: it has to work from an old screen too.
 */
export async function setPitchLive(
  redis: DealRedis,
  id: string,
  live: boolean,
  seenUpdatedAt?: number,
  now = Date.now()
): Promise<Deal> {
  const { deals, tokens } = keys()
  const saved = await redis.hget<Deal>(deals, id)
  if (!saved) throw new DealConflict(DEAL_DELETED)
  if (live && seenUpdatedAt !== undefined && saved.updatedAt !== seenUpdatedAt) {
    throw new DealConflict(DEAL_CHANGED)
  }
  if (live && !saved.pitch) {
    throw new DealConflict('Write the pitch first. It is the part they will read.')
  }
  if (live === Boolean(saved.pitchToken)) return saved
  const { pitchToken: oldToken, ...rest } = saved
  const updatedAt = Math.max(now, saved.updatedAt + 1)
  if (!live) {
    const deal: Deal = { ...rest, updatedAt }
    await swapDeal(redis, saved, deal)
    await redis.hdel(tokens, oldToken!)
    return deal
  }
  const deal: Deal = { ...rest, updatedAt, pitchToken: randomBytes(24).toString('base64url') }
  await redis.hset(tokens, { [deal.pitchToken!]: id })
  await swapDeal(redis, saved, deal)
  return deal
}

/** Deletes the deal the operator was looking at. A newer version is kept. */
export async function deleteDeal(
  redis: DealRedis,
  id: string,
  seenUpdatedAt: number
): Promise<void> {
  const { deals, tokens, views } = keys()
  const saved = await redis.hget<Deal>(deals, id)
  if (!saved) return
  if (saved.updatedAt !== seenUpdatedAt) throw new DealConflict(DEAL_CHANGED)
  await swapDeal(redis, saved, null)
  if (saved.pitchToken) await redis.hdel(tokens, saved.pitchToken)
  await redis.hdel(views, id)
}

async function dealForToken(redis: DealRedis, token: unknown): Promise<Deal | null> {
  if (typeof token !== 'string' || !PITCH_TOKEN.test(token)) return null
  const { deals, tokens } = keys()
  const id = await redis.hget<string>(tokens, token)
  if (id == null) return null
  const deal = await redis.hget<Deal>(deals, String(id))
  // The deal has the last word, in case turning a page on or off stopped halfway.
  return deal?.pitchToken === token && deal.pitch ? deal : null
}

export async function readPitch(redis: DealRedis, token: unknown): Promise<PublicPitch | null> {
  const deal = await dealForToken(redis, token)
  return deal ? publicPitch(deal) : null
}

export type PitchPage = {
  pitch: PublicPitch
  /** Sponsorships other companies have sold out on this prize. */
  taken: PackageId[]
}

/** A live pitch for its page. Of the other deals, only `taken` leaves here. */
export async function readPitchPage(redis: DealRedis, token: unknown): Promise<PitchPage | null> {
  const deal = await dealForToken(redis, token)
  if (!deal) return null
  const stored = await redis.hgetall<Deal>(keys().deals)
  const others = Object.values(stored ?? {}).filter((other) => other.id !== deal.id)
  return { pitch: publicPitch(deal), taken: soldOutPackages(deal.prize, others) }
}

/**
 * For the pitch page's server side. `failed` means storage did not answer,
 * which says nothing about whether the link is good.
 */
export async function loadPitchPage(
  token: unknown,
  redis: DealRedis | null = getDealRedis()
): Promise<{ page: PitchPage | null; failed: boolean }> {
  try {
    return { page: redis ? await readPitchPage(redis, token) : null, failed: false }
  } catch (error) {
    // Storage errors quote the command, which holds the link's token.
    console.error('[partnerships/for] storage request failed:', (error as Error)?.name)
    return { page: null, failed: true }
  }
}

/**
 * Adds one to the count for a live page. The count is not linked to a reader.
 * The rate limiter on the route that calls this briefly keeps an IP address.
 */
export async function countPitchView(redis: DealRedis, token: unknown): Promise<boolean> {
  const deal = await dealForToken(redis, token)
  if (!deal) return false
  await redis.hincrby(keys().views, deal.id, 1)
  return true
}
