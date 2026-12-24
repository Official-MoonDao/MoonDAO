import XPManagerABI from 'const/abis/XPManager.json'
import { XP_MANAGER_ADDRESSES, XP_ORACLE_CHAIN, XP_ORACLE_CHAIN_ID } from 'const/config'
import { getAccessToken } from '@privy-io/react-auth'
import { useEffect, useState } from 'react'
import { readContract, getContract } from 'thirdweb'
import client from '@/lib/thirdweb/client'
import { getChainById } from '@/lib/thirdweb/chain'
import { XP_VERIFIERS } from './config'

// Checking a quest MUST be a GET: on every XP proof route a GET only reports
// eligibility, while a POST signs the proof and relays an on-chain claim. This
// runs on every dashboard visit, so a POST would claim quests nobody clicked.
function buildQuestEligibilityRequest(
  route: string,
  user: string,
  accessToken: string
): { url: string; init: RequestInit } {
  return {
    url: `${route}?user=${encodeURIComponent(user)}&accessToken=${encodeURIComponent(
      accessToken
    )}`,
    init: { method: 'GET', headers: { 'Content-Type': 'application/json' } },
  }
}

/** `claimable`: eligible and not yet claimed. `open`: still to do. */
export type QuestStatus = 'claimed' | 'claimable' | 'open'
export type QuestStatuses = Record<number, QuestStatus>

/**
 * Each XP quest's status for this wallet, keyed by verifierId. Checks both
 * on-chain claim status and the quest's backend API. Returns null while still
 * loading (including during revalidation), and an empty map when the visitor
 * is not signed in.
 */
export function useQuestStatuses(userAddress?: string): QuestStatuses | null {
  const [statuses, setStatuses] = useState<QuestStatuses | null>(null)

  useEffect(() => {
    if (!userAddress) {
      setStatuses(null)
      return
    }

    // Reset to loading state whenever we (re)validate so consumers don't
    // display a stale count for the previous address.
    setStatuses(null)

    let cancelled = false

    async function check() {
      // The XP Manager only lives on the oracle chain (arbitrum/sepolia).
      // Use XP_ORACLE_CHAIN_ID rather than DEFAULT_CHAIN_V5, which can resolve
      // to arbitrum-sepolia (not present in XP_MANAGER_ADDRESSES).
      const oracleChain = getChainById(Number(XP_ORACLE_CHAIN_ID))
      const managerAddress = XP_MANAGER_ADDRESSES[XP_ORACLE_CHAIN]
      if (!oracleChain || !managerAddress) {
        setStatuses({})
        return
      }

      // Eligibility checks require an access token. Bail out early for
      // unauthenticated users so we don't fire a burst of contract reads.
      let accessToken: string | null = null
      try {
        accessToken = await getAccessToken()
      } catch {
        // Not authenticated
      }
      if (!accessToken) {
        if (!cancelled) setStatuses({})
        return
      }

      const xpManagerContract = getContract({
        client,
        chain: oracleChain,
        address: managerAddress,
        abi: XPManagerABI as any,
      })

      const checks = await Promise.allSettled(
        XP_VERIFIERS.map(async (v) => {
          if (!v.route) return 'open' as QuestStatus

          // 1. Check on-chain: has the user already claimed this verifier?
          let claimed = false
          try {
            claimed = Boolean(
              await readContract({
                contract: xpManagerContract,
                method: 'hasClaimedFromVerifier' as string,
                params: [userAddress, BigInt(v.verifierId)],
              })
            )
          } catch {
            return 'open' as QuestStatus
          }
          if (claimed) return 'claimed' as QuestStatus

          // 2. Check eligibility via the quest's backend API. This MUST be a
          // GET: on every proof route GET only *checks* eligibility and is
          // side-effect free, whereas POST signs an oracle proof and relays an
          // on-chain XP claim transaction (`submit*ClaimFor`). This hook is a
          // passive count for a dashboard badge, so it must never use the
          // claim verb — otherwise merely loading the dashboard would
          // auto-claim every eligible quest on the user's behalf. Mirror the
          // read-only eligibility fetch in `components/xp/Quest.tsx`. The proof
          // routes return an explicit `eligible` boolean that already applies
          // the per-verifier threshold.
          try {
            const res = await fetch(
              `${v.route}?user=${userAddress}&accessToken=${accessToken}`,
              { method: 'GET' }
            )
            if (!res.ok) return 'open' as QuestStatus
            const data = await res.json()
            return (data.eligible ? 'claimable' : 'open') as QuestStatus
          } catch {
            return 'open' as QuestStatus
          }
        })
      )

      if (cancelled) return

      const next: QuestStatuses = {}
      checks.forEach((r, i) => {
        next[XP_VERIFIERS[i].verifierId] = r.status === 'fulfilled' ? r.value : 'open'
      })
      setStatuses(next)
    }

    check()
    return () => {
      cancelled = true
    }
  }, [userAddress])

  return statuses
}

/** How many quests in `statuses` are ready to claim; null while loading. */
export function countClaimable(statuses: QuestStatuses | null): number | null {
  if (!statuses) return null
  return Object.values(statuses).filter((status) => status === 'claimable').length
}

/**
 * Returns the number of XP quests the user is eligible to claim but hasn't yet.
 * Returns null while still loading (including during revalidation).
 */
export function useClaimableQuestsCount(userAddress?: string): number | null {
  return countClaimable(useQuestStatuses(userAddress))
}
