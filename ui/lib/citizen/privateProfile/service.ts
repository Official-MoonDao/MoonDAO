import { addToKit, removeFromKit, unsubscribeFromKit } from './kit'
import {
  deleteDraftPhoto,
  deleteProfilePhoto,
  ownerPhotoUrl,
  promoteDraftPhoto,
  saveProfilePhoto,
} from './photos'
import { errorMessage } from './read'
import { PRIVACY_NOTICE_VERSION, type OwnPrivateProfile, type PrivateProfileInput } from './shared'
import {
  deleteDraft,
  readDraft,
  readProfile,
  saveProfile,
  withProfileLock,
  type ProfileRecord,
  type StoredProfile,
} from './store'

/** Server-only operations on off-chain citizen profiles. */

export function toOwnProfile(tokenId: number, record: StoredProfile): OwnPrivateProfile {
  return {
    tokenId,
    name: record.name,
    bio: record.bio,
    city: record.city,
    discord: record.discord,
    twitter: record.twitter,
    instagram: record.instagram,
    linkedin: record.linkedin,
    website: record.website,
    email: record.email,
    isPublic: record.isPublic,
    newsletter: record.newsletter,
    image: record.photoId ? ownerPhotoUrl(tokenId, record.photoId) : '',
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  }
}

/**
 * Links a paid-for draft to its token. The caller has already checked on-chain
 * that `wallet` holds `tokenId`, and that it was minted with the placeholder.
 * Safe to repeat: a linked profile is returned as is, so a retry or the daily
 * job can never overwrite later edits.
 */
export async function linkDraft(
  userId: string,
  tokenId: number,
  wallet: string,
  now = Date.now()
): Promise<ProfileRecord | null> {
  const waiting = await readDraft(userId)
  if (waiting?.wallet !== wallet.toLowerCase()) return readProfile(tokenId)
  return withProfileLock(tokenId, async () => {
    const existing = await readProfile(tokenId)
    if (existing) return existing
    const draft = await readDraft(userId)
    if (draft?.wallet !== wallet.toLowerCase()) return null
    const { photo, ...fields } = draft
    const record: StoredProfile = {
      ...fields,
      status: 'active',
      photoId: photo ? await promoteDraftPhoto(userId, tokenId) : null,
      updatedAt: now,
      kitAdded: false,
      sent: {},
    }
    await saveProfile(tokenId, record)
    await deleteDraftPhoto(userId)
    await deleteDraft(userId)
    if (!record.newsletter || !(await subscribeQuietly(record.email))) return record
    const subscribed = { ...record, kitAdded: true }
    await saveProfile(tokenId, subscribed)
    return subscribed
  })
}

/** Failing to add someone to a newsletter must not cost them their profile. */
async function subscribeQuietly(email: string): Promise<boolean> {
  try {
    return await addToKit(email)
  } catch (error) {
    console.error('[private-profile] newsletter signup failed:', errorMessage(error))
    return false
  }
}

/**
 * Anyone can type any address into their profile. Only touch a subscription we
 * created or one whose owner we know, so nobody can unsubscribe someone else.
 */
export const mayLeaveKit = (record: StoredProfile) => record.kitAdded || record.emailVerified

/**
 * True when someone left the newsletter but we may not unsubscribe their old
 * address, so they have to use the link in the emails. `after` is null when the
 * profile is being erased.
 */
export function mustUnsubscribeThemselves(
  before: StoredProfile | null,
  after: Pick<PrivateProfileInput, 'newsletter' | 'email'> | null
): boolean {
  if (!before?.newsletter || mayLeaveKit(before)) return false
  return !after?.newsletter || after.email !== before.email
}

/**
 * Saves the owner's changes. `seen` is the record the request started from, or
 * null when there was nothing stored: after erasing a profile, or when a signup
 * expired before it was linked. Resolves to null when the profile was erased
 * in the meantime.
 */
export async function updateProfile(
  tokenId: number,
  seen: StoredProfile | null,
  input: PrivateProfileInput,
  origin: { wallet: string; country: string | null; emailVerified: boolean },
  now = Date.now()
): Promise<StoredProfile | null> {
  return withProfileLock(tokenId, async () => {
    const latest = await readProfile(tokenId)
    if (seen && latest?.status !== 'active') return null
    const record = latest?.status === 'active' ? latest : null
    const { emailVerified, ...created } = origin
    const base = record ?? {
      status: 'active' as const,
      ...created,
      photoId: null,
      noticeVersion: PRIVACY_NOTICE_VERSION,
      createdAt: now,
      kitAdded: false,
      sent: {},
    }
    const next: StoredProfile = { ...base, ...input, emailVerified, updatedAt: now }
    const emailChanged = record !== null && record.email !== next.email
    // Opting out has to work before we say it did, so this one may throw.
    if (record?.newsletter && (!next.newsletter || emailChanged)) {
      if (mayLeaveKit(record)) await unsubscribeFromKit(record.email)
      next.kitAdded = false
    }
    await saveProfile(tokenId, next)
    if (next.newsletter && (!record?.newsletter || emailChanged)) {
      if (await subscribeQuietly(next.email)) {
        next.kitAdded = true
        await saveProfile(tokenId, next)
      }
    }
    return next
  })
}

/** Replaces the photo, or removes it. Resolves to null when there is no profile. */
export async function setPhoto(
  tokenId: number,
  photo: Buffer | null
): Promise<StoredProfile | null> {
  return withProfileLock(tokenId, async () => {
    const record = await readProfile(tokenId)
    if (record?.status !== 'active') return null
    const photoId = photo ? await saveProfilePhoto(tokenId, photo) : null
    if (!photo) await deleteProfilePhoto(tokenId)
    const next = { ...record, photoId, updatedAt: Date.now() }
    await saveProfile(tokenId, next)
    return next
  })
}

/** Changes what the daily job keeps on a profile. Does nothing once it is erased. */
async function noteCare(tokenId: number, change: (record: StoredProfile) => StoredProfile) {
  await withProfileLock(tokenId, async () => {
    const record = await readProfile(tokenId)
    if (record?.status === 'active') await saveProfile(tokenId, change(record))
  })
}

export const markSent = (tokenId: number, key: string, at: number) =>
  noteCare(tokenId, (record) => ({ ...record, sent: { ...record.sent, [key]: at } }))

export const markRefused = (tokenId: number, key: string) =>
  noteCare(tokenId, (record) => ({
    ...record,
    refused: { ...record.refused, [key]: (record.refused?.[key] ?? 0) + 1 },
  }))

export const setEndedAt = (tokenId: number, endedAt: number | undefined) =>
  noteCare(tokenId, (record) => ({ ...record, endedAt }))

/**
 * Erases everything we hold about a citizen except the token id itself. The
 * profile goes last, so a failed step leaves the owner able to try again.
 */
export async function eraseProfile(tokenId: number, now = Date.now()) {
  await withProfileLock(tokenId, async () => {
    const record = await readProfile(tokenId)
    if (record?.status === 'erased') return
    await deleteProfilePhoto(tokenId)
    if (record && mayLeaveKit(record)) await removeFromKit(tokenId, record.email)
    await saveProfile(tokenId, { status: 'erased', erasedAt: now })
  })
}
