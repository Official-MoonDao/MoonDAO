import { getPrivyUserData } from '@/lib/privy'
import { isValidEvmAddress } from './requestAuth'
import { PrivySwapError, resolveWalletId } from './swaps'
import { humanAmountToBaseUnits, isSupportedSwapChainId, validateSwapPair } from './swapTokens'

export function requireSwapAddress(address: unknown): string {
  if (!isValidEvmAddress(address)) {
    throw new PrivySwapError('A valid wallet address is required.')
  }
  return address
}

/** The swap a request asks for. Throws a `PrivySwapError` that says what is wrong with it. */
export function parseSwapRequest(body: Record<string, unknown>) {
  const address = requireSwapAddress(body.address)
  const { chainId, amount } = body
  // v1 is Arbitrum-only. If the client sends a chain, it must be Arbitrum.
  if (chainId !== undefined && !isSupportedSwapChainId(chainId as any)) {
    throw new PrivySwapError('Swaps are currently supported on Arbitrum only.')
  }
  if (typeof amount !== 'string' && typeof amount !== 'number') {
    throw new PrivySwapError('Enter a valid amount.')
  }
  const pair = orSwapError('Unsupported token pair.', () =>
    validateSwapPair(body.fromToken, body.toToken)
  )
  const baseAmount = orSwapError('Enter a valid amount.', () =>
    humanAmountToBaseUnits(amount as string, pair.from.decimals).toString()
  )
  return { address, pair, baseAmount }
}

function orSwapError<T>(fallback: string, run: () => T): T {
  try {
    return run()
  } catch (err: any) {
    throw new PrivySwapError(err?.message || fallback)
  }
}

/**
 * The Privy wallet ID for `address`, once the token proves the caller owns it.
 * Never take a wallet ID from the client.
 */
export async function resolveOwnedWalletId(
  accessToken: string | null,
  address: string,
  signInMessage: string
): Promise<string> {
  if (!accessToken) throw new PrivySwapError(signInMessage, 401)
  const user = await getPrivyUserData(accessToken)
  if (!user) throw new PrivySwapError('Your session has expired. Please sign in again.', 401)
  const ownsWallet = user.walletAddresses.some(
    (owned) => owned.toLowerCase() === address.toLowerCase()
  )
  if (!ownsWallet) throw new PrivySwapError('This wallet does not belong to your account.', 403)
  return resolveWalletId(user.userData, address)
}
