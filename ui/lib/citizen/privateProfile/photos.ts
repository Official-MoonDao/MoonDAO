import { Storage } from '@google-cloud/storage'
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto'
import sharp from 'sharp'
import { privatePhotoUrl } from './shared'
import { isProductionRuntime } from './store'

/**
 * Server-only photo storage for off-chain profiles. Objects live in a private
 * EU bucket (EUROPE_PHOTO_BUCKET) and are only served through our own route, so
 * nothing is pinned to IPFS and deleting the object really removes the photo.
 */

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024
const PHOTO_SIZE = 1024

const globals = globalThis as unknown as { __europePhotos?: Map<string, Buffer> }

type PhotoStore = {
  put(path: string, data: Buffer): Promise<void>
  read(path: string): Promise<Buffer | null>
  removePrefix(prefix: string): Promise<void>
}

const memoryPhotos = (): PhotoStore => {
  const files = (globals.__europePhotos ??= new Map())
  return {
    put: async (path, data) => void files.set(path, data),
    read: async (path) => files.get(path) ?? null,
    removePrefix: async (prefix) => {
      for (const path of [...files.keys()]) if (path.startsWith(prefix)) files.delete(path)
    },
  }
}

let cached: PhotoStore | null = null

function photoStore(): PhotoStore {
  if (cached) return cached
  const bucketName = process.env.EUROPE_PHOTO_BUCKET
  const encoded = process.env.GCS_CREDENTIALS
  if (!bucketName || !encoded) {
    if (isProductionRuntime()) throw new Error('Private photo storage is not configured')
    return memoryPhotos()
  }
  const credentials = JSON.parse(Buffer.from(encoded, 'base64').toString('utf-8'))
  const bucket = new Storage({ credentials }).bucket(bucketName)
  cached = {
    put: async (path, data) => {
      await bucket.file(path).save(data, {
        resumable: false,
        contentType: 'image/webp',
        metadata: { cacheControl: 'private, no-store' },
      })
    },
    read: async (path) => {
      try {
        const [data] = await bucket.file(path).download()
        return data
      } catch (error: any) {
        if (error?.code === 404) return null
        throw error
      }
    },
    removePrefix: async (prefix) => {
      await bucket.deleteFiles({ prefix })
    },
  }
  return cached
}

/** Re-encoding drops EXIF data, which can hold the place a photo was taken. */
export async function cleanPhoto(input: Buffer): Promise<Buffer> {
  return sharp(input, { limitInputPixels: 50_000_000 })
    .rotate()
    .resize(PHOTO_SIZE, PHOTO_SIZE, { fit: 'cover', withoutEnlargement: true })
    .webp({ quality: 85 })
    .toBuffer()
}

const draftFolder = (userId: string) =>
  `drafts/${createHash('sha256').update(userId).digest('hex')}/`
const profileFolder = (tokenId: number) => `profiles/${tokenId}/`

export const saveDraftPhoto = (userId: string, photo: Buffer) =>
  photoStore().put(`${draftFolder(userId)}photo.webp`, photo)

export const deleteDraftPhoto = (userId: string) => photoStore().removePrefix(draftFolder(userId))

export async function saveProfilePhoto(tokenId: number, photo: Buffer): Promise<string> {
  const photoId = randomBytes(12).toString('hex')
  // One photo per citizen: a replaced photo is erased, not kept as history.
  await photoStore().removePrefix(profileFolder(tokenId))
  await photoStore().put(`${profileFolder(tokenId)}${photoId}.webp`, photo)
  return photoId
}

export const readProfilePhoto = (tokenId: number, photoId: string) =>
  photoStore().read(`${profileFolder(tokenId)}${photoId}.webp`)

export const deleteProfilePhoto = (tokenId: number) =>
  photoStore().removePrefix(profileFolder(tokenId))

export async function promoteDraftPhoto(userId: string, tokenId: number): Promise<string | null> {
  const photo = await photoStore().read(`${draftFolder(userId)}photo.webp`)
  return photo ? saveProfilePhoto(tokenId, photo) : null
}

const OWNER_LINK_SECONDS = 60 * 60

function signature(tokenId: number, photoId: string, expires: number): string {
  const secret = process.env.EUROPE_REDIS_TOKEN || (isProductionRuntime() ? '' : 'dev-only')
  if (!secret) throw new Error('Private profile storage is not configured')
  return createHmac('sha256', secret).update(`photo:${tokenId}:${photoId}:${expires}`).digest('hex')
}

/** A one-hour link, so an owner can see their photo while the profile is hidden. */
export function ownerPhotoUrl(tokenId: number, photoId: string, now = Date.now()): string {
  const expires = Math.floor(now / 1000) + OWNER_LINK_SECONDS
  return privatePhotoUrl(
    tokenId,
    photoId,
    `&e=${expires}&s=${signature(tokenId, photoId, expires)}`
  )
}

export function isValidOwnerLink(
  tokenId: number,
  photoId: string,
  expires: number,
  provided: string,
  now = Date.now()
): boolean {
  if (!Number.isSafeInteger(expires) || expires * 1000 < now) return false
  const expected = Buffer.from(signature(tokenId, photoId, expires))
  const given = Buffer.from(provided)
  return expected.length === given.length && timingSafeEqual(expected, given)
}
