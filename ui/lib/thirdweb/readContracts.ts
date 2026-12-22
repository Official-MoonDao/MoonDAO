import { getContract, readContract } from 'thirdweb'
import { getChainById } from './chain'
import client from './client'
import type { EngineReadParams } from './engine'

/**
 * Browser-safe counterpart of `engineMulticall`, which needs the secret key.
 * Reads go through the public client, which batches them over JSON-RPC.
 *
 * Results keep Engine's shape: integers are decimal strings, and one reverted
 * call leaves its own `result` undefined. Rejects only when every read fails.
 */
export async function readContracts<T = any>(
  params: EngineReadParams[],
  { chainId }: { chainId: number }
): Promise<{ result: T | undefined }[]> {
  const chain = getChainById(chainId)
  if (!chain) throw new Error(`Unsupported chain: ${chainId}`)

  const settled = await Promise.allSettled(
    params.map(({ contractAddress, method, params: args, abi }) =>
      readContract({
        contract: getContract({ client, address: contractAddress, chain, abi }),
        method: method as any,
        params: args as any,
      })
    )
  )

  const failures = settled.filter((r): r is PromiseRejectedResult => r.status === 'rejected')
  if (failures.length > 0 && failures.length === settled.length) throw failures[0].reason

  return settled.map((r) => {
    if (r.status === 'rejected') return { result: undefined }
    const value: unknown = r.value
    return { result: (typeof value === 'bigint' ? value.toString() : value) as T }
  })
}
