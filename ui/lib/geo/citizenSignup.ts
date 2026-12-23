import type { SignupMode } from '@/lib/citizen/privateProfile/shared'
import { isEUCountry } from '@/lib/geo'

/**
 * Which citizen signup a country gets: private in the EU, EEA, and UK (with
 * Gibraltar, Jersey, Guernsey, and the Isle of Man), standard elsewhere. `europeOpen` is off until launch, and
 * then the answer is what it always was: Europe is closed, everyone else is
 * let in, including when the country is unknown.
 */
export function citizenSignupMode(country: string | null, europeOpen: boolean): SignupMode {
  if (!europeOpen) return isEUCountry(country) ? 'restricted' : 'standard'
  if (!country) return 'ask'
  return isEUCountry(country) ? 'private' : 'standard'
}

/** The detected country always wins. A stated one only fills a gap. */
export function resolveSignupCountry(detected: string | null, stated: unknown): string | null {
  if (detected) return detected
  return typeof stated === 'string' && /^[A-Za-z]{2}$/.test(stated) ? stated.toUpperCase() : null
}
