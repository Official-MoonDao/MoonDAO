import { DEFAULT_CHAIN_V5, USDC_ADDRESSES } from 'const/config'
import { getContract, readContract } from 'thirdweb'
import { ARBITRUM_CHAIN_ID } from '@/lib/privy/swapTokens'
import client from '@/lib/thirdweb/client'

// 6% covers Arbitrum swap spread, slippage, and gas without excessive over-buying.
export const AUTO_SWAP_BUFFER = 1.06
export const MIN_CARD_ONRAMP_USDC = 5
export const MIN_AUTO_SWAP_USDC = 0.5
const SWAP_SLIPPAGE_BPS = 100
const SWAP_POLL_INTERVAL_MS = 2_500
const SWAP_POLL_MAX_ATTEMPTS = 36 // 90 seconds

export type SwapTerminalStatus = 'succeeded' | 'failed' | 'pending'

export function canAutoSwapUsdcToEth(params: {
  chainId?: number | null
  isPrivyEmbedded: boolean
}): boolean {
  return params.isPrivyEmbedded && Number(params.chainId) === ARBITRUM_CHAIN_ID
}

/**
 * Estimate how many USD/USDC to buy via card onramp so the subsequent
 * USDC -> ETH swap covers the ETH shortfall plus swap spread and gas.
 */
export function computeUsdcNeededForEth(
  ethAmount: number,
  ethPriceUsd: number,
  buffer = AUTO_SWAP_BUFFER
): number {
  if (!Number.isFinite(ethAmount) || ethAmount <= 0) return 0
  if (!Number.isFinite(ethPriceUsd) || ethPriceUsd <= 0) return 0
  const raw = Math.ceil(ethAmount * ethPriceUsd * buffer * 100) / 100
  return Math.max(MIN_CARD_ONRAMP_USDC, raw)
}

/**
 * Pick the exact USDC amount to swap into ETH once card funds land.
 * Floors to 6 decimals so the ERC-20 balance check never fails on rounding.
 */
export function computeUsdcAmountToSwap(params: {
  usdcBalance: number
  baselineUsdc?: number
  targetUsdc?: number
}): string | null {
  const { usdcBalance, baselineUsdc = 0, targetUsdc } = params
  if (!Number.isFinite(usdcBalance) || usdcBalance <= 0) return null

  const arrived = Math.max(0, usdcBalance - Math.max(0, baselineUsdc))
  let desired: number

  if (targetUsdc && targetUsdc > 0) {
    // Prefer newly arrived funds; if the user bought slightly more or already had
    // USDC covering the target, cap at the available balance.
    desired = arrived >= targetUsdc ? arrived : Math.min(usdcBalance, Math.max(arrived, targetUsdc))
  } else {
    desired = arrived > 0 ? arrived : usdcBalance
  }

  const capped = Math.min(usdcBalance, desired)
  const floored = Math.floor(capped * 1e6) / 1e6
  if (floored < MIN_AUTO_SWAP_USDC) return null
  return floored.toFixed(6).replace(/\.?0+$/, '')
}

export function classifySwapActionStatus(status: string | undefined | null): SwapTerminalStatus {
  const normalized = (status || '').toLowerCase()
  if (normalized === 'succeeded' || normalized === 'completed' || normalized === 'confirmed') {
    return 'succeeded'
  }
  if (
    normalized === 'failed' ||
    normalized === 'rejected' ||
    normalized === 'reverted' ||
    normalized === 'cancelled' ||
    normalized === 'canceled' ||
    normalized === 'expired'
  ) {
    return 'failed'
  }
  return 'pending'
}

export async function readArbitrumUsdcBalance(address: string): Promise<number> {
  const usdc = getContract({
    client,
    chain: DEFAULT_CHAIN_V5,
    address: USDC_ADDRESSES.arbitrum,
  })
  const raw = await readContract({
    contract: usdc,
    method: 'function balanceOf(address) view returns (uint256)',
    params: [address],
  })
  return Number(raw) / 1e6
}

/**
 * The conversion did not happen and never will. Privy answers a repeated
 * idempotency key with the stored result for 24 hours, so trying again needs a
 * new key. Any other error may still be a conversion in progress.
 */
export class SwapRejectedError extends Error {}

export interface ExecuteAutoSwapParams {
  address: string
  usdcAmount: string
  accessToken: string
  idempotencyKey: string
  onActionStarted?: (actionId: string) => void
  signal?: AbortSignal
}

export interface ExecuteAutoSwapResult {
  actionId: string
  status: 'succeeded'
}

export async function executeAutoUsdcToEthSwap({
  address,
  usdcAmount,
  accessToken,
  idempotencyKey,
  onActionStarted,
  signal,
}: ExecuteAutoSwapParams): Promise<ExecuteAutoSwapResult> {
  const execRes = await fetch('/api/privy/swap/execute', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      address,
      fromToken: 'USDC',
      toToken: 'ETH',
      amount: usdcAmount,
      chainId: ARBITRUM_CHAIN_ID,
      slippageBps: SWAP_SLIPPAGE_BPS,
      idempotencyKey,
    }),
    signal,
  })

  const execData = await execRes.json().catch(() => ({}))
  if (!execRes.ok || !execData?.actionId) {
    const message = execData?.error || 'Could not start automatic USDC to ETH conversion.'
    // Other 5xx answers do not say whether Privy started the conversion.
    const neverStarted = !execRes.ok && (execRes.status < 500 || execRes.status === 503)
    throw neverStarted ? new SwapRejectedError(message) : new Error(message)
  }

  const actionId: string = execData.actionId
  onActionStarted?.(actionId)

  const immediate = classifySwapActionStatus(execData.status)
  if (immediate === 'succeeded') {
    return { actionId, status: 'succeeded' }
  }
  if (immediate === 'failed') {
    throw new SwapRejectedError(
      'Automatic USDC to ETH conversion failed. Your USDC is safe in your wallet.'
    )
  }

  for (let attempt = 0; attempt < SWAP_POLL_MAX_ATTEMPTS; attempt++) {
    if (signal?.aborted) {
      throw new Error('Swap status check cancelled.')
    }
    await new Promise((resolve) => setTimeout(resolve, SWAP_POLL_INTERVAL_MS))
    if (signal?.aborted) {
      throw new Error('Swap status check cancelled.')
    }

    const statusRes = await fetch(
      `/api/privy/swap/action/${encodeURIComponent(actionId)}?address=${encodeURIComponent(address)}`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        signal,
      }
    )

    if (!statusRes.ok) continue

    const statusData = await statusRes.json().catch(() => ({}))
    const state = classifySwapActionStatus(statusData?.status)
    if (state === 'succeeded') {
      return { actionId, status: 'succeeded' }
    }
    if (state === 'failed') {
      throw new SwapRejectedError(
        statusData?.failureReason ||
          'Automatic USDC to ETH conversion failed. Your USDC is safe in your wallet.'
      )
    }
  }

  throw new Error(
    'Conversion is taking longer than expected. Your USDC is safe — check your balance or retry in a moment.'
  )
}
