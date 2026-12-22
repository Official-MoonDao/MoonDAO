import { extractPrivyUserEmail } from './citizenProfile'

export type AccountPrefill = { name: string; email: string }

const COMMON_EMAIL_DOMAINS = [
  'gmail.com',
  'outlook.com',
  'hotmail.com',
  'yahoo.com',
  'icloud.com',
  'proton.me',
  'protonmail.com',
  'live.com',
  'aol.com',
]

// Real services one letter away from a common one.
const LOOKALIKE_EMAIL_DOMAINS = ['mail.com', 'ymail.com', 'email.com']

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function linkedAccount(user: any, type: string): any {
  if (!Array.isArray(user?.linkedAccounts)) return undefined
  return user.linkedAccounts.find((account: any) => account?.type === type)
}

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
}

/**
 * A display name guessed from an email, only when it clearly spells a first and
 * last name (ada.lovelace@…). Anything less certain stays blank: deleting a wrong
 * guess is more work than typing a name.
 */
export function nameFromEmail(email: string): string {
  const local = text(email).split('@')[0]?.split('+')[0] ?? ''
  const parts = local.split(/[._-]+/).filter(Boolean)
  if (parts.length !== 2 || !parts.every((part) => /^[a-z]{2,}$/i.test(part))) return ''
  return parts.map(capitalize).join(' ')
}

/** What the sign-in already told us, so the visitor does not have to type it again. */
export function prefillFromPrivyUser(user: any): AccountPrefill {
  if (!user || typeof user !== 'object') return { name: '', email: '' }
  const email = extractPrivyUserEmail(user)
  const name =
    text(user.google?.name) ||
    text(linkedAccount(user, 'google_oauth')?.name) ||
    text(user.twitter?.name) ||
    text(user.github?.name) ||
    text(user.farcaster?.displayName) ||
    nameFromEmail(email)
  return { name: name.slice(0, 120), email }
}

function editDistanceAtMostOne(a: string, b: string): boolean {
  if (a === b) return true
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  const transposed =
    a.length === b.length &&
    a[i] === b[i + 1] &&
    a[i + 1] === b[i] &&
    a.slice(i + 2) === b.slice(i + 2)
  if (transposed) return true
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1)
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1)
}

/** `ada@gmial.com` → `ada@gmail.com`. Null when the domain looks deliberate. */
export function suggestEmailFix(email: string): string | null {
  const value = text(email).toLowerCase()
  const at = value.lastIndexOf('@')
  if (at < 1) return null
  const domain = value.slice(at + 1)
  if (!domain.includes('.')) return null
  if ([...COMMON_EMAIL_DOMAINS, ...LOOKALIKE_EMAIL_DOMAINS].includes(domain)) return null
  const match = COMMON_EMAIL_DOMAINS.find((candidate) => editDistanceAtMostOne(domain, candidate))
  return match ? `${value.slice(0, at)}@${match}` : null
}

export type InboxLink = { label: string; href: string }

/** Where to read the code, for the mail services that have a web inbox. */
export function inboxLinkForEmail(email: string): InboxLink | null {
  const domain = text(email).toLowerCase().split('@')[1] ?? ''
  if (domain === 'gmail.com' || domain === 'googlemail.com') {
    return {
      label: 'Open Gmail',
      href: 'https://mail.google.com/mail/u/0/#search/privy+OR+moondao',
    }
  }
  if (['outlook.com', 'hotmail.com', 'live.com', 'msn.com'].includes(domain)) {
    return { label: 'Open Outlook', href: 'https://outlook.live.com/mail/0/' }
  }
  if (domain === 'yahoo.com') return { label: 'Open Yahoo Mail', href: 'https://mail.yahoo.com/' }
  if (domain === 'proton.me' || domain === 'protonmail.com') {
    return { label: 'Open Proton Mail', href: 'https://mail.proton.me/' }
  }
  if (domain === 'icloud.com' || domain === 'me.com') {
    return { label: 'Open iCloud Mail', href: 'https://www.icloud.com/mail' }
  }
  return null
}

export function friendlySignInError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : ''
  const lower = raw.toLowerCase()
  if (/too many|rate|429/.test(lower)) return 'Too many attempts. Wait a minute, then try again.'
  if (/expired/.test(lower)) return 'That code expired. Send a new one.'
  if (/invalid.*code|code.*invalid|incorrect/.test(lower)) {
    return 'That code didn’t match. Check it and try again.'
  }
  if (/network|failed to fetch|timeout/.test(lower)) {
    return 'We couldn’t connect. Check your internet and try again.'
  }
  return fallback
}
