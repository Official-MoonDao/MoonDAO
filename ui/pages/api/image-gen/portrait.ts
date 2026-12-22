import { authMiddleware } from 'middleware/authMiddleware'
import { imageJobRateLimit, rateLimit } from 'middleware/rateLimit'
import { secureHeaders } from 'middleware/secureHeaders'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { enforceRegionNotRestricted, isRegionRestrictedRequest } from '@/lib/geo'
import {
  generatePortrait,
  MAX_PORTRAIT_INPUT_BYTES,
  PORTRAIT_ERROR_STATUS,
  portraitServerTiming,
  readBodyWithLimit,
  selectGatewayToken,
  validatePortraitHeaders,
  validatePortraitPhoto,
  type PortraitErrorCode,
} from '@/lib/image-generator/astronautPortrait'
import { previewModelOverride } from '@/lib/image-generator/portraitModelOverride'

export const config = {
  api: { bodyParser: false, responseLimit: false },
  maxDuration: 60,
}

function requireUserForPost(req: NextApiRequest, res: NextApiResponse, next: () => void) {
  return req.method === 'POST' ? authMiddleware(req, res, next) : next()
}

async function handler(req: NextApiRequest, res: NextApiResponse) {
  secureHeaders(res)
  res.setHeader('Cache-Control', 'no-store')

  const token = selectGatewayToken(process.env, req.headers)

  if (req.method === 'GET') {
    return res.status(200).json({ available: Boolean(token) && !isRegionRestrictedRequest(req) })
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST')
    return res.status(405).json({ error: 'method-not-allowed' })
  }
  if (!enforceRegionNotRestricted(req, res)) return

  const fail = (error: PortraitErrorCode) =>
    res.status(PORTRAIT_ERROR_STATUS[error]).json({ error })

  if (!token) return fail('unavailable')

  const headerError = validatePortraitHeaders(req.headers)
  if (headerError) return fail(headerError)

  const photo = await readBodyWithLimit(req, MAX_PORTRAIT_INPUT_BYTES)
  if (!photo) return fail('too-large')

  const photoError = validatePortraitPhoto(photo)
  if (photoError) return fail(photoError)

  const disconnected = new AbortController()
  res.on('close', () => disconnected.abort())

  const result = await generatePortrait({
    photo,
    token,
    models: previewModelOverride(req.query.model, process.env.VERCEL_ENV),
    signal: disconnected.signal,
  })
  res.setHeader('Server-Timing', portraitServerTiming(result.attempts))

  if (!result.ok) {
    if (!disconnected.signal.aborted) {
      console.error('[portrait] generation failed:', portraitServerTiming(result.attempts))
    }
    return fail(result.error)
  }

  res.setHeader('Content-Type', result.image.contentType)
  res.setHeader('Content-Length', result.image.bytes.byteLength)
  return res.status(200).send(result.image.bytes)
}

export default withMiddleware(handler, rateLimit, requireUserForPost, imageJobRateLimit)
