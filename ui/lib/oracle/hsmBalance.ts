import { GCP_HSM_SIGNER_ADDRESS } from 'const/config'
import { formatEther } from 'viem'
import { jsonRpcWithFallback } from '@/lib/rpc/serverJsonRpc'

export const HSM_ARBITRUM_CHAIN_ID = 42161

/**
 * Early low-balance warning threshold for the Arbitrum GCP HSM signer (0.03 ETH).
 * Set above the 0.01 ETH hard floor in `lib/oracle/index.ts` so operators are
 * alerted before XP oracle claims, gas sponsorship, or free mints fail.
 */
export const HSM_LOW_BALANCE_WARNING_WEI = 30_000_000_000_000_000n
export const HSM_LOW_BALANCE_WARNING_ETH = formatEther(HSM_LOW_BALANCE_WARNING_WEI)

export type HsmBalanceStatus = {
  status: 'low' | 'ok'
  low: boolean
  address: string
  chainId: number
  chain: 'arbitrum'
  balanceWei: string
  balanceEth: string
  thresholdWei: string
  thresholdEth: string
  warning: string | null
}

export function parseHexBalanceWei(raw: unknown): bigint {
  if (typeof raw !== 'string' || !/^0x[0-9a-fA-F]+$/.test(raw)) {
    throw new Error(`Invalid eth_getBalance result: ${String(raw)}`)
  }
  return BigInt(raw)
}

export function evaluateHsmBalance(
  balanceWei: bigint,
  options: {
    address?: string
    chainId?: number
    thresholdWei?: bigint
  } = {}
): HsmBalanceStatus {
  const address = options.address ?? GCP_HSM_SIGNER_ADDRESS
  const chainId = options.chainId ?? HSM_ARBITRUM_CHAIN_ID
  const thresholdWei = options.thresholdWei ?? HSM_LOW_BALANCE_WARNING_WEI
  const balanceEth = formatEther(balanceWei)
  const thresholdEth = formatEther(thresholdWei)
  const low = balanceWei < thresholdWei

  return {
    status: low ? 'low' : 'ok',
    low,
    address,
    chainId,
    chain: 'arbitrum',
    balanceWei: balanceWei.toString(),
    balanceEth,
    thresholdWei: thresholdWei.toString(),
    thresholdEth,
    warning: low
      ? `Arbitrum HSM signer ${address} ETH balance is low: ${balanceEth} ETH (warning threshold: ${thresholdEth} ETH; oracle claims fail below 0.01 ETH).`
      : null,
  }
}

export async function fetchHsmArbitrumBalanceWei(
  address: string = GCP_HSM_SIGNER_ADDRESS
): Promise<bigint> {
  const raw = await jsonRpcWithFallback(
    HSM_ARBITRUM_CHAIN_ID,
    'eth_getBalance',
    [address, 'latest'],
    { timeoutMs: 10_000 }
  )
  return parseHexBalanceWei(raw)
}

export async function checkHsmArbitrumBalance(
  options: {
    address?: string
    thresholdWei?: bigint
    fetchBalanceWei?: (address: string) => Promise<bigint>
  } = {}
): Promise<HsmBalanceStatus> {
  const address = options.address ?? GCP_HSM_SIGNER_ADDRESS
  const fetchBalance = options.fetchBalanceWei ?? fetchHsmArbitrumBalanceWei
  const balanceWei = await fetchBalance(address)
  return evaluateHsmBalance(balanceWei, {
    address,
    thresholdWei: options.thresholdWei,
  })
}
