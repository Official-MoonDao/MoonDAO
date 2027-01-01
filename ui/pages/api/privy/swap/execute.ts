import crypto from 'crypto'
import { rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import { NextApiRequest, NextApiResponse } from 'next'
import { headerOrBodyToken } from '@/lib/privy/requestAuth'
import { parseSwapRequest, resolveOwnedWalletId } from '@/lib/privy/swapRequest'
import { arbitrumAsset, executeSwap, PrivySwapError } from '@/lib/privy/swaps'
import { DEFAULT_SLIPPAGE_BPS, isValidSlippageBps } from '@/lib/privy/swapTokens'

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  try {
    const body = (req.body || {}) as Record<string, unknown>
    // Checked again here: the quote step's answer can't be trusted.
    const { address, pair, baseAmount } = parseSwapRequest(body)
    const { slippageBps = DEFAULT_SLIPPAGE_BPS, idempotencyKey } = body
    if (!isValidSlippageBps(slippageBps as number)) {
      return res.status(400).json({ error: 'Slippage must be between 0 and 10000 bps.' })
    }

    const walletId = await resolveOwnedWalletId(
      headerOrBodyToken(req),
      address,
      'You must be signed in to swap.'
    )

    // Use the client key when provided (lets retries dedupe), else generate one.
    const idemKey =
      typeof idempotencyKey === 'string' && idempotencyKey.length > 0
        ? idempotencyKey
        : crypto.randomUUID()

    const result = await executeSwap({
      walletId,
      source: arbitrumAsset(pair.from.assetAddress),
      destination: arbitrumAsset(pair.to.assetAddress),
      baseAmount,
      slippageBps: slippageBps as number,
      idempotencyKey: idemKey,
    })

    return res.status(200).json({
      success: true,
      actionId: result.actionId,
      walletId: result.walletId,
      status: result.status,
      fromToken: pair.from.key,
      toToken: pair.to.key,
    })
  } catch (err: any) {
    if (err instanceof PrivySwapError) {
      return res.status(err.status).json({ error: err.userMessage })
    }
    console.error('[api/privy/swap/execute] unexpected error')
    return res.status(500).json({ error: 'Something went wrong starting the swap. Please try again.' })
  }
}

export default withMiddleware(handler, rateLimit)
