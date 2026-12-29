import useSWR, { mutate } from 'swr'
import { waitForPrivyAccessToken } from '@/lib/onboarding/citizenProfile'
import { keepNameOutOfLinks } from '@/lib/subscription/pretty-links'
import { compressImageForStorage } from '@/lib/utils/images'
import { getAttribute } from '@/lib/utils/nft'
import { useActiveAccount } from '@/lib/wallet/hooks'
import {
  PRIVATE_SIGNUP_STORAGE_KEY,
  type OwnPrivateProfile,
  type PrivateProfileInput,
} from './shared'

/** Browser side of off-chain profiles. */

const PATH = '/api/citizen/private-profile'

export type OwnProfileState =
  | { state: 'none' }
  | { state: 'empty' | 'erased'; tokenId: number }
  | { state: 'active'; tokenId: number; profile: OwnPrivateProfile }

/** `unsubscribeByLink`: we may not take the old address off the newsletter for them. */
export type OwnProfileChange = OwnProfileState & { unsubscribeByLink?: boolean }

const EMPTY_INPUT: PrivateProfileInput = {
  name: '',
  bio: '',
  city: '',
  discord: '',
  twitter: '',
  instagram: '',
  linkedin: '',
  website: '',
  email: '',
  isPublic: false,
  newsletter: false,
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await waitForPrivyAccessToken()
  if (!token) throw new Error('Your sign-in session is not ready yet. Please try again.')
  const res = await fetch(path, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${token}` },
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(data?.error || 'Something went wrong. Please try again.')
  return data as T
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})

async function photoRequest(photo: File): Promise<RequestInit> {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: await compressImageForStorage(photo, 1024, 0.9),
  }
}

/** Saves the signup before payment. Throws if anything did not save. */
export async function saveSignup(input: {
  wallet: string
  statedCountry: string | null
  profile: PrivateProfileInput
  photo: File | null
}): Promise<void> {
  const { photo, ...body } = input
  await call(PATH, json('POST', body))
  if (photo) await call(`${PATH}/photo?for=signup`, await photoRequest(photo))
}

export const readOwnProfile = () => call<OwnProfileState>(PATH)
/**
 * Changes only what is given. The server takes whole profiles, so the rest is
 * read again first instead of trusting what this page loaded earlier.
 */
export async function updateOwnProfile(
  changes: Partial<PrivateProfileInput>
): Promise<OwnProfileChange> {
  const own = await readOwnProfile()
  const current = own.state === 'active' ? own.profile : EMPTY_INPUT
  const profile = Object.fromEntries(
    Object.keys(EMPTY_INPUT).map((key) => {
      const field = key as keyof PrivateProfileInput
      return [field, changes[field] ?? current[field]]
    })
  )
  return call<OwnProfileChange>(PATH, json('PATCH', profile))
}
export const eraseOwnProfile = () => call<OwnProfileChange>(PATH, { method: 'DELETE' })
export const downloadOwnProfile = () => call<Record<string, unknown>>(`${PATH}?download=1`)
export const saveOwnPhoto = async (photo: File) =>
  call<{ image: string }>(`${PATH}/photo`, await photoRequest(photo))
export const removeOwnPhoto = () => call<{ image: string }>(`${PATH}/photo`, { method: 'DELETE' })

/** After the mint: wait until the server has linked the profile to the new token. */
export async function waitForLinkedProfile(attempts = 12, delayMs = 2500): Promise<boolean> {
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, delayMs))
    const own = await readOwnProfile().catch(() => null)
    if (own?.state === 'active') return true
  }
  return false
}

const ownKey = (address?: string) => (address ? [PATH, address.toLowerCase()] : null)

export const refreshOwnProfile = (address?: string) => mutate(ownKey(address))

/** What we hold about the signed-in citizen, while `enabled`. */
export function useOwnProfileState(enabled = true) {
  const address = useActiveAccount()?.address
  const { data, error } = useSWR(enabled ? ownKey(address) : null, readOwnProfile, {
    revalidateOnFocus: false,
    dedupingInterval: 60_000,
    // The signed photo link lasts an hour.
    refreshInterval: 45 * 60_000,
  })
  return { own: data ?? null, error, refresh: () => refreshOwnProfile(address) }
}

/** The signed-in citizen's own profile, even while it is hidden from others. */
export function useOwnPrivateProfile(enabled: boolean): OwnPrivateProfile | null {
  const { own } = useOwnProfileState(enabled)
  return own?.state === 'active' ? own.profile : null
}

export const isOffchainCitizen = (nft: any): boolean =>
  getAttribute(nft?.metadata?.attributes, 'offchain')?.value === 'true'

/**
 * Adds the owner's profile to their citizen record. While it is hidden,
 * `metadata` keeps saying what everyone else sees, because much of the site
 * posts, links or pre-fills the name it finds there. Only a screen that nobody
 * but the owner sees may read the real one, through `ownerView`.
 */
export function attachOwnProfile(nft: any, profile: OwnPrivateProfile | null): any {
  if (!profile || !isOffchainCitizen(nft) || Number(nft.metadata.id) !== profile.tokenId) {
    return nft
  }
  return profile.isPublic ? withOwnProfile(nft, profile) : { ...nft, ownProfile: profile }
}

/** A citizen as their owner sees them. Never post, log or link with the result. */
export const ownerView = (nft: any): any => withOwnProfile(nft, nft?.ownProfile ?? null)

/** Replaces the public version with the owner's real profile, for the owner's own eyes. */
export function withOwnProfile(nft: any, profile: OwnPrivateProfile | null): any {
  if (!profile || !isOffchainCitizen(nft) || Number(nft.metadata.id) !== profile.tokenId) {
    return nft
  }
  if (!profile.isPublic) keepNameOutOfLinks(profile.tokenId)
  const values: Record<string, string> = {
    location: profile.city ? JSON.stringify({ name: profile.city }) : '',
    website: profile.website,
    discord: profile.discord,
    twitter: profile.twitter,
    instagram: profile.instagram,
    linkedin: profile.linkedin,
    view: profile.isPublic ? 'public' : 'private',
  }
  return {
    ...nft,
    metadata: {
      ...nft.metadata,
      name: profile.name,
      description: profile.bio,
      image: profile.image || nft.metadata.image,
      attributes: nft.metadata.attributes.map((attribute: any) =>
        attribute.trait_type in values
          ? { ...attribute, value: values[attribute.trait_type] }
          : attribute
      ),
    },
  }
}

export function startedPrivateSignup(): boolean {
  try {
    return localStorage.getItem(PRIVATE_SIGNUP_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function rememberPrivateSignup() {
  try {
    localStorage.setItem(PRIVATE_SIGNUP_STORAGE_KEY, '1')
  } catch {
    /* Private browsing: the country check still decides. */
  }
}
