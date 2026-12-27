import { getAccessToken } from '@privy-io/react-auth'
import { isValidEmail } from '@/lib/marketplace/vendorEmail'

const MAX_NAME_LENGTH = 120
const MAX_EMAIL_LENGTH = 320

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

async function sendContact(
  method: 'POST' | 'PUT',
  body: { name: string; email: string; contactId?: string }
): Promise<string> {
  const send = async (token: string) =>
    fetch('/api/citizen/contact', {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    })

  const accessToken = await waitForPrivyAccessToken()
  if (!accessToken) {
    throw new Error('Your sign-in session is not ready yet. Please try again.')
  }

  let res = await send(accessToken)
  if (res.status === 401) {
    await sleep(300)
    const refreshed = await waitForPrivyAccessToken(getAccessToken, {
      maxAttempts: 3,
      delayMs: 250,
    })
    if (refreshed) {
      res = await send(refreshed)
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
  return data.contactId
}

export async function submitNativeCitizenProfile(input: {
  name: string
  email: string
}): Promise<{ contactId: string; name: string; email: string }> {
  const validated = validateCitizenProfileInput(input)
  if (!validated.ok) {
    throw new Error(validated.error)
  }
  const { name, email } = validated
  return { contactId: await sendContact('POST', { name, email }), name, email }
}

/** Changes the email behind a contact id that is already on the citizen's profile. */
export async function updateNativeCitizenEmail(input: {
  contactId: string
  name: string
  email: string
}): Promise<string> {
  const validated = validateCitizenProfileInput(input)
  if (!validated.ok) {
    throw new Error(validated.error)
  }
  const { name, email } = validated
  await sendContact('PUT', { name, email, contactId: input.contactId })
  return email
}
