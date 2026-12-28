import { rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import type { NextApiRequest, NextApiResponse } from 'next'
import { getContributions } from '@/lib/contributions/getContributions'
import { getCurrentContributionCycle } from '@/lib/contributions/getOnchainContributions'
import { isWalletAddress } from '@/lib/contributions/history'
import { summarizeMine, type MyContributions } from '@/lib/contributions/mine'
import { getStandings } from '@/lib/contributions/standings'

// One wallet's work in a few numbers, for the dashboard. All of it is already
// public, on the wallet's profile and the leaderboard, so there is no sign-in.
async function handler(
  req: NextApiRequest,
  res: NextApiResponse<MyContributions | { message: string }>
) {
  if (req.method !== 'GET') return res.status(405).json({ message: 'Method not allowed' })
  const { wallet } = req.query
  // An empty wallet would mean everyone to getContributions.
  if (!isWalletAddress(wallet)) {
    return res.status(400).json({ message: 'A wallet address is required' })
  }

  try {
    const [entries, cycleId, ranked] = await Promise.all([
      getContributions({ wallet }),
      getCurrentContributionCycle(),
      getStandings().catch((error) => {
        console.error('[contributions/mine] standings', error)
        return null
      }),
    ])
    const standing = ranked?.storage
      ? ranked.contributors.find((c) => c.key === wallet.toLowerCase()) ?? null
      : null
    res.setHeader('Cache-Control', 'public, s-maxage=60')
    return res.status(200).json(summarizeMine(entries, cycleId, standing))
  } catch (error) {
    console.error('[contributions/mine]', error)
    return res.status(500).json({ message: 'Failed to fetch contributions' })
  }
}

export default withMiddleware(handler, rateLimit)
