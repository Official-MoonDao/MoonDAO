import {
  DEFAULT_CHAIN_V5,
  JB_NATIVE_TOKEN_ADDRESS,
  JB_NATIVE_TOKEN_ID,
  JBV5_TERMINAL_ADDRESS,
  JBV5_TERMINAL_STORE_ADDRESS,
} from 'const/config'
import { useRouter } from 'next/router'
import JBV5TerminalStore from 'const/abis/JBV5TerminalStore.json'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { useEffect, useMemo, useState } from 'react'
import { readContract, type Chain, type ThirdwebContract } from 'thirdweb'

type FundingRequest = {
  store: ThirdwebContract
  projectId: number | string | bigint
}

function useTerminalAmount(
  request: FundingRequest | null,
  method: 'balanceOf' | 'usedPayoutLimitOf'
) {
  const [result, setResult] = useState<{ request: FundingRequest; value: bigint | null }>()

  useEffect(() => {
    if (!request) return
    let cancelled = false
    async function read(current: FundingRequest) {
      const params = [JBV5_TERMINAL_ADDRESS, current.projectId, JB_NATIVE_TOKEN_ADDRESS]
      if (method === 'usedPayoutLimitOf') params.push(2, JB_NATIVE_TOKEN_ID)
      try {
        const value = await readContract({ contract: current.store, method: method as any, params })
        if (!cancelled) setResult({ request: current, value: typeof value === 'bigint' ? value : null })
      } catch {
        if (!cancelled) setResult({ request: current, value: null })
      }
    }
    read(request)
    return () => {
      cancelled = true
    }
  }, [request, method])

  // Reject the previous render's value immediately, before the next effect starts.
  return result?.request === request ? result.value : undefined
}

export default function useTotalFunding(
  projectId: number | string | bigint | null | undefined,
  chain: Chain = DEFAULT_CHAIN_V5
) {
  const router = useRouter()
  const jbTerminalStoreContract = useContract({
    address: JBV5_TERMINAL_STORE_ADDRESS,
    abi: JBV5TerminalStore.abi as any,
    chain,
  })
  // useContract creates the store in an effect, so it can still belong to the last chain.
  const request = useMemo<FundingRequest | null>(
    () =>
      projectId != null && jbTerminalStoreContract?.chain.id === chain.id
        ? { store: jbTerminalStoreContract, projectId }
        : null,
    [jbTerminalStoreContract, projectId, chain.id]
  )
  const balance = useTerminalAmount(request, 'balanceOf')
  const usedPayoutLimit = useTerminalAmount(request, 'usedPayoutLimitOf')
  const isLoading = projectId != null && (balance === undefined || usedPayoutLimit === undefined)
  const refetch = () => {
    router.reload()
  }

  return {
    totalFunding: (balance ?? BigInt(0)) + (usedPayoutLimit ?? BigInt(0)),
    // Unlike totalFunding, this excludes prior payouts. A failed read is not a zero balance.
    balanceWei: balance ?? null,
    refetch,
    isLoading,
  }
}
