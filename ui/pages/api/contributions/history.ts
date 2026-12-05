import type { NextApiRequest, NextApiResponse } from 'next'
import { getContributions } from '@/lib/contributions/getContributions'
import {
  isWalletAddress,
  paginateEntries,
  parsePageParams,
  type HistoryPage,
} from '@/lib/contributions/history'

/**
 * One wallet's contributions from both stores, newest first, a page at a time.
 * GET /api/contributions/history?wallet=0x…&offset=0&limit=20
 *
 * Archived rows are matched by wallet only. A row with no wallet belongs to no
 * profile, however closely its display name matches a Citizen's.
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<HistoryPage | { message: string }>
) {
  if (req.method !== 'GET') {
    return res.status(405).json({ message: 'Method not allowed' })
  }

  const wallet = Array.isArray(req.query.wallet) ? req.query.wallet[0] : req.query.wallet
  // An empty wallet would mean "no filter" to getContributions.
  if (!isWalletAddress(wallet)) {
    return res.status(400).json({ message: 'A wallet address is required' })
  }

  try {
    const { offset, limit } = parsePageParams(req.query)
    const entries = await getContributions({ wallet })
    // Five minutes at the edge and no stale-while-revalidate: with the
    // archive's ten-minute server cache, a row deleted from or hidden in the
    // archive sheet is gone from every profile within fifteen minutes.
    res.setHeader('Cache-Control', 'public, s-maxage=300')
    return res.status(200).json(paginateEntries(entries, offset, limit))
  } catch (error) {
    console.error('[contributions/history]', error)
    return res.status(500).json({ message: 'Failed to fetch contributions' })
  }
}
