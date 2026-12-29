import { rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { isValidOwnerLink, readProfilePhoto } from '@/lib/citizen/privateProfile/photos'
import { errorMessage } from '@/lib/citizen/privateProfile/read'
import { profileStorageReady, readProfile } from '@/lib/citizen/privateProfile/store'

/** Serves a photo when the profile is public, or to its owner's signed link. */
async function handler(req: NextApiRequest, res: NextApiResponse): Promise<any> {
  if (req.method !== 'GET') return res.status(405).end()
  res.setHeader('Cache-Control', 'private, no-store')
  const { tokenId: rawId, v, e, s } = req.query
  const tokenId = Number(rawId)
  if (!/^\d{1,9}$/.test(String(rawId)) || typeof v !== 'string' || !profileStorageReady()) {
    return res.status(404).end()
  }
  try {
    const record = await readProfile(tokenId)
    if (record?.status !== 'active' || !record.photoId || record.photoId !== v) {
      return res.status(404).end()
    }
    const signed = typeof s === 'string' && isValidOwnerLink(tokenId, v, Number(e), s)
    if (!record.isPublic && !signed) return res.status(404).end()
    const photo = await readProfilePhoto(tokenId, v)
    if (!photo) return res.status(404).end()
    // Short, so hiding or erasing a profile takes its photo down within a minute.
    if (!signed) res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=60')
    res.setHeader('Content-Type', 'image/webp')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    return res.status(200).send(photo)
  } catch (error) {
    console.error('[private-photo] read failed:', errorMessage(error))
    return res.status(503).end()
  }
}

export default withMiddleware(handler, rateLimit)
