import { Redis } from '@upstash/redis'
import { randomUUID } from 'crypto'
import { isValidEmail } from '@/lib/marketplace/vendorEmail'
import { isNativeContactId, NATIVE_CONTACT_PREFIX } from './contactId'

export { isNativeContactId, NATIVE_CONTACT_PREFIX }

/**
 * Private off-chain contact store for native Citizen onboarding.
 *
 * Replaces Typeform as the email store for new citizens while keeping the same
 * on-chain `formId` column in Tableland (`nat_<id>`). All server-side readers
 * (renewal reminders, marketplace vendor notifications, citizen profile email
 * lookup, and GDPR deletion) check `isNativeContactId` before falling back to
 * legacy Typeform responses.
 */

const MAX_NAME_LENGTH = 120
const MAX_EMAIL_LENGTH = 320
const READ_TIMEOUT_MS = 4000

export type CitizenContactRecord = {
  name: string
  email: string
  createdAt: number
  /** Privy user id that created this record. Absent on rows saved before owner binding. */
  ownerPrivyUserId?: string
}

const OWNER_PRIVY_USER_ID_RE = /^[A-Za-z0-9:._-]{8,128}$/

export type NativeContactAccessInput = {
  /** A citizen or team table row already exists for this contact id. */
  indexedOnChain: boolean
  /** Ownership check against that row. Ignored until the row is indexed. */
  onChainAccess: boolean
  ownerPrivyUserId?: string
  callerPrivyUserId?: string
}

/**
 * Native contact ids are public in mint calldata before Tableland indexes the
 * row. Until a row exists, only the Privy user who saved the email may read or
 * delete it. After indexing, the on-chain owner check is authoritative so a
 * transferred passport does not keep the previous user's access.
 */
export function mayAccessNativeContact(input: NativeContactAccessInput): boolean {
  if (input.indexedOnChain) return input.onChainAccess
  if (!input.ownerPrivyUserId || !input.callerPrivyUserId) return false
  return input.ownerPrivyUserId === input.callerPrivyUserId
}

export type CitizenContactValidation =
  | { ok: true; name: string; email: string }
  | { ok: false; error: string }

export function validateCitizenContactInput(input: {
  name?: unknown
  email?: unknown
}): CitizenContactValidation {
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  if (!name) {
    return { ok: false, error: 'Please enter a name or alias.' }
  }
  if (name.length > MAX_NAME_LENGTH) {
    return {
      ok: false,
      error: `Name must be ${MAX_NAME_LENGTH} characters or fewer.`,
    }
  }

  const rawEmail = typeof input.email === 'string' ? input.email.trim() : ''
  if (!rawEmail || rawEmail.length > MAX_EMAIL_LENGTH || !isValidEmail(rawEmail)) {
    return { ok: false, error: 'Please enter a valid email address.' }
  }

  return {
    ok: true,
    name,
    email: rawEmail.toLowerCase(),
  }
}

let redisClient: Redis | null = null
let redisClientKey: string | null = null
const devFallbackStore = new Map<string, CitizenContactRecord>()
let warnedDevFallback = false

function isProductionRuntime(): boolean {
  return (
    process.env.NODE_ENV === 'production' ||
    process.env.NEXT_PUBLIC_ENV === 'prod' ||
    process.env.VERCEL === '1'
  )
}

function getRedis(): Redis | null {
  const url = process.env.UPSTASH_REDIS_URL
  const token = process.env.UPSTASH_REDIS_TOKEN
  if (!url || !token) return null
  const key = `${url}\0${token}`
  if (redisClient && redisClientKey === key) return redisClient
  redisClient = new Redis({ url, token })
  redisClientKey = key
  return redisClient
}

function contactKey(contactId: string): string {
  return `citizen:contact:${contactId.trim()}`
}

async function readWithTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  // Prevent unhandled rejection if the timeout wins and the Redis call rejects later.
  promise.catch(() => {})
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('Contact store read timed out')), ms)
  })
  try {
    return await Promise.race([promise, timeoutPromise])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

export function normalizeOwnerPrivyUserId(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const id = value.trim()
  return OWNER_PRIVY_USER_ID_RE.test(id) ? id : null
}

export async function saveCitizenContact(input: {
  name: string
  email: string
  ownerPrivyUserId: string
}): Promise<{ contactId: string; record: CitizenContactRecord }> {
  const validated = validateCitizenContactInput(input)
  if (!validated.ok) {
    throw new Error(validated.error)
  }
  const ownerPrivyUserId = normalizeOwnerPrivyUserId(input.ownerPrivyUserId)
  if (!ownerPrivyUserId) {
    throw new Error('A signed-in account is required to save a profile.')
  }

  const contactId = `${NATIVE_CONTACT_PREFIX}${randomUUID().replace(/-/g, '')}`
  const record: CitizenContactRecord = {
    name: validated.name,
    email: validated.email,
    createdAt: Date.now(),
    ownerPrivyUserId,
  }

  await writeContact(contactId, record)
  return { contactId, record }
}

/**
 * Changes the email behind an existing contact id, so the citizen's on-chain
 * `formId` stays as it is and there is no transaction to pay for. The caller
 * must have checked access first.
 */
export async function updateCitizenContactEmail(input: {
  contactId: string
  name: string
  email: string
  ownerPrivyUserId: string
}): Promise<CitizenContactRecord> {
  if (!isNativeContactId(input.contactId)) throw new Error('Unknown contact id.')
  const validated = validateCitizenContactInput(input)
  if (!validated.ok) throw new Error(validated.error)
  const existing = await readCitizenContact(input.contactId)
  const record: CitizenContactRecord = {
    name: validated.name,
    email: validated.email,
    createdAt: existing?.createdAt || Date.now(),
    ownerPrivyUserId: existing?.ownerPrivyUserId ?? input.ownerPrivyUserId,
  }
  await writeContact(input.contactId.trim(), record)
  return record
}

async function writeContact(contactId: string, record: CitizenContactRecord): Promise<void> {
  const client = getRedis()
  if (client) {
    await client.set(contactKey(contactId), record)
    return
  }

  if (isProductionRuntime()) {
    throw new Error('Citizen contact storage is unavailable: Upstash Redis is not configured.')
  }

  if (!warnedDevFallback) {
    warnedDevFallback = true
    console.warn(
      '[citizen-contact] Upstash Redis not configured; using in-memory fallback (dev only)'
    )
  }
  devFallbackStore.set(contactId, record)
}

export async function readCitizenContact(contactId: string): Promise<CitizenContactRecord | null> {
  if (!isNativeContactId(contactId)) return null
  const normalizedId = contactId.trim()

  const client = getRedis()
  if (client) {
    const stored = await readWithTimeout(
      client.get<CitizenContactRecord>(contactKey(normalizedId)),
      READ_TIMEOUT_MS
    )
    if (stored && typeof stored.email === 'string' && isValidEmail(stored.email)) {
      const ownerPrivyUserId = normalizeOwnerPrivyUserId(stored.ownerPrivyUserId)
      return {
        name: typeof stored.name === 'string' ? stored.name : '',
        email: stored.email.trim().toLowerCase(),
        createdAt: typeof stored.createdAt === 'number' ? stored.createdAt : 0,
        ...(ownerPrivyUserId ? { ownerPrivyUserId } : {}),
      }
    }
    return null
  }

  if (isProductionRuntime()) {
    throw new Error('Citizen contact storage is unavailable: Upstash Redis is not configured.')
  }

  return devFallbackStore.get(normalizedId) ?? null
}

export async function deleteCitizenContact(contactId: string): Promise<boolean> {
  if (!isNativeContactId(contactId)) return false
  const normalizedId = contactId.trim()

  const client = getRedis()
  if (client) {
    const deleted = await client.del(contactKey(normalizedId))
    return Number(deleted) > 0
  }

  if (isProductionRuntime()) {
    throw new Error('Citizen contact storage is unavailable: Upstash Redis is not configured.')
  }

  return devFallbackStore.delete(normalizedId)
}
