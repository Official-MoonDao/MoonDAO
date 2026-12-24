import { getAccessToken } from '@privy-io/react-auth'
import { isValidEmail } from '@/lib/marketplace/vendorEmail'
import { waitForPrivyAccessToken } from '@/lib/onboarding/citizenProfile'
import { TeamData } from '@/lib/typeform/teamFormData'
import { addHttpsIfMissing } from '@/lib/utils/strings'

export const TEAM_PROFILE_DRAFT_SESSION_KEY = 'CreateTeam_profileDraft'
const MAX_TEAM_NAME_LENGTH = 120
const MAX_TEAM_EMAIL_LENGTH = 320
const MAX_TEAM_DESCRIPTION_LENGTH = 1000
const MAX_TEAM_LINK_LENGTH = 300

export type TeamVisibility = 'public' | 'private'

export type TeamProfileInput = {
  name: string
  email: string
  description?: string
  website?: string
  twitter?: string
  communications?: string
  view?: TeamVisibility
}

export type TeamProfileDraft = {
  name: string
  email: string
  description: string
  website: string
  twitter: string
  communications: string
  view: TeamVisibility
}

export type TeamProfileField = Exclude<keyof TeamProfileDraft, 'view'>

export type TeamProfileValidation =
  | {
      ok: true
      name: string
      email: string
      description: string
      website: string
      twitter: string
      communications: string
      view: TeamVisibility
    }
  | {
      ok: false
      field: TeamProfileField
      error: string
    }

function normalizeOptionalUrl(raw: string | undefined): string {
  const trimmed = (raw || '').trim()
  if (!trimmed) return ''
  return addHttpsIfMissing(trimmed)
}

function normalizeTwitterUrl(raw: string | undefined): string {
  const trimmed = (raw || '').trim()
  if (!trimmed) return ''
  if (/^@?[a-zA-Z0-9_]{1,15}$/.test(trimmed)) {
    return `https://x.com/${trimmed.replace(/^@/, '')}`
  }
  return addHttpsIfMissing(trimmed)
}

export function validateTeamProfileInput(input: TeamProfileInput): TeamProfileValidation {
  const name = (input.name || '').trim()
  if (!name) {
    return { ok: false, field: 'name', error: 'Enter a team name.' }
  }
  if (name.length > MAX_TEAM_NAME_LENGTH) {
    return {
      ok: false,
      field: 'name',
      error: `Team name must be ${MAX_TEAM_NAME_LENGTH} characters or fewer.`,
    }
  }

  const email = (input.email || '').trim().toLowerCase()
  if (!email || email.length > MAX_TEAM_EMAIL_LENGTH || !isValidEmail(email)) {
    return { ok: false, field: 'email', error: 'Enter a valid email address.' }
  }

  const description = (input.description || '').trim()
  if (description.length > MAX_TEAM_DESCRIPTION_LENGTH) {
    return {
      ok: false,
      field: 'description',
      error: `Description must be ${MAX_TEAM_DESCRIPTION_LENGTH} characters or fewer.`,
    }
  }

  const website = normalizeOptionalUrl(input.website)
  if (website.length > MAX_TEAM_LINK_LENGTH) {
    return {
      ok: false,
      field: 'website',
      error: `Website URL must be ${MAX_TEAM_LINK_LENGTH} characters or fewer.`,
    }
  }

  const twitter = normalizeTwitterUrl(input.twitter)
  if (twitter.length > MAX_TEAM_LINK_LENGTH) {
    return {
      ok: false,
      field: 'twitter',
      error: `X / Twitter link must be ${MAX_TEAM_LINK_LENGTH} characters or fewer.`,
    }
  }

  const communications = normalizeOptionalUrl(input.communications)
  if (communications.length > MAX_TEAM_LINK_LENGTH) {
    return {
      ok: false,
      field: 'communications',
      error: `Community link must be ${MAX_TEAM_LINK_LENGTH} characters or fewer.`,
    }
  }

  const view: TeamVisibility = input.view === 'private' ? 'private' : 'public'

  return {
    ok: true,
    name,
    email,
    description,
    website,
    twitter,
    communications,
    view,
  }
}

export function readTeamProfileDraftFromSession(): TeamProfileDraft | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(TEAM_PROFILE_DRAFT_SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return null
    const name = typeof parsed.name === 'string' ? parsed.name : ''
    const email = typeof parsed.email === 'string' ? parsed.email : ''
    const description = typeof parsed.description === 'string' ? parsed.description : ''
    const website = typeof parsed.website === 'string' ? parsed.website : ''
    const twitter = typeof parsed.twitter === 'string' ? parsed.twitter : ''
    const communications = typeof parsed.communications === 'string' ? parsed.communications : ''
    const view: TeamVisibility = parsed.view === 'private' ? 'private' : 'public'
    if (!name && !email && !description && !website && !twitter && !communications) {
      return null
    }
    return {
      name,
      email,
      description,
      website,
      twitter,
      communications,
      view,
    }
  } catch {
    return null
  }
}

export function writeTeamProfileDraftToSession(draft: TeamProfileDraft) {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.setItem(TEAM_PROFILE_DRAFT_SESSION_KEY, JSON.stringify(draft))
  } catch {
    /* ignore quota/private-mode errors */
  }
}

export function clearTeamProfileDraftSession() {
  if (typeof window === 'undefined') return
  try {
    sessionStorage.removeItem(TEAM_PROFILE_DRAFT_SESSION_KEY)
  } catch {
    /* ignore */
  }
}

/** True when a profile that is already saved still says what the form says. */
export function sameTeamProfile(saved: TeamData, profile: Required<TeamProfileInput>): boolean {
  return (
    saved.name === profile.name &&
    saved.description === profile.description &&
    saved.website === profile.website &&
    saved.twitter === profile.twitter &&
    saved.communications === profile.communications &&
    saved.view === profile.view
  )
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function submitNativeTeamProfile(
  input: TeamProfileInput
): Promise<{ teamData: TeamData; email: string }> {
  const validated = validateTeamProfileInput(input)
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
    throw new Error('You are still being signed in. Nothing was charged. Try again.')
  }

  let res = await postContact(accessToken)
  if (res.status === 401) {
    await sleep(300)
    const refreshed = await waitForPrivyAccessToken(getAccessToken, {
      maxAttempts: 3,
      delayMs: 250,
    })
    if (refreshed) {
      res = await postContact(refreshed)
    }
  }

  const data = await res.json().catch(() => ({}))
  if (!res.ok || typeof data?.contactId !== 'string' || !data.contactId) {
    const message =
      typeof data?.message === 'string' && data.message
        ? data.message
        : 'We could not save your team. Nothing was charged. Try again in a moment.'
    const err = new Error(message) as Error & { status?: number }
    err.status = res.status
    throw err
  }

  return {
    email: validated.email,
    teamData: {
      name: validated.name,
      description: validated.description,
      twitter: validated.twitter,
      communications: validated.communications,
      website: validated.website,
      view: validated.view,
      formResponseId: data.contactId,
    },
  }
}
