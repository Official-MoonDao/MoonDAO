import { rateLimit } from 'middleware/rateLimit'
import { secureHeaders } from 'middleware/secureHeaders'
import withMiddleware from 'middleware/withMiddleware'
import { NextApiRequest, NextApiResponse } from 'next'
import { redactKitBody } from '@/lib/convert-kit/kitSubscribe'
import { isAllowedTagRequest } from '@/lib/convert-kit/tagRequest'

/** Answers 400 when Kit refuses the request and 502 when Kit can't be reached or fails. */
export async function handler(req: NextApiRequest, res: NextApiResponse) {
  secureHeaders(res)
  if (req.method !== 'POST') {
    return res.status(400).json({ success: false })
  }

  const { email, tagId } = req.body || {}
  if (!isAllowedTagRequest(email, tagId)) {
    return res.status(400).json({ success: false })
  }

  const apiKey = process.env.CONVERT_KIT_API_KEY
  if (!apiKey) {
    console.error('[kit-tag] CONVERT_KIT_API_KEY is not set')
    return res.status(502).json({ success: false })
  }

  try {
    const response = await fetch(`https://api.convertkit.com/v3/tags/${tagId}/subscribe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: apiKey, email }),
    })
    if (!response.ok) {
      const body = await response.text().catch(() => '')
      console.error('[kit-tag] Kit refused the tag:', response.status, redactKitBody(body))
      const refused = response.status >= 400 && response.status < 500 && response.status !== 429
      return res.status(refused ? 400 : 502).json({ success: false })
    }
    return res.status(200).json({ success: true })
  } catch (error) {
    console.error('[kit-tag] Could not reach Kit:', error)
    return res.status(502).json({ success: false })
  }
}

export default withMiddleware(handler, rateLimit)
