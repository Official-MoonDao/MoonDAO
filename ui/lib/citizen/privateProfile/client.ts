import useSWR, { mutate } from 'swr'
import { useActiveAccount } from 'thirdweb/react'
import { waitForPrivyAccessToken } from '@/lib/onboarding/citizenProfile'
import { keepNameOutOfLinks } from '@/lib/subscription/pretty-links'
import { compressImageForStorage } from '@/lib/utils/images'
import { getAttribute } from '@/lib/utils/nft'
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
export const updateOwnProfile = (profile: PrivateProfileInput) =>
  call<OwnProfileState>(PATH, json('PATCH', profile))
export const eraseOwnProfile = () => call<OwnProfileState>(PATH, { method: 'DELETE' })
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

/** The signed-in citizen's own profile, even while it is hidden from others. */
export function useOwnPrivateProfile(enabled: boolean): OwnPrivateProfile | null {
  const address = useActiveAccount()?.address
  const { data } = useSWR(enabled ? ownKey(address) : null, readOwnProfile, {
    revalidateOnFocus: false,
    dedupingInterval: 60_000,
    // The signed photo link lasts an hour.
    refreshInterval: 45 * 60_000,
  })
  return data?.state === 'active' ? data.profile : null
}

export const isOffchainCitizen = (nft: any): boolean =>
  getAttribute(nft?.metadata?.attributes, 'offchain')?.value === 'true'

/** Shows owners their real profile where everyone else sees the public version. */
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
