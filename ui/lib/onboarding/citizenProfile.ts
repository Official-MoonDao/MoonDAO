import { getAccessToken } from '@privy-io/react-auth'
import { isValidEmail } from '@/lib/marketplace/vendorEmail'

export const PROFILE_DRAFT_SESSION_KEY = 'CreateCitizen_profileDraft'
const MAX_NAME_LENGTH = 120
const MAX_EMAIL_LENGTH = 320

export type CitizenProfileDraft = {
  name: string
  email: string
  pendingSubmit?: boolean
}

export type CitizenProfileValidation =
  | { ok: true; name: string; email: string }
  | { ok: false; field: 'name' | 'email'; error: string }

export function validateCitizenProfileInput(input: {
  name: string
  email: string
}): CitizenProfileValidation {
  const name = (input.name || '').trim()
  if (!name) {
    return { ok: false, field: 'name', error: 'Enter a display name or alias.' }
  }
  if (name.length > MAX_NAME_LENGTH) {
    return {
      ok: false,
      field: 'name',
      error: `Name must be ${MAX_NAME_LENGTH} characters or fewer.`,
    }
  }

  const email = (input.email || '').trim().toLowerCase()
  if (!email || email.length > MAX_EMAIL_LENGTH || !isValidEmail(email)) {
    return { ok: false, field: 'email', error: 'Enter a valid email address.' }
  }

  return { ok: true, name, email }
}

export function normalizeOtpCode(raw: string): string {
  return (raw || '').replace(/\D/g, '').slice(0, 6)
}

export function extractPrivyUserEmail(user: any): string {
  if (!user || typeof user !== 'object') return ''
  const direct = user.email?.address || user.google?.email
  if (typeof direct === 'string' && isValidEmail(direct)) {
    return direct.trim().toLowerCase()
  }
  const linked = Array.isArray(user.linkedAccounts) ? user.linkedAccounts : []
  for (const account of linked) {
    const candidate = account?.address || account?.email
    if (
      (account?.type === 'email' || account?.type === 'google_oauth') &&
      typeof candidate === 'string' &&
      isValidEmail(candidate)
    ) {
      return candidate.trim().toLowerCase()
    }
  }
  return ''
}

export function readProfileDraftFromSession(): CitizenProfileDraft | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(PROFILE_DRAFT_SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const name = typeof parsed.name === 'string' ? parsed.name : ''
    const email = typeof parsed.email === 'string' ? parsed.email : ''
    const pendingSubmit = Boolean(parsed.pendingSubmit)
    if (!name && !email && !pendingSubmit) return null
    return { name, email, pendingSubmit }
  } catch {
    return null
  }
}

export function writeProfileDraftToSession(draft: CitizenProfileDraft) {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.setItem(PROFILE_DRAFT_SESSION_KEY, JSON.stringify(draft))
  } catch {
    /* ignore quota/private-mode errors */
  }
}

export function clearProfileDraftSession() {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.removeItem(PROFILE_DRAFT_SESSION_KEY)
  } catch {
    /* ignore */
  }
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function waitForPrivyAccessToken(
  fetchToken: () => Promise<string | null> = getAccessToken,
  options: { maxAttempts?: number; delayMs?: number } = {}
): Promise<string | null> {
  const maxAttempts = options.maxAttempts ?? 8
  const delayMs = options.delayMs ?? 250
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const token = await fetchToken()
      if (token) return token
    } catch {
      // Transient Privy token fetch failure right after sign-in; retry briefly.
    }
    if (attempt < maxAttempts) {
      await sleep(delayMs)
    }
  }
  return null
}

export async function submitNativeCitizenProfile(input: {
  name: string
  email: string
}): Promise<{ contactId: string; name: string; email: string }> {
  const validated = validateCitizenProfileInput(input)
  if (!validated.ok) {
    throw new Error(validated.error)
  }

  const postContact = async (token: string) =>
    fetch('/api/citizen/contact', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        name: validated.name,
        email: validated.email,
      }),
    })

  const accessToken = await waitForPrivyAccessToken()
  if (!accessToken) {
    throw new Error('Your sign-in session is not ready yet. Please try again.')
  }

  let res = await postContact(accessToken)
  if (res.status === 401) {
    await sleep(300)
    const refreshed = await waitForPrivyAccessToken(getAccessToken, { maxAttempts: 3, delayMs: 250 })
    if (refreshed) {
      res = await postContact(refreshed)
    }
  }

  const data = await res.json().catch(() => ({}))
  if (!res.ok || typeof data?.contactId !== 'string' || !data.contactId) {
    const message =
      typeof data?.message === 'string' && data.message
        ? data.message
        : `Failed to save your profile (HTTP ${res.status}).`
    const err = new Error(message) as Error & { status?: number }
    err.status = res.status
    throw err
  }

  return {
    contactId: data.contactId,
    name: validated.name,
    email: validated.email,
  }
}
