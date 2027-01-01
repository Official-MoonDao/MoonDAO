import { rateLimit } from 'middleware/rateLimit'
import withMiddleware from 'middleware/withMiddleware'
import { NextApiRequest, NextApiResponse } from 'next'
import { headerOrBodyToken } from '@/lib/privy/requestAuth'
import { parseSwapRequest, resolveOwnedWalletId } from '@/lib/privy/swapRequest'
import { arbitrumAsset, getSwapQuote, PrivySwapError } from '@/lib/privy/swaps'
import { ARBITRUM_CHAIN_ID } from '@/lib/privy/swapTokens'

async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  try {
    const { address, pair, baseAmount } = parseSwapRequest(req.body || {})
    const walletId = await resolveOwnedWalletId(
      headerOrBodyToken(req),
      address,
      'You must be signed in to swap.'
    )

    const quote = await getSwapQuote({
      walletId,
      source: arbitrumAsset(pair.from.assetAddress),
      destination: arbitrumAsset(pair.to.assetAddress),
      baseAmount,
    })

    return res.status(200).json({
      success: true,
      quote: {
        fromToken: pair.from.key,
        toToken: pair.to.key,
        inputDecimals: pair.from.decimals,
        outputDecimals: pair.to.decimals,
        inputAmount: quote.inputAmount,
        estOutputAmount: quote.estOutputAmount,
        minimumOutputAmount: quote.minimumOutputAmount,
        gasEstimate: quote.gasEstimate,
        caip2: quote.caip2,
        expiresAt: quote.expiresAt,
        chainId: ARBITRUM_CHAIN_ID,
      },
    })
  } catch (err: any) {
    if (err instanceof PrivySwapError) {
      return res.status(err.status).json({ error: err.userMessage })
    }
    console.error('[api/privy/swap/quote] unexpected error')
    return res.status(500).json({ error: 'Something went wrong fetching a quote. Please try again.' })
  }
}

export default withMiddleware(handler, rateLimit)
