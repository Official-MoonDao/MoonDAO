import type { NextApiRequest } from 'next'
import { getCountryFromHeaders } from '@/lib/geo'

/**
 * The country a signup comes from, or null when unknown.
 *
 * Localhost has no location headers, and a VPN does not change that. With
 * GEO_FROM_CONNECTION=true, `next dev` looks up where this computer's internet
 * connection comes out, so a system-wide VPN can be used to test each region.
 * Production builds never do this.
 */
export async function getSignupCountry(req: NextApiRequest): Promise<string | null> {
  const country = getCountryFromHeaders(req)
  if (country) return country
  if (process.env.NODE_ENV !== 'development' || process.env.GEO_FROM_CONNECTION !== 'true') {
    return null
  }
  try {
    const res = await fetch('https://www.cloudflare.com/cdn-cgi/trace', {
      cache: 'no-store',
      // A kept-alive connection could still be the one from before the VPN.
      headers: { Connection: 'close' },
      signal: AbortSignal.timeout(4000),
    })
    return /^loc=([A-Z]{2})$/m.exec(await res.text())?.[1] ?? null
  } catch {
    return null
  }
}
