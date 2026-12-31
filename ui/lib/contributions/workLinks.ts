export type WorkLink = { href: string; host: string }

/** The web addresses in what people typed as their links, each with the site it goes to. */
export function webLinks(typed: string[]): WorkLink[] {
  const links = new Map<string, WorkLink>()
  for (const text of typed.flatMap((entry) => entry.split(/\s+/))) {
    const address = text.replace(/[,;]+$/, '')
    try {
      const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(address) ? address : `https://${address}`)
      const isSite = /^https?:$/.test(url.protocol) && /\.[a-z]{2,}$/i.test(url.hostname)
      if (!isSite || url.username) continue
      links.set(url.href, { href: url.href, host: url.hostname.replace(/^www\./, '') })
    } catch {
      // Not an address.
    }
  }
  return [...links.values()]
}
