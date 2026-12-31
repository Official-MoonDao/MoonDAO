import type { GeoHeaderRequest } from '@/lib/geo/headers'
import { getCountryFromHeaders, getRegionFromHeaders } from '@/lib/geo/headers'

function vercelHeader(req: GeoHeaderRequest, name: string): string | null {
  const raw = req.headers[name]
  const value = Array.isArray(raw) ? raw.join(',') : raw
  return value?.trim().toUpperCase() || null
}

/**
 * Country for the DePrize gate. In production only the Vercel edge header
 * counts: Vercel sets it itself, while other providers' headers pass through
 * from the client. Elsewhere the general lookup is used.
 */
export function deprizeCountryFromHeaders(req: GeoHeaderRequest): string | null {
  if (process.env.NEXT_PUBLIC_ENV !== 'prod') return getCountryFromHeaders(req)
  return vercelHeader(req, 'x-vercel-ip-country')
}

export function deprizeRegionFromHeaders(req: GeoHeaderRequest): string | null {
  if (process.env.NEXT_PUBLIC_ENV !== 'prod') return getRegionFromHeaders(req)
  return vercelHeader(req, 'x-vercel-ip-country-region')
}
