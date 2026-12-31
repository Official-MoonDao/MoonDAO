/**
 * Off-chain ("private") citizen profiles, used for signups from the EU, EEA, and UK.
 *
 * The Citizen NFT is the same one everybody gets. What differs is the text sent
 * to the mint: these citizens get a fixed placeholder, and their real profile
 * lives in a private database that can be erased. This file is safe to import
 * in the browser: it has no storage code and no secrets.
 */

/** Written on-chain as the name of every citizen with an off-chain profile. */
export const PLACEHOLDER_CITIZEN_NAME = 'MoonDAO Citizen'

/** File name for the shared default picture, so uploads never carry a name. */
export const PLACEHOLDER_IMAGE_FILENAME = 'citizen-default.png'

/** Remembers that this browser started a private signup. Private stays private. */
export const PRIVATE_SIGNUP_STORAGE_KEY = 'moondao_private_signup'

/** Bump when the notice shown above the pay button changes meaning. */
export const PRIVACY_NOTICE_VERSION = '2026-12'

export const europeSignupFlag = (): boolean => process.env.NEXT_PUBLIC_EUROPE_SIGNUP === 'true'

export type SignupMode = 'standard' | 'private' | 'restricted' | 'ask'

export type PrivateProfileFields = {
  name: string
  bio: string
  city: string
  discord: string
  twitter: string
  instagram: string
  linkedin: string
  website: string
}

export type PrivateProfileInput = PrivateProfileFields & {
  email: string
  isPublic: boolean
  newsletter: boolean
}

/** What the signed-in owner gets back about their own profile. */
export type OwnPrivateProfile = PrivateProfileInput & {
  tokenId: number
  image: string
  createdAt: number
  updatedAt: number
}

export type OnChainMintFields = {
  name: string
  bio: string
  location: string
  discord: string
  twitter: string
  website: string
  view: string
  formId: string
}

/**
 * The only profile text a private signup may send to a contract, or to an RPC
 * provider while estimating gas. It takes no arguments on purpose.
 */
export function placeholderMintFields(): OnChainMintFields {
  return {
    name: PLACEHOLDER_CITIZEN_NAME,
    bio: '',
    location: '',
    discord: '',
    twitter: '',
    website: '',
    // Readers treat an empty view as a deleted citizen. The real choice is
    // stored off-chain, so this value says nothing about the person.
    view: 'public',
    formId: '',
  }
}

export function citizenLabel(id: number | string): string {
  return `Citizen #${id}`
}

/**
 * `next/image` skips its optimizer for addresses that end in ".svg". That is
 * the point of the last parameter: the optimizer keeps its own copies, and a
 * deleted photo has to be gone. The file itself is a WebP.
 */
const NO_OPTIMIZER = 'direct=.svg'

export const privatePhotoUrl = (tokenId: number, photoId: string, signed = ''): string =>
  `/api/citizen/private-photo/${tokenId}?v=${photoId}${signed}&${NO_OPTIMIZER}`

type Row = Record<string, unknown>

/**
 * Turns placeholder rows into "Citizen #271" and marks them `offchain`. Every
 * server read goes through this, so a reader that knows nothing about private
 * profiles can only ever show the label.
 */
export function labelPlaceholderRows<T>(rows: T): T {
  if (!Array.isArray(rows)) return rows
  return rows.map((row: Row) => {
    if (!row || typeof row !== 'object' || row.name !== PLACEHOLDER_CITIZEN_NAME) return row
    if (row.id === undefined || row.id === null) return row
    // A regular signup always has a form id. Someone may simply share the name.
    if (row.formId) return row
    return { ...row, name: citizenLabel(row.id as number), offchain: true }
  }) as unknown as T
}

const LIMITS: Record<keyof PrivateProfileFields, number> = {
  name: 120,
  bio: 1024,
  city: 120,
  discord: 64,
  twitter: 200,
  instagram: 200,
  linkedin: 200,
  website: 300,
}

const FIELD_LABELS: Record<keyof PrivateProfileFields, string> = {
  name: 'Name',
  bio: 'Bio',
  city: 'Location',
  discord: 'Discord',
  twitter: 'X/Twitter link',
  instagram: 'Instagram link',
  linkedin: 'LinkedIn link',
  website: 'Website',
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function normalizeLink(value: string): string | null {
  if (!value) return ''
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`
  try {
    const url = new URL(candidate)
    return url.protocol === 'https:' || url.protocol === 'http:' ? candidate : null
  } catch {
    return null
  }
}

export type PrivateProfileValidation =
  | { ok: true; value: PrivateProfileInput }
  | { ok: false; error: string }

export function validatePrivateProfile(input: unknown): PrivateProfileValidation {
  const raw = (input && typeof input === 'object' ? input : {}) as Row
  const fields = {} as PrivateProfileFields
  for (const key of Object.keys(LIMITS) as (keyof PrivateProfileFields)[]) {
    const value = typeof raw[key] === 'string' ? (raw[key] as string).trim() : ''
    if (value.length > LIMITS[key]) {
      return {
        ok: false,
        error: `${FIELD_LABELS[key]} must be ${LIMITS[key]} characters or fewer.`,
      }
    }
    fields[key] = value
  }
  if (!fields.name) return { ok: false, error: 'Please enter a name or alias.' }
  fields.discord = fields.discord.replace(/^@+/, '')
  // People type a handle here as often as a link.
  const handle = /^@?([A-Za-z0-9_]{1,15})$/.exec(fields.twitter)
  if (handle) fields.twitter = `https://x.com/${handle[1]}`
  for (const key of ['twitter', 'instagram', 'linkedin', 'website'] as const) {
    const link = normalizeLink(fields[key])
    if (link === null) return { ok: false, error: `${FIELD_LABELS[key]} is not a valid link.` }
    fields[key] = link
  }
  const email = typeof raw.email === 'string' ? raw.email.trim().toLowerCase() : ''
  if (email.length > 320 || !EMAIL_RE.test(email)) {
    return { ok: false, error: 'Please enter a valid email address.' }
  }
  return {
    ok: true,
    // Both choices are opt-in, so anything other than a real `true` means no.
    value: {
      ...fields,
      email,
      isPublic: raw.isPublic === true,
      newsletter: raw.newsletter === true,
    },
  }
}

/** A citizen-table row holding a private profile's real values. */
export function privateProfileToRow(
  base: Row,
  profile: PrivateProfileFields & { isPublic: boolean },
  image: string
): Row {
  const values: Row = {
    name: profile.name,
    description: profile.bio,
    image: image || base.image,
    location: profile.city ? { name: profile.city } : '',
    discord: profile.discord,
    twitter: profile.twitter,
    instagram: profile.instagram,
    linkedin: profile.linkedin,
    website: profile.website,
    view: profile.isPublic ? 'public' : 'private',
    formId: '',
  }
  const out: Row = { ...base, offchain: true }
  // Only fill columns the query asked for.
  for (const key of Object.keys(values)) if (key in base) out[key] = values[key]
  return out
}

const DAY = 24 * 60 * 60
export const LAPSED_WARNING_DAYS = 335
export const LAPSED_DELETE_DAYS = 365
export const WARNING_NOTICE_DAYS = 30
export const RENEWAL_REMINDER_DAYS = [30, 7] as const

export type CareAction =
  | { type: 'none' }
  | { type: 'renewal-reminder'; key: string; daysLeft: number }
  | { type: 'deletion-warning'; key: string }
  | { type: 'delete' }

/**
 * What the daily job should do for one citizen. All times are unix seconds.
 * `sent` maps a notice key to when it was sent. Keys include the expiry, so
 * renewing starts a clean slate. An unknown expiry never deletes anything.
 */
export function decideCareAction(input: {
  expiresAt: number | null
  now: number
  sent: Record<string, number>
}): CareAction {
  const { expiresAt, now, sent } = input
  if (!expiresAt) return { type: 'none' }
  const warningKey = `deletion:${expiresAt}`
  const lapsedDays = (now - expiresAt) / DAY
  if (lapsedDays >= LAPSED_WARNING_DAYS) {
    const warnedAt = sent[warningKey]
    if (!warnedAt) return { type: 'deletion-warning', key: warningKey }
    const noticeGiven = now - warnedAt >= WARNING_NOTICE_DAYS * DAY
    return lapsedDays >= LAPSED_DELETE_DAYS && noticeGiven ? { type: 'delete' } : { type: 'none' }
  }
  if (lapsedDays >= 0) return { type: 'none' }
  const daysLeft = Math.ceil(-lapsedDays)
  // The closest reminder that is due, so a missed run never sends two at once.
  const due = [...RENEWAL_REMINDER_DAYS].sort((a, b) => a - b).find((days) => daysLeft <= days)
  if (!due) return { type: 'none' }
  const key = `renewal-${due}:${expiresAt}`
  return sent[key] ? { type: 'none' } : { type: 'renewal-reminder', key, daysLeft }
}
