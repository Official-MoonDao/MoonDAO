// Get total MOONEY balance for an address across all chains (ethereum, polygon, arbitrum, base)
// Uses SWR for consistent cached data across all components
import useSWR from 'swr'
import { getContract, readContract } from 'thirdweb'
import { arbitrum, base, ethereum, polygon } from '@/lib/rpc/chains'
import client from '@/lib/thirdweb/client'
import ERC20 from '../../../const/abis/ERC20.json'
import { MOONEY_ADDRESSES } from '../../../const/config'

const ethMooneyContract = getContract({
  client: client,
  address: MOONEY_ADDRESSES['ethereum'],
  chain: ethereum,
  abi: ERC20 as any,
})

const polygonMooneyContract = getContract({
  client: client,
  address: MOONEY_ADDRESSES['polygon'],
  chain: polygon,
  abi: ERC20 as any,
})

const arbMooneyContract = getContract({
  client: client,
  address: MOONEY_ADDRESSES['arbitrum'],
  chain: arbitrum,
  abi: ERC20 as any,
})

const baseMooneyContract = getContract({
  client: client,
  address: MOONEY_ADDRESSES['base'],
  chain: base,
  abi: ERC20 as any,
})

async function fetchTotalMooneyBalance(address: string): Promise<number> {
  const results = await Promise.allSettled([
    readContract({
      contract: ethMooneyContract,
      method: 'balanceOf',
      params: [address],
    }),
    readContract({
      contract: polygonMooneyContract,
      method: 'balanceOf',
      params: [address],
    }),
    readContract({
      contract: arbMooneyContract,
      method: 'balanceOf',
      params: [address],
    }),
    readContract({
      contract: baseMooneyContract,
      method: 'balanceOf',
      params: [address],
    }),
  ])

  // One slow chain shouldn't hide the rest, but no answer at all isn't a balance of zero.
  if (results.every((result) => result.status === 'rejected')) {
    throw new Error('Failed to read MOONEY balances')
  }

  const [ethMooney, polygonMooney, arbMooney, baseMooney] = results.map(
    (result) => (result.status === 'fulfilled' ? result.value : 0)
  )

  return (
    (Number(ethMooney) +
      Number(polygonMooney) +
      Number(arbMooney) +
      Number(baseMooney)) /
    10 ** 18
  )
}

const SWR_CONFIG = {
  revalidateOnFocus: true,
  dedupingInterval: 10000,
  errorRetryCount: 3,
  revalidateOnReconnect: true,
}

export function useTotalMooneyBalance(address: string | undefined) {
  const { data, isLoading } = useSWR(
    address ? `mooney-balance-${address.toLowerCase()}` : null,
    () => fetchTotalMooneyBalance(address!),
    SWR_CONFIG
  )

  return {
    balance: data ?? 0,
    /** False while loading, and when the balance couldn't be read. */
    isKnown: data !== undefined,
    isLoading,
  }
}
