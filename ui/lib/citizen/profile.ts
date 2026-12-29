import { generatePrettyLinkWithId } from '../subscription/pretty-links'
import { formatCitizenLocationForTable, sanitizeTablelandField } from '../tableland/cleanData'
import { getAttribute } from '../utils/nft'
import { addHttpsIfMissing, bytesOfString } from '../utils/strings'

/** Tableland rejects text columns above 1024 bytes, after the transaction has gone through. */
const MAX_COLUMN_BYTES = 1024
export const BIO_MAX_LENGTH = 500

export const PROFILE_LINKS = ['twitter', 'instagram', 'linkedin', 'discord', 'website'] as const
export type ProfileLink = (typeof PROFILE_LINKS)[number]
export type ProfileField = 'name' | 'description' | 'location' | ProfileLink
export type ProfileForm = Record<ProfileField, string>

export type CitizenColumn = ProfileField | 'image' | 'view' | 'formId'
/** Values as they should read back from the table, before quotes are escaped. */
export type CitizenColumns = Partial<Record<CitizenColumn, string>>

const EMPTY_FORM: ProfileForm = {
  name: '',
  description: '',
  location: '',
  twitter: '',
  instagram: '',
  linkedin: '',
  discord: '',
  website: '',
}

/**
 * The place name in a citizen's location, which is stored as
 * `{lat, lng, name}`, as plain text, or as either of those JSON-encoded again
 * by `citizenRowToNFT`.
 */
export function locationName(value: unknown): string {
  if (!value) return ''
  if (typeof value === 'object') {
    const { name } = value as { name?: unknown }
    return typeof name === 'string' ? name.trim() : ''
  }
  if (typeof value !== 'string') return ''
  const text = value.trim()
  if (!text || text === 'null' || text.startsWith('[object')) return ''
  if (text.startsWith('{') || text.startsWith('"')) {
    try {
      return locationName(JSON.parse(text))
    } catch {
      return text.startsWith('{') ? '' : text
    }
  }
  return text
}

const attribute = (nft: any, trait: string): string => {
  const value = getAttribute(nft?.metadata?.attributes, trait)?.value
  return typeof value === 'string' ? value.trim() : ''
}

export const LINK_HOSTS: Record<'twitter' | 'instagram' | 'linkedin', RegExp> = {
  twitter: /^(?:https?:\/\/)?(?:(?:www|mobile)\.)?(?:x|twitter)\.com\//i,
  instagram: /^(?:https?:\/\/)?(?:www\.)?instagram\.com\//i,
  linkedin: /^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\//i,
}

const withoutQuery = (path: string) => path.replace(/[?#].*$/, '').replace(/\/+$/, '')

/**
 * What is left of a link once the site's own address is gone. Older profiles
 * hold values like `https://@name`, saved when any text was turned into a URL.
 */
function linkPath(link: keyof typeof LINK_HOSTS, raw: string): string {
  const value = raw.trim()
  const path = LINK_HOSTS[link].test(value)
    ? value.replace(LINK_HOSTS[link], '')
    : value.replace(/^https?:\/\//i, '')
  return withoutQuery(path).replace(/^@/, '')
}

function displayLink(link: ProfileLink, stored: string): string {
  if (!stored) return ''
  if (link === 'discord') return stored.replace(/^@/, '')
  if (link === 'website') return stored.replace(/^https?:\/\//i, '').replace(/\/$/, '')
  const path = linkPath(link, stored)
  return link === 'linkedin' ? path.replace(/^in\//i, '') : path
}

export function profileFormFrom(nft: any): ProfileForm {
  const form = {
    ...EMPTY_FORM,
    name: nft?.metadata?.name?.trim() ?? '',
    description: nft?.metadata?.description?.trim() ?? '',
    location: locationName(getAttribute(nft?.metadata?.attributes, 'location')?.value),
  }
  for (const link of PROFILE_LINKS) form[link] = displayLink(link, attribute(nft, link))
  return form
}

type Parsed = { value: string } | { error: string }

export function parseProfileLink(link: ProfileLink, raw: string): Parsed {
  const input = raw.trim()
  if (!input) return { value: '' }

  if (link === 'website') {
    try {
      const url = new URL(addHttpsIfMissing(input))
      const isWeb = url.protocol === 'https:' || url.protocol === 'http:'
      if (isWeb && /\.[a-z0-9-]{2,}$/i.test(url.hostname) && !url.username) {
        return { value: addHttpsIfMissing(input) }
      }
    } catch {
      // Falls through to the message below.
    }
    return { error: 'Enter a web address, like example.com.' }
  }

  if (link === 'discord') {
    const username = input.replace(/^@/, '')
    return /^[^\s@#/:]{2,32}(#\d{4})?$/.test(username)
      ? { value: username }
      : { error: 'Enter your Discord username, not a link.' }
  }

  const path = linkPath(link, input)
  if (link === 'twitter') {
    return /^\w{1,15}$/.test(path)
      ? { value: `https://x.com/${path}` }
      : { error: 'Enter your X username, like @name.' }
  }
  if (link === 'instagram') {
    return /^[\w.]{1,30}$/.test(path)
      ? { value: `https://www.instagram.com/${path}` }
      : { error: 'Enter your Instagram username, like @name.' }
  }
  const match = path.match(/^(?:(in|company|school)\/)?([^\s/@:]{2,100})(?:\/.*)?$/i)
  return match
    ? { value: `https://www.linkedin.com/${(match[1] ?? 'in').toLowerCase()}/${match[2]}` }
    : { error: 'Paste the link to your LinkedIn profile.' }
}

export type ProfileErrors = Partial<Record<ProfileField, string>>

/**
 * Only what was edited, so an untouched field keeps its stored value even when
 * that value is one this form would not accept today.
 * `location` holds the typed text; `useUpdateCitizen` looks up its coordinates.
 */
export function profileChanges(
  saved: ProfileForm,
  form: ProfileForm
): { changes: CitizenColumns; errors: ProfileErrors } {
  const changes: CitizenColumns = {}
  const errors: ProfileErrors = {}

  const name = form.name.trim()
  if (!name) errors.name = 'Add your name to continue.'
  else if (name !== saved.name) changes.name = name

  const description = form.description.trim()
  if (description !== saved.description) {
    if (bytesOfString(description) > MAX_COLUMN_BYTES)
      errors.description = 'That is a little too long.'
    else changes.description = description
  }

  const location = form.location.trim()
  if (location !== saved.location) changes.location = location

  for (const link of PROFILE_LINKS) {
    if (form[link].trim() === saved[link]) continue
    const parsed = parseProfileLink(link, form[link])
    if ('error' in parsed) errors[link] = parsed.error
    else changes[link] = parsed.value
  }
  return { changes, errors }
}

/** The `updateTableDynamic` arguments after the token id. */
export function toTableArgs(columns: CitizenColumns): [string[], string[]] {
  const entries = Object.entries(columns) as [CitizenColumn, string][]
  return [
    entries.map(([column]) => column),
    // `formatCitizenLocationForTable` escapes the place name itself.
    entries.map(([column, value]) =>
      column === 'location' ? value : sanitizeTablelandField(value)
    ),
  ]
}

export function locationColumn(place: { lat: number; lng: number; name: string } | null): string {
  return place ? formatCitizenLocationForTable(place.lat, place.lng, place.name) : ''
}

/** True once the table holds what was written. */
export function rowHasColumns(row: any, columns: CitizenColumns): boolean {
  if (!row) return false
  return (Object.entries(columns) as [CitizenColumn, string][]).every(([column, value]) =>
    column === 'location'
      ? locationName(row.location) === locationName(value).replace(/''/g, "'")
      : (row[column] ?? '') === value
  )
}

/**
 * The same bar as the "Citizen Profile" quest in `lib/xp/config.ts`: a bio and
 * one way to place or reach the person.
 */
export function isProfileComplete(nft: any): boolean {
  if (!nft) return false
  if (!nft.metadata?.description?.trim()) return false
  return (
    Boolean(locationName(getAttribute(nft.metadata.attributes, 'location')?.value)) ||
    ['discord', 'twitter', 'website'].some((trait) => Boolean(attribute(nft, trait)))
  )
}

/** Profile page for a citizen, or null while its name or id is unknown. */
export function citizenProfileHref(citizen: any): string | null {
  const name = citizen?.metadata?.name
  const id = citizen?.metadata?.id ?? citizen?.id
  if (!name || id === undefined || id === null || id === '') return null
  return `/citizen/${generatePrettyLinkWithId(name, id)}`
}
