import { LINK_HOSTS, parseProfileLink } from '@/lib/citizen/profile'
import { addHttpsIfMissing } from './strings'

export type SocialSite = keyof typeof LINK_HOSTS

const SITE_NAMES: Record<SocialSite, string> = {
  twitter: 'X',
  instagram: 'Instagram',
  linkedin: 'LinkedIn',
}

/**
 * A stored address that is safe to link to, or ''. People typed these, so they
 * can hold a bare scheme, two addresses, or a `javascript:` link.
 */
export function webHref(stored: unknown): string {
  if (typeof stored !== 'string' || !stored.trim()) return ''
  try {
    const url = new URL(addHttpsIfMissing(stored.trim().split(/\s/)[0]))
    const isWebPage = /^https?:$/.test(url.protocol) && url.hostname.includes('.')
    return isWebPage && !url.username ? url.href : ''
  } catch {
    return ''
  }
}

/**
 * Where a stored social link goes, and what to call it. Older rows hold
 * `https://@name`, `https://www.x.com/name`, or another site's address in the
 * wrong field. Null when there is nothing to open.
 */
export function socialLink(
  site: SocialSite,
  stored: unknown
): { href: string; label: string } | null {
  if (typeof stored !== 'string') return null
  const value = stored.trim()
  const direct = /\s/.test(value) ? '' : webHref(value)

  if (!LINK_HOSTS[site].test(value) && direct && new URL(direct).pathname !== '/') {
    return { href: direct, label: new URL(direct).hostname.replace(/^www\./, '') }
  }
  const parsed = value && parseProfileLink(site, value)
  return parsed && 'value' in parsed && parsed.value
    ? { href: parsed.value, label: SITE_NAMES[site] }
    : null
}
