/**
 * Default lowercase ISO 4217 fiat currency for an ISO 3166-1 alpha-2 country.
 * Covers the currencies supported by Privy (Stripe + Meld) and MoonPay so
 * non-US visitors see their local currency instead of hardcoded USD.
 */
const EUROZONE = new Set([
  'AT',
  'BE',
  'CY',
  'DE',
  'EE',
  'ES',
  'FI',
  'FR',
  'GR',
  'HR',
  'IE',
  'IT',
  'LT',
  'LU',
  'LV',
  'MT',
  'NL',
  'PT',
  'SI',
  'SK',
])

const EU_STRIPE_COUNTRIES = new Set([
  ...EUROZONE,
  'BG',
  'CZ',
  'DK',
  'HU',
  'PL',
  'RO',
  'SE',
])

const COUNTRY_TO_FIAT: Record<string, string> = {
  US: 'usd',
  GB: 'gbp',
  CA: 'cad',
  AU: 'aud',
  NZ: 'nzd',
  CH: 'chf',
  JP: 'jpy',
  KR: 'krw',
  SG: 'sgd',
  HK: 'hkd',
  TW: 'twd',
  IN: 'inr',
  BR: 'brl',
  MX: 'mxn',
  AR: 'ars',
  CO: 'cop',
  CL: 'clp',
  SE: 'sek',
  NO: 'nok',
  DK: 'dkk',
  PL: 'pln',
  CZ: 'czk',
  HU: 'huf',
  RO: 'ron',
  BG: 'bgn',
  TR: 'try',
  ZA: 'zar',
  AE: 'aed',
  SA: 'sar',
  IL: 'ils',
  ID: 'idr',
  MY: 'myr',
  PH: 'php',
  TH: 'thb',
  VN: 'vnd',
  NG: 'ngn',
  KE: 'kes',
  EG: 'egp',
}

export function defaultFiatCurrencyForCountry(country: string | null | undefined): string {
  const code = (country || '').trim().toUpperCase()
  if (!code) return 'usd'
  if (EUROZONE.has(code)) return 'eur'
  return COUNTRY_TO_FIAT[code] ?? 'usd'
}

export function isStripeCryptoOnrampRegion(country: string | null | undefined): boolean {
  const code = (country || '').trim().toUpperCase()
  return code === 'US' || EU_STRIPE_COUNTRIES.has(code)
}
