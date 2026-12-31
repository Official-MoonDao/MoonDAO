import { getContract, readContract } from 'thirdweb'
import type { Chain } from '@/lib/rpc/chains'
import { serverClient } from '@/lib/thirdweb/serverClient'

/**
 * Server-side: the signers of a Safe, in one read. `Safe.init` makes about ten calls
 * in a row before it can answer the same question. Throws when `address` isn't a Safe.
 */
export async function readSafeOwners(chain: Chain, address: string): Promise<string[]> {
  const owners = await readContract({
    contract: getContract({ client: serverClient, chain, address }),
    method: 'function getOwners() view returns (address[])',
    params: [],
  })
  return [...owners]
}
