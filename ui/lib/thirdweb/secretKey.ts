const LEGACY_SECRET_NAME = 'NEXT_PUBLIC_THIRDWEB_CLIENT_SECRET'

/**
 * thirdweb secret key. Server only: it is `undefined` in the browser.
 *
 * Next inlines every `process.env.NEXT_PUBLIC_*` reference into client bundles,
 * so the key must never be read through one. The legacy name is still accepted
 * so a deployment that has not set THIRDWEB_SECRET_KEY keeps working (vote
 * tallies count every voter as 0 without a key). It is looked up by a computed
 * name, and only on the server, so Next cannot inline it.
 */
export function getThirdwebSecretKey(): string | undefined {
  const secretKey = process.env.THIRDWEB_SECRET_KEY
  if (secretKey) return secretKey
  if (typeof window === 'undefined') return process.env[LEGACY_SECRET_NAME] || undefined
  return undefined
}
