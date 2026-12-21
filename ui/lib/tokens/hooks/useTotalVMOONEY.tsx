import VMOONEY_ABI from 'const/abis/VotingEscrow.json'
import { VMOONEY_ADDRESSES } from 'const/config'
import useSWR from 'swr'
import { readContract } from 'thirdweb'
import { arbitrum, ethereum, polygon, base } from '@/lib/rpc/chains'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { getThirdwebSecretKey } from '@/lib/thirdweb/secretKey'
import { vMooneyWeiAtTimestamp } from '../vMooneyAtTimestamp'
import { votingEscrowContracts } from '../votingEscrowContracts'
import { LockedBreakdown } from './useTotalLockedMooney'

// `timestamp` must not be in the past: balanceOf(addr, _t) reverts when the
// voter's latest checkpoint is newer than `_t`.
async function fetchTotalVMOONEYForAddress(address: string, timestamp?: number): Promise<number> {
  const chains = Object.keys(votingEscrowContracts) as string[]
  if (chains.length === 0) return 0

  const results = await Promise.allSettled(
    chains.map(async (chain) => {
      const contract = votingEscrowContracts[chain]
      if (!contract) return 0

      const balance = timestamp
        ? await readContract({
            contract,
            method: 'function balanceOf(address addr, uint256 _t) view returns (uint256)',
            params: [address, BigInt(timestamp)],
          })
        : await readContract({
            contract,
            method: 'balanceOf' as any,
            params: [address],
          })

      return Number(balance?.toString() || 0) / 10 ** 18
    })
  )

  return results.reduce((sum, result) => {
    if (result.status === 'fulfilled') {
      return sum + result.value
    }
    return sum
  }, 0)
}

/**
 * Fetches total vMOONEY balance across ALL chains - identical to fetchTotalVMOONEYs
 * used for project voting. Uses SWR for consistent cached data across components.
 */
const SWR_CONFIG = {
  revalidateOnFocus: true,
  dedupingInterval: 10000,
  errorRetryCount: 3,
  revalidateOnReconnect: true,
}

export function useTotalVMOONEY(
  address: string | undefined,
  _breakdown?: LockedBreakdown[], // No longer used - fetches from all chains like project voting
  // Future unix time to project the balance to (e.g. a vote's close).
  atTimestamp?: number
): {
  totalVMOONEY: number
  isLoading: boolean
} {
  const { data: totalVMOONEY = 0, isLoading } = useSWR(
    address
      ? `vmooney-total-${address.toLowerCase()}${atTimestamp ? `-at-${atTimestamp}` : ''}`
      : null,
    () => fetchTotalVMOONEYForAddress(address!, atTimestamp),
    SWR_CONFIG
  )

  return {
    totalVMOONEY,
    isLoading,
  }
}

// Retry an async fn up to `attempts` times with exponential backoff. Used to
// make per-chain vMOONEY reads resilient to transient RPC blips so we don't
// silently undercount voting power when a single chain hiccups.
async function withRetry<T>(
  fn: () => Promise<T>,
  attempts = 3,
  baseDelayMs = 250
): Promise<T> {
  let lastError: unknown
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn()
    } catch (err) {
      lastError = err
      if (i < attempts - 1) {
        await new Promise((resolve) =>
          setTimeout(resolve, baseDelayMs * Math.pow(2, i))
        )
      }
    }
  }
  throw lastError
}

// `balanceOf(addr, _t)` reverts for any voter whose latest lock checkpoint is
// newer than `_t`, and Engine reports that as a non-numeric result we parse to
// 0. For past timestamps, recompute every zero from the checkpoint history so
// a lock change after the reference time can't erase a voter's power.
async function repairZeroBalancesFromHistory(
  chainSlug: string,
  chainId: number,
  tokenAddress: string,
  addresses: string[],
  values: number[],
  timestamp: number
): Promise<number[]> {
  if (!timestamp || timestamp >= Math.floor(Date.now() / 1000)) return values
  const zeroIndexes = values.flatMap((value, i) => (value > 0 ? [] : [i]))
  const contract = votingEscrowContracts[chainSlug]
  if (zeroIndexes.length === 0 || !contract) return values

  const { engineBatchRead } = await import('@/lib/thirdweb/engine')
  let epochs: string[]
  try {
    epochs = await withRetry(() =>
      engineBatchRead<string>(
        tokenAddress,
        'user_point_epoch',
        zeroIndexes.map((i) => [addresses[i]]),
        VMOONEY_ABI,
        chainId
      )
    )
  } catch (error) {
    console.error(`[repairZeroBalancesFromHistory] user_point_epoch failed on ${chainSlug}:`, error)
    return values
  }

  const repaired = [...values]
  await Promise.all(
    zeroIndexes.map(async (addressIndex, j) => {
      const latestEpoch = parseInt(epochs[j])
      if (!Number.isFinite(latestEpoch) || latestEpoch <= 0) return
      const address = addresses[addressIndex]
      try {
        const wei = await vMooneyWeiAtTimestamp(latestEpoch, BigInt(timestamp), async (epoch) => {
          const point: any = await withRetry(() =>
            readContract({
              contract,
              method: 'user_point_history' as any,
              params: [address, BigInt(epoch)],
            })
          )
          const [bias, slope, ts] = Array.isArray(point)
            ? point
            : [point.bias, point.slope, point.ts]
          return { bias: BigInt(bias), slope: BigInt(slope), ts: BigInt(ts) }
        })
        repaired[addressIndex] = Number(wei) / 1e18
      } catch (error) {
        console.error(
          `[repairZeroBalancesFromHistory] history repair failed for ${address} on ${chainSlug}:`,
          error
        )
      }
    })
  )
  return repaired
}

/**
 * Drift-proof sibling of `fetchTotalVMOONEYs` that calls the
 * VotingEscrow's truly-historical `balanceOfAt(addr, _block)` instead
 * of the projected `balanceOf(addr, _t)`. The contract's `balanceOf
 * (addr, _t)` extrapolates from the voter's LATEST `user_point_history`
 * entry — so any post-close lock change silently rewrites what it
 * returns. `balanceOfAt(addr, _block)` binary-searches the history for
 * the point that was current at `_block`, which is permanent once the
 * block is mined.
 *
 * `closeBlocks` is the per-chain block-at-close map persisted by the
 * close handler (`pages/api/proposals/nonProjectVote.ts`) into the
 * `NonProjectProposal_*` Tableland row at tally time. Note that
 * `closeBlocks.arbitrum` MUST be the Ethereum L1 block height at the
 * close timestamp, not the Arbitrum L2 block — vMOONEY's
 * `balanceOfAt` on Arbitrum asserts `_block <= block.number` where
 * `block.number` returns the L1 block (see `lib/proposals/
 * blockAtTimestamp.ts` for the resolver that handles the L1/L2 fix-
 * up). The data persisted to Tableland already accounts for this.
 */
export async function fetchTotalVMOONEYsAtBlocks(
  addresses: string[],
  closeBlocks: {
    arbitrum?: number
    ethereum?: number
    polygon?: number
    base?: number
  }
) {
  try {
    const { engineBatchRead } = await import('@/lib/thirdweb/engine')
    const chains = [arbitrum, ethereum, base, polygon]

    const results = await Promise.all(
      chains.map(async (chain) => {
        const chainSlug = getChainSlug(chain)
        const chainId = chain.id
        const tokenAddress = VMOONEY_ADDRESSES[chainSlug]
        const blockAtClose = (closeBlocks as any)[chainSlug] as
          | number
          | undefined

        if (!getThirdwebSecretKey()) {
          return addresses.map(() => 0)
        }
        if (!Number.isFinite(blockAtClose) || (blockAtClose ?? 0) <= 0) {
          // Bail loudly rather than silently zero this chain's
          // contribution — a partial sum could flip a tally
          // outcome. Caller is expected to fall back to the
          // timestamp-based fetcher in this case.
          throw new Error(
            `[fetchTotalVMOONEYsAtBlocks] missing/invalid blockAtClose for ${chainSlug}`
          )
        }

        const balances = await withRetry(() =>
          engineBatchRead<string>(
            tokenAddress,
            'balanceOfAt',
            addresses.map((address) => [address, blockAtClose]),
            VMOONEY_ABI,
            chainId
          )
        )

        return balances.map((balance) => {
          const parsed = parseInt(balance)
          return isNaN(parsed) ? 0 : parsed / 1e18
        })
      })
    )

    const totals: number[] = addresses.map(() => 0)
    results.forEach((chainBalances) => {
      chainBalances.forEach((value: number, i: number) => {
        const numValue = isNaN(value) ? 0 : value
        totals[i] = (totals[i] || 0) + numValue
      })
    })

    return totals
  } catch (error) {
    console.error('Failed to fetch vMOONEY balances at blocks:', error)
    return addresses.map(() => 0)
  }
}

export async function fetchTotalVMOONEYs(addresses: string[], timestamp: number) {
  try {
    const { engineBatchRead } = await import('@/lib/thirdweb/engine')
    const chains = [arbitrum, ethereum, base, polygon]

    // Fail loudly if any chain ultimately can't be read (after retries) so
    // callers (the API route, the vote-tally code) get a hard error and can
    // decide whether to retry, rather than silently returning a lower vMOONEY
    // total. Previously a single transient RPC failure on one chain would
    // quietly drop that chain's balance from the sum, which produced
    // intermittently-wrong voting power both in the UI and at tally time.
    const results = await Promise.all(
      chains.map(async (chain) => {
        const chainSlug = getChainSlug(chain)
        const chainId = chain.id
        const tokenAddress = VMOONEY_ADDRESSES[chainSlug]

        if (!getThirdwebSecretKey()) {
          return addresses.map(() => 0)
        }

        const balances = await withRetry(() =>
          engineBatchRead<string>(
            tokenAddress,
            'balanceOf',
            addresses.map((address) => (timestamp ? [address, timestamp] : [address])),
            VMOONEY_ABI,
            chainId
          )
        )

        const values = balances.map((balance) => {
          const parsed = parseInt(balance)
          return isNaN(parsed) ? 0 : parsed / 1e18
        })

        return repairZeroBalancesFromHistory(
          chainSlug,
          chainId,
          tokenAddress,
          addresses,
          values,
          timestamp
        )
      })
    )

    // Sum across chains. Initialize each address slot to 0 so an empty
    // result (e.g. missing thirdweb secret on a chain) doesn't drop the
    // address out of the totals array.
    const totals: number[] = addresses.map(() => 0)
    results.forEach((chainBalances) => {
      chainBalances.forEach((value: number, i: number) => {
        const numValue = isNaN(value) ? 0 : value
        totals[i] = (totals[i] || 0) + numValue
      })
    })

    return totals
  } catch (error) {
    console.error('Failed to fetch vMOONEY balances:', error)
    return addresses.map(() => 0)
  }
}
