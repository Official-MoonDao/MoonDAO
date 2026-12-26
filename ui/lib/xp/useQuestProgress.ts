import { getAccessToken } from '@privy-io/react-auth'
import XPManagerABI from 'const/abis/XPManager.json'
import { XP_MANAGER_ADDRESSES, XP_ORACLE_CHAIN, XP_ORACLE_CHAIN_ID } from 'const/config'
import { useEffect, useState } from 'react'
import { getContract, readContract } from 'thirdweb'
import { getChainById } from '@/lib/thirdweb/chain'
import client from '@/lib/thirdweb/client'
import { XP_VERIFIERS } from './config'

export type QuestStatus = 'claimed' | 'claimable' | 'open' | 'unknown'
export type QuestSummary = (typeof XP_VERIFIERS)[number]

export type QuestProgress = {
  /** Quests that are done and waiting to be claimed. */
  claimable: number
  /** One to claim if there is one, else the first not done yet. Null when all are claimed. */
  next: QuestSummary | null
}

/** `statuses` lines up with `quests`. An unknown status is treated as still to do. */
export function questProgress(quests: QuestSummary[], statuses: QuestStatus[]): QuestProgress {
  const firstWith = (...wanted: QuestStatus[]) =>
    quests.find((_, i) => wanted.includes(statuses[i])) ?? null
  return {
    claimable: statuses.filter((s) => s === 'claimable').length,
    next: firstWith('claimable') ?? firstWith('open') ?? firstWith('unknown'),
  }
}

async function questStatus(
  quest: QuestSummary,
  user: string,
  accessToken: string
): Promise<QuestStatus> {
  // The XP Manager only lives on the oracle chain (arbitrum/sepolia), which
  // DEFAULT_CHAIN_V5 does not always match.
  const chain = getChainById(Number(XP_ORACLE_CHAIN_ID))
  const address = XP_MANAGER_ADDRESSES[XP_ORACLE_CHAIN]
  if (!chain || !address || !quest.route) return 'unknown'

  try {
    const claimed = await readContract({
      contract: getContract({ client, chain, address, abi: XPManagerABI as any }),
      method: 'hasClaimedFromVerifier' as string,
      params: [user, BigInt(quest.verifierId)],
    })
    if (claimed) return 'claimed'

    // GET only. On these routes a POST relays an onchain claim for the user,
    // so a passive check must never use the claim verb.
    const res = await fetch(
      `${quest.route}?user=${encodeURIComponent(user)}&accessToken=${encodeURIComponent(
        accessToken
      )}`,
      { method: 'GET', headers: { 'Content-Type': 'application/json' } }
    )
    if (!res.ok) return 'unknown'
    return (await res.json()).eligible ? 'claimable' : 'open'
  } catch {
    return 'unknown'
  }
}

/** Where a citizen stands on the XP quests. Null while loading or signed out. */
export function useQuestProgress(userAddress?: string): QuestProgress | null {
  const [progress, setProgress] = useState<QuestProgress | null>(null)

  useEffect(() => {
    setProgress(null)
    if (!userAddress) return
    let cancelled = false

    async function check() {
      const accessToken = await getAccessToken().catch(() => null)
      if (!accessToken || cancelled) return
      const statuses = await Promise.all(
        XP_VERIFIERS.map((quest) => questStatus(quest, userAddress!, accessToken))
      )
      if (!cancelled) setProgress(questProgress(XP_VERIFIERS, statuses))
    }

    check()
    return () => {
      cancelled = true
    }
  }, [userAddress])

  return progress
}
