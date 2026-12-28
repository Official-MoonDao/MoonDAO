import { Redis } from '@upstash/redis'
import { randomUUID } from 'crypto'
import { europeSignupFlag, type PrivateProfileInput } from './shared'

/**
 * Server-only storage for off-chain citizen profiles.
 *
 * Uses its own database (EUROPE_REDIS_URL / EUROPE_REDIS_TOKEN), which must be
 * in an EU region. It never falls back to the shared Redis: if it is missing in
 * production, the signup stays closed.
 */

export const DRAFT_TTL_SECONDS = 30 * 24 * 60 * 60

const PROFILES = 'europe:profiles'
const DRAFT_INDEX = 'europe:drafts'
const draftKey = (userId: string) => `europe:draft:${userId}`

export type PrivateDraft = PrivateProfileInput & {
  wallet: string
  photo: boolean
  country: string | null
  noticeVersion: string
  /** The email is one they sign in with, so we know it is theirs. */
  emailVerified: boolean
  createdAt: number
  updatedAt: number
}

export type StoredProfile = PrivateProfileInput & {
  status: 'active'
  wallet: string
  photoId: string | null
  country: string | null
  noticeVersion: string
  /** The email is one they sign in with, so we know it is theirs. */
  emailVerified: boolean
  createdAt: number
  updatedAt: number
  /** We put this address on the newsletter; it was not there before. */
  kitAdded: boolean
  /** Notice key -> unix seconds when it was sent. */
  sent: Record<string, number>
  /** Notice key -> how often the mail server said the address doesn't exist. */
  refused?: Record<string, number>
  /** Cancelling clears the on-chain date, so this is when we first saw it gone. Unix seconds. */
  endedAt?: number
}

/** Kept after erasure so the token is never offered on-chain editing. */
export type ErasedProfile = { status: 'erased'; erasedAt: number }

export type ProfileRecord = StoredProfile | ErasedProfile

/** The few Redis commands used here, so tests can run without a server. */
export type ProfileDb = {
  get<T>(key: string): Promise<T | null>
  setex(key: string, seconds: number, value: unknown): Promise<unknown>
  /** Resolves to null when `nx` is set and the key already exists. */
  set(key: string, value: unknown, options: { nx: true; ex: number }): Promise<unknown>
  del(key: string): Promise<unknown>
  sadd(key: string, member: string): Promise<unknown>
  srem(key: string, member: string): Promise<unknown>
  smembers(key: string): Promise<string[]>
  hget<T>(key: string, field: string): Promise<T | null>
  hset(key: string, values: Record<string, unknown>): Promise<unknown>
  hkeys(key: string): Promise<string[]>
  hgetall<T extends Record<string, unknown>>(key: string): Promise<T | null>
}

export function createMemoryDb(): ProfileDb {
  const values = new Map<string, unknown>()
  const sets = new Map<string, Set<string>>()
  const hashes = new Map<string, Map<string, unknown>>()
  const copy = <T>(v: unknown): T | null =>
    v === undefined ? null : (JSON.parse(JSON.stringify(v)) as T)
  return {
    get: async (key) => copy(values.get(key)),
    setex: async (key, _seconds, value) => void values.set(key, copy(value)),
    set: async (key, value) => (values.has(key) ? null : (values.set(key, copy(value)), 'OK')),
    del: async (key) => void values.delete(key),
    sadd: async (key, member) => {
      if (!sets.has(key)) sets.set(key, new Set())
      sets.get(key)!.add(member)
    },
    srem: async (key, member) => void sets.get(key)?.delete(member),
    smembers: async (key) => [...(sets.get(key) ?? [])],
    hget: async (key, field) => copy(hashes.get(key)?.get(field)),
    hset: async (key, entries) => {
      if (!hashes.has(key)) hashes.set(key, new Map())
      for (const [field, value] of Object.entries(entries)) hashes.get(key)!.set(field, copy(value))
    },
    hkeys: async (key) => [...(hashes.get(key)?.keys() ?? [])],
    hgetall: async (key) => {
      const hash = hashes.get(key)
      return hash?.size ? copy(Object.fromEntries(hash)) : null
    },
  }
}

export function isProductionRuntime(): boolean {
  return (
    process.env.NODE_ENV === 'production' ||
    process.env.NEXT_PUBLIC_ENV === 'prod' ||
    process.env.VERCEL === '1'
  )
}

// Next compiles pages and API routes separately, so share dev data globally.
const globals = globalThis as unknown as { __europeProfileDb?: ProfileDb }
let client: ProfileDb | null = null

export function setProfileDbForTests(db: ProfileDb | null) {
  client = db
  idCache = null
}

function db(): ProfileDb | null {
  if (client) return client
  const url = process.env.EUROPE_REDIS_URL
  const token = process.env.EUROPE_REDIS_TOKEN
  if (url && token) return (client = new Redis({ url, token }) as unknown as ProfileDb)
  if (isProductionRuntime()) return null
  return (globals.__europeProfileDb ??= createMemoryDb())
}

function requireDb(): ProfileDb {
  const store = db()
  if (!store) throw new Error('Private profile storage is not configured')
  return store
}

/** Existing profiles stay readable, editable and erasable if signup is switched off. */
export const profileStorageReady = (): boolean => db() !== null

/** The flag is on and everything needed to keep the promise is in place. */
export function europeSignupReady(): boolean {
  if (!europeSignupFlag() || !db()) return false
  if (!isProductionRuntime()) return true
  return Boolean(process.env.EUROPE_PHOTO_BUCKET && process.env.GCS_CREDENTIALS)
}

export const readDraft = (userId: string) => requireDb().get<PrivateDraft>(draftKey(userId))

export async function saveDraft(userId: string, draft: PrivateDraft) {
  // Index first: a draft that exists but is not indexed would never be linked.
  await requireDb().sadd(DRAFT_INDEX, userId)
  await requireDb().setex(draftKey(userId), DRAFT_TTL_SECONDS, draft)
}

export async function deleteDraft(userId: string) {
  await requireDb().del(draftKey(userId))
  await requireDb().srem(DRAFT_INDEX, userId)
}

const LOCK_SECONDS = 120
const LOCK_WAIT_MS = 15_000

/**
 * Runs one change to a citizen's profile at a time. Without this, an edit or a
 * photo upload that overlaps a deletion could write the erased data back.
 */
export async function withProfileLock<T>(tokenId: number, task: () => Promise<T>): Promise<T> {
  const store = requireDb()
  const key = `europe:lock:${tokenId}`
  const owner = randomUUID()
  const giveUpAt = Date.now() + LOCK_WAIT_MS
  while ((await store.set(key, owner, { nx: true, ex: LOCK_SECONDS })) === null) {
    if (Date.now() > giveUpAt) throw new Error('Profile is busy')
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
  try {
    return await task()
  } finally {
    // Leave it alone if it expired and someone else holds it now.
    if ((await store.get<string>(key)) === owner) await store.del(key)
  }
}

export const listDraftUserIds = () => requireDb().smembers(DRAFT_INDEX)

export const readProfile = (tokenId: number) =>
  requireDb().hget<ProfileRecord>(PROFILES, String(tokenId))

export async function saveProfile(tokenId: number, record: ProfileRecord) {
  await requireDb().hset(PROFILES, { [String(tokenId)]: record })
  idCache = null
}

export async function listProfiles(): Promise<Map<number, ProfileRecord>> {
  const all = (await requireDb().hgetall<Record<string, ProfileRecord>>(PROFILES)) ?? {}
  return new Map(Object.entries(all).map(([id, record]) => [Number(id), record]))
}

const careKey = (list: CareList) => `europe:care:${list}`
export type CareList = 'drafts' | 'profiles'

/** Where the daily job stopped when it ran out of time, or null to start over. */
export const readCarePosition = async (list: CareList) => {
  const position = await requireDb().get<string | number>(careKey(list))
  return position === null ? null : String(position)
}
export const saveCarePosition = (list: CareList, position: string | null) =>
  position === null
    ? requireDb().del(careKey(list))
    : requireDb().setex(careKey(list), DRAFT_TTL_SECONDS, position)

let idCache: { ids: Set<number>; at: number } | null = null
const ID_CACHE_MS = 60_000

/**
 * Token ids with a private record, cached briefly. A stale list is safe: a new
 * citizen shows the placeholder label a little longer. The profile itself is
 * never cached here, so erasing it takes effect on the next read.
 */
export async function privateTokenIds(now = Date.now()): Promise<Set<number>> {
  if (idCache && now - idCache.at < ID_CACHE_MS) return idCache.ids
  const store = db()
  if (!store) return new Set()
  const ids = new Set((await store.hkeys(PROFILES)).map(Number))
  idCache = { ids, at: now }
  return ids
}
