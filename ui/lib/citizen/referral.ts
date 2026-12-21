// XP referral, not campaign attribution. Keep it only in this document while
// moving from a citizenship landing page to the citizen checkout.
export const REFERRAL_PATH = /^\/(?:citizenship(?:\/[a-z0-9-]+)?|citizen)\/?$/
export const REFERRAL_ADDRESS = /^0x(?!0{40}$)[a-fA-F0-9]{40}$/

declare global {
  interface Window {
    __mdCitizenReferral?: string
  }
}

/** Next reports the original route even when the history guard stripped its query. */
export function updateCitizenReferral(route: string) {
  if (typeof window === 'undefined') return
  try {
    const url = new URL(route, window.location.origin)
    if (url.origin !== window.location.origin || !REFERRAL_PATH.test(url.pathname)) {
      delete window.__mdCitizenReferral
      return
    }
    const refs = url.searchParams.getAll('referredBy')
    if (refs.length === 0) return
    window.__mdCitizenReferral =
      refs.length === 1 && REFERRAL_ADDRESS.test(refs[0]) ? refs[0] : undefined
  } catch {
    delete window.__mdCitizenReferral
  }
}

/**
 * Read the captured referrer without consuming it. The checkout mint needs the
 * address at transaction time, while the XP record (takeCitizenReferral) still
 * consumes it after the mint.
 */
export function peekCitizenReferral(member: string | undefined): string | undefined {
  if (typeof window === 'undefined') return
  const ref = window.__mdCitizenReferral
  if (!/^\/citizen\/?$/.test(window.location.pathname)) return
  if (!member || !ref || !REFERRAL_ADDRESS.test(ref)) return
  return ref.toLowerCase() === member.toLowerCase() ? undefined : ref
}

export function takeCitizenReferral(member: string | undefined): string | undefined {
  if (typeof window === 'undefined') return
  const ref = window.__mdCitizenReferral
  delete window.__mdCitizenReferral
  if (!/^\/citizen\/?$/.test(window.location.pathname)) return
  if (!member || !ref || !REFERRAL_ADDRESS.test(ref)) return
  return ref.toLowerCase() === member.toLowerCase() ? undefined : ref
}
