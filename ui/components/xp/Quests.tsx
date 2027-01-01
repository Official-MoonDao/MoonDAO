import XPManagerABI from 'const/abis/XPManager.json'
import { XP_MANAGER_ADDRESSES } from 'const/config'
import Link from 'next/link'
import { useCallback, useContext, useEffect } from 'react'
import { Address } from 'thirdweb'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { useActiveAccount } from '@/lib/wallet/hooks'
import { useXPVerifiers } from '@/lib/xp/config'
import { getCompleteUserXPInfo } from '@/lib/xp/user-info'
import Quest from '@/components/xp/Quest'
import styles from './Quests.module.css'

/** Every quest, with the citizen's progress and what they can claim. */
export default function Quests() {
  const { selectedChain } = useContext(ChainContextV5)
  const chainSlug = getChainSlug(selectedChain)
  const account = useActiveAccount()
  const userAddress = account?.address as Address
  const xpVerifiers = useXPVerifiers()

  const xpManagerContract = useContract({
    address: XP_MANAGER_ADDRESSES[chainSlug],
    abi: XPManagerABI,
    chain: selectedChain,
  })

  // Reads the citizen's XP again after each claim. Nothing on the page shows it yet.
  const fetchUserData = useCallback(async () => {
    if (!userAddress || !xpManagerContract) return
    try {
      await getCompleteUserXPInfo(xpManagerContract, userAddress)
    } catch (error) {
      console.error('Error fetching user XP info:', error)
    }
  }, [userAddress, xpManagerContract])

  useEffect(() => {
    fetchUserData()
  }, [fetchUserData])

  return (
    <>
      <ul className={styles.list}>
        {xpVerifiers.map((verifier: any) => (
          <Quest
            key={`verifier-${verifier.verifierId}-${verifier.verifierAddress}`}
            selectedChain={selectedChain}
            quest={{
              verifier,
              title: verifier.title,
              description: verifier.description,
              icon: verifier.icon,
              link: verifier.link,
              linkText: verifier.linkText,
              action: verifier.action,
              actionText: verifier.actionText,
              modalButton: verifier.modalButton,
            }}
            userAddress={userAddress}
            xpManagerContract={xpManagerContract}
            onClaimConfirmed={fetchUserData}
          />
        ))}
      </ul>
      <p className={styles.terms}>
        By claiming, you agree to the <Link href="/terms-of-service">Terms of Service</Link>.
      </p>
    </>
  )
}
