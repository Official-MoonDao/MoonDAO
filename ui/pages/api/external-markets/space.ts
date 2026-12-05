/**
 * Live space prediction markets from Polymarket and Kalshi for the /deprize
 * index (read-only).
 *
 * Usage:  GET /api/external-markets/space  →  { events: ExternalEvent[] }
 *
 * Never 5xx: on any failure it returns 200 with an empty list so the
 * client section simply hides.
 */
import { NextApiRequest, NextApiResponse } from 'next'
import { getExternalSpaceMarkets } from '@/lib/externalMarkets/space'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  try {
    const events = await getExternalSpaceMarkets()
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=900')
    return res.status(200).json({ events })
  } catch (err: any) {
    console.error('external-markets/space failed:', err?.message || err)
    res.setHeader('Cache-Control', 'no-store')
    return res.status(200).json({ events: [] })
  }
}
