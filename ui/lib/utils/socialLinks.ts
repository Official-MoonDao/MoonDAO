/** A readable name for an outside link, taken from its host. */
export function getLinkLabel(url: string): string {
  try {
    const parsed = new URL(url)
    const hostname = parsed.hostname.replace(/^www\./, '')
    const path = parsed.pathname.replace(/\/$/, '')
    if (hostname.includes('discord') || (hostname === 'moondao.com' && path === '/discord')) {
      return 'Discord'
    }
    if (isLinkedInUrl(url)) return 'LinkedIn'
    if (hostname.includes('twitter') || hostname.includes('x.com')) return 'Twitter'
    if (hostname.includes('telegram')) return 'Telegram'
    if (hostname.includes('github')) return 'GitHub'
    if (hostname.includes('medium')) return 'Medium'
    if (hostname.includes('youtube')) return 'YouTube'
    return hostname.charAt(0).toUpperCase() + hostname.split('.')[0].slice(1)
  } catch {
    return 'Link'
  }
}

export function isLinkedInUrl(url: string): boolean {
  try {
    return /(^|\.)linkedin\.com$/.test(new URL(url).hostname)
  } catch {
    return false
  }
}
