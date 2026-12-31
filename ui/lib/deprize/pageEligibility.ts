import type { GeoHeaderRequest } from '@/lib/geo/headers'
import { deprizeCountryFromHeaders, deprizeRegionFromHeaders } from './edgeGeo'
import { isNonProdBypassEnabled } from './eligibility'
import { countryForDePrize } from './mockCountry'
import {
  isRegionMissing,
  isRestrictedJurisdiction,
  normalizeCountry,
} from './restrictedJurisdictions'

export type DePrizePageEligibility = {
  restricted: boolean
  country: string | null
}

export type DePrizePageProps = {
  restricted: boolean
}

type HeaderRequest = GeoHeaderRequest & { url?: string }

/**
 * Page path from a document request (`/deprize/sep`) or a client transition
 * (`/_next/data/<buildId>/deprize/sep.json`). Preview betting is for
 * `/deprize/sep` only. Arbitrum on the same deploy stays gated.
 */
export function isSepoliaPreviewPath(url: string | undefined): boolean {
  if (process.env.VERCEL_ENV !== 'preview' || !url) return false
  const path = url.split('?')[0]
  const data = path.match(/\/_next\/data\/[^/]+(\/.*)\.json$/)
  const page = data ? data[1] : path
  return page === '/deprize/sep' || page.startsWith('/deprize/sep/')
}

/** Browser + Vercel CDN must not cache a country-specific DePrize page. */
export const DEPRIZE_PAGE_CACHE_CONTROL = 'private, no-store'

export function setDePrizePageNoStoreHeaders(res: {
  setHeader: (name: string, value: string) => void
}): void {
  res.setHeader('Cache-Control', DEPRIZE_PAGE_CACHE_CONTROL)
  // Cache-Control alone is not enough on Vercel — a public CDN HIT can leak
  // the allowed market UI to a restricted visitor (same lesson as gated missions).
  res.setHeader('CDN-Cache-Control', DEPRIZE_PAGE_CACHE_CONTROL)
  res.setHeader('Vercel-CDN-Cache-Control', DEPRIZE_PAGE_CACHE_CONTROL)
}

/**
 * Synchronous country/region gate for DePrize HTML pages.
 * Unknown country and listed jurisdictions are restricted. Does not call VPN
 * or sanctions providers — those still run before acceptance and permits.
 */
/** Local preview of the restricted modal. `?restricted=1` on a dev server only. */
function devRestrictedPreview(url: string | undefined): boolean {
  if (process.env.NODE_ENV === 'production' || process.env.NEXT_PUBLIC_ENV === 'prod') return false
  const query = url?.split('?')[1]
  if (!query) return false
  return /(?:^|&)restricted=1(?:&|$)/.test(query)
}

export function getDePrizePageEligibility(req: HeaderRequest): DePrizePageEligibility {
  const headerCountry = normalizeCountry(deprizeCountryFromHeaders(req))
  const mockHeader = Array.isArray(req.headers['x-deprize-mock-country'])
    ? req.headers['x-deprize-mock-country'][0]
    : req.headers['x-deprize-mock-country']
  const country = countryForDePrize({ headerCountry, mockHeader })
  const region = deprizeRegionFromHeaders(req)

  if (devRestrictedPreview(req.url)) {
    return { restricted: true, country: country || 'US' }
  }

  if (isNonProdBypassEnabled() || isSepoliaPreviewPath(req.url)) {
    return { restricted: false, country }
  }
  if (!country) {
    return { restricted: true, country: null }
  }
  if (isRegionMissing(country, region) || isRestrictedJurisdiction(country, region)) {
    return { restricted: true, country }
  }
  return { restricted: false, country }
}

export function resolveDePrizePageProps(
  req: HeaderRequest,
  res: { setHeader: (name: string, value: string) => void }
): { props: DePrizePageProps } {
  setDePrizePageNoStoreHeaders(res)
  return { props: { restricted: getDePrizePageEligibility(req).restricted } }
}
