import { rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import { NextApiRequest, NextApiResponse } from 'next'
import { bearerToken } from '@/lib/privy/requestAuth'
import { requireSwapAddress, resolveOwnedWalletId } from '@/lib/privy/swapRequest'
import { getWalletActionStatus, PrivySwapError } from '@/lib/privy/swaps'

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  try {
    const { actionId } = req.query
    if (typeof actionId !== 'string' || actionId.length === 0) {
      return res.status(400).json({ error: 'A swap action ID is required.' })
    }
    const address = requireSwapAddress(req.query.address)
    const walletId = await resolveOwnedWalletId(
      bearerToken(req),
      address,
      'You must be signed in to check a swap.'
    )

    const action = await getWalletActionStatus({ walletId, actionId })

    return res.status(200).json({
      success: true,
      actionId: action.actionId,
      status: action.status,
      failureReason: action.failureReason,
    })
  } catch (err: any) {
    if (err instanceof PrivySwapError) {
      return res.status(err.status).json({ error: err.userMessage })
    }
    console.error('[api/privy/swap/action] unexpected error')
    return res.status(500).json({ error: 'Could not fetch swap status. Please try again.' })
  }
}

export default withMiddleware(handler, rateLimit)
