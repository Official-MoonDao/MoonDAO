import { authMiddleware } from 'middleware/authMiddleware'
import { rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { findOwnPrivateCitizen } from '@/lib/citizen/privateProfile/owner'
import {
  cleanPhoto,
  MAX_PHOTO_BYTES,
  ownerPhotoUrl,
  saveDraftPhoto,
} from '@/lib/citizen/privateProfile/photos'
import { errorMessage } from '@/lib/citizen/privateProfile/read'
import { readCaller } from '@/lib/citizen/privateProfile/request'
import { setPhoto } from '@/lib/citizen/privateProfile/service'
import { profileStorageReady, readDraft, saveDraft } from '@/lib/citizen/privateProfile/store'

export const config = { api: { bodyParser: false } }

async function readBody(req: NextApiRequest): Promise<Buffer | null> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_PHOTO_BYTES) return null
    chunks.push(chunk as Buffer)
  }
  return Buffer.concat(chunks)
}

/**
 * POST the raw image bytes; DELETE removes the current photo. Before the mint
 * the photo joins the saved signup (`?for=signup`); after it, the profile.
 */
async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader('Cache-Control', 'private, no-store')
  if (req.method !== 'POST' && req.method !== 'DELETE') {
    return res.status(405).json({ error: 'Method not allowed' })
  }
  if (!profileStorageReady()) return res.status(503).json({ error: 'Not available yet.' })

  try {
    const caller = await readCaller(req)
    if (!caller) return res.status(401).json({ error: 'Please sign in again.' })

    let photo: Buffer | null = null
    if (req.method === 'POST') {
      const body = await readBody(req)
      if (!body) return res.status(413).json({ error: 'That photo is too large.' })
      try {
        photo = await cleanPhoto(body)
      } catch {
        return res.status(400).json({ error: 'That file is not a photo we can read.' })
      }
    }

    if (photo && req.query.for === 'signup') {
      const draft = await readDraft(caller.userId)
      if (!draft) return res.status(409).json({ error: 'Please save your profile first.' })
      await saveDraftPhoto(caller.userId, photo)
      await saveDraft(caller.userId, { ...draft, photo: true, updatedAt: Date.now() })
      return res.status(200).json({ ok: true })
    }

    const own = await findOwnPrivateCitizen(caller)
    if (own?.record?.status !== 'active') {
      return res.status(404).json({ error: 'No private profile found.' })
    }
    const saved = await setPhoto(own.tokenId, photo)
    if (!saved) return res.status(404).json({ error: 'No private profile found.' })
    return res
      .status(200)
      .json({ image: saved.photoId ? ownerPhotoUrl(own.tokenId, saved.photoId) : '' })
  } catch (error) {
    console.error('[private-profile] photo failed:', errorMessage(error))
    return res.status(503).json({ error: 'Something went wrong. Please try again.' })
  }
}

export default withMiddleware(handler, rateLimit, authMiddleware)
