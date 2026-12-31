// Edge providers use ISO 3166-1 alpha-2. XX (unknown) and T1 (Tor) are not countries.
// A duplicated header arrives as "US, US"; only the first token is the code.
export function normalizeGeoCountry(code: string | null | undefined): string | null {
  if (code == null) return null
  const token = String(code).split(',')[0].trim().toUpperCase()
  if (!token || token === 'XX' || token === 'T1') return null
  if (token === 'USA' || token === 'UNITED STATES') return 'US'
  if (!/^[A-Z]{2}$/.test(token)) return null
  return token
}

// Cookie opt-in is not required for the United States or its territories.
// Everywhere else analytics stays off unless the visitor turns it on.
// GA4's regional consent default is generated from this same list.
export const COOKIE_CONSENT_EXEMPT_REGIONS = [
  'US',
  'PR', // Puerto Rico
  'GU', // Guam
  'VI', // U.S. Virgin Islands
  'AS', // American Samoa
  'MP', // Northern Mariana Islands
  'UM', // U.S. Minor Outlying Islands
] as const

const COOKIE_CONSENT_EXEMPT = new Set<string>(COOKIE_CONSENT_EXEMPT_REGIONS)

export type AnalyticsDefault = 'on' | 'off' | 'unknown'

/** Whether analytics runs for someone who has not chosen. 'unknown' is a failed lookup. */
export function analyticsDefault(country: string | null | undefined): AnalyticsDefault {
  const code = normalizeGeoCountry(country)
  if (!code) return 'unknown'
  return COOKIE_CONSENT_EXEMPT.has(code) ? 'on' : 'off'
}
