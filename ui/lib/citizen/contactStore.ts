import { Redis } from '@upstash/redis'
import { randomUUID } from 'crypto'
import { isValidEmail } from '@/lib/marketplace/vendorEmail'

/**
 * Private off-chain contact store for native Citizen onboarding.
 *
 * Replaces Typeform as the email store for new citizens while keeping the same
 * on-chain `formId` column in Tableland (`nat_<id>`). All server-side readers
 * (renewal reminders, marketplace vendor notifications, citizen profile email
 * lookup, and GDPR deletion) check `isNativeContactId` before falling back to
 * legacy Typeform responses.
 */

export const NATIVE_CONTACT_PREFIX = 'nat_'
const NATIVE_CONTACT_ID_RE = /^nat_[a-zA-Z0-9_-]{8,64}$/
const MAX_NAME_LENGTH = 120
const MAX_EMAIL_LENGTH = 320
const READ_TIMEOUT_MS = 4000

export type CitizenContactRecord = {
  name: string
  email: string
  createdAt: number
}

export type CitizenContactValidation =
  | { ok: true; name: string; email: string }
  | { ok: false; error: string }

export function isNativeContactId(value: unknown): value is string {
  return typeof value === 'string' && NATIVE_CONTACT_ID_RE.test(value.trim())
}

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

export async function saveCitizenContact(input: {
  name: string
  email: string
}): Promise<{ contactId: string; record: CitizenContactRecord }> {
  const validated = validateCitizenContactInput(input)
  if (!validated.ok) {
    throw new Error(validated.error)
  }

  const contactId = `${NATIVE_CONTACT_PREFIX}${randomUUID().replace(/-/g, '')}`
  const record: CitizenContactRecord = {
    name: validated.name,
    email: validated.email,
    createdAt: Date.now(),
  }

  const client = getRedis()
  if (client) {
    await client.set(contactKey(contactId), record)
    return { contactId, record }
  }

  if (isProductionRuntime()) {
    throw new Error('Citizen contact storage is unavailable: Upstash Redis is not configured.')
  }

  if (!warnedDevFallback) {
    warnedDevFallback = true
    console.warn('[citizen-contact] Upstash Redis not configured; using in-memory fallback (dev only)')
  }
  devFallbackStore.set(contactId, record)
  return { contactId, record }
}

export async function readCitizenContact(
  contactId: string
): Promise<CitizenContactRecord | null> {
  if (!isNativeContactId(contactId)) return null
  const normalizedId = contactId.trim()

  const client = getRedis()
  if (client) {
    const stored = await readWithTimeout(
      client.get<CitizenContactRecord>(contactKey(normalizedId)),
      READ_TIMEOUT_MS
    )
    if (stored && typeof stored.email === 'string' && isValidEmail(stored.email)) {
      return {
        name: typeof stored.name === 'string' ? stored.name : '',
        email: stored.email.trim().toLowerCase(),
        createdAt: typeof stored.createdAt === 'number' ? stored.createdAt : 0,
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
