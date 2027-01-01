import { arbitrum, arbitrumSepolia, base, optimismSepolia, polygon } from '@/lib/rpc/chains'
import { L2_GAS_BUDGET_WEI } from '@/lib/rpc/gasBudget'
import { formatUnits } from 'ethers/lib/utils'

const L2_CHAIN_IDS = [arbitrum.id, arbitrumSepolia.id, base.id, optimismSepolia.id]

/** A transfer takes 21,000. Sending to a contract wallet takes a little more. */
const TRANSFER_GAS = 30_000n

const FALLBACK_RESERVE_WEI = 10n ** 15n // 0.001 ETH
const POLYGON_FALLBACK_RESERVE_WEI = 10n ** 17n // 0.1 POL

/**
 * The network's own coin to keep back when sending all of it. A wallet sets
 * aside the highest fee it might pay, not the usual one, so this does too.
 */
export function sendReserveWei(chainId: number, maxFeePerGas?: bigint): bigint {
  const transfer = (maxFeePerGas ?? 0n) * TRANSFER_GAS
  // Their gas use moves with Ethereum's price, so they never keep back less than this.
  if (L2_CHAIN_IDS.includes(chainId)) {
    return transfer > L2_GAS_BUDGET_WEI ? transfer : L2_GAS_BUDGET_WEI
  }
  if (transfer > 0n) return transfer
  return chainId === polygon.id ? POLYGON_FALLBACK_RESERVE_WEI : FALLBACK_RESERVE_WEI
}

/** The most that can be sent, as an exact amount for the form. "0" if nothing can. */
export function maxSendAmount(balanceWei: bigint, decimals: number, reserveWei = 0n): string {
  const spendable = balanceWei > reserveWei ? balanceWei - reserveWei : 0n
  return formatUnits(spendable.toString(), decimals).replace(/\.0$/, '')
}
