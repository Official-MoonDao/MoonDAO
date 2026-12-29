import { webHref } from '@/lib/utils/profileLinks'

const EMAIL = /^(?:mailto:)?([^\s@?:/]+@[^\s@?:/]+\.[^\s@?:/]+)(\?.*)?$/i

/** Where "Apply" goes: a web page or an email. Teams type these, so anything else is ''. */
export function applyHref(stored: unknown): string {
  if (typeof stored !== 'string') return ''
  const value = stored.trim()
  const email = value.match(EMAIL)
  if (email) return `mailto:${email[1]}${email[2] ?? ''}`
  return webHref(value)
}
