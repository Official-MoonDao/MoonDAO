export const NATIVE_CONTACT_PREFIX = 'nat_'
const NATIVE_CONTACT_ID_RE = /^nat_[a-zA-Z0-9_-]{8,64}$/

/** False for the Typeform response ids that older citizens and teams still have. */
export function isNativeContactId(value: unknown): value is string {
  return typeof value === 'string' && NATIVE_CONTACT_ID_RE.test(value.trim())
}
