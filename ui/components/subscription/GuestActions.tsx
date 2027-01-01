import { IdentificationIcon, WalletIcon } from '@heroicons/react/24/outline'
import { DEFAULT_CHAIN_V5 } from 'const/config'
import { mooneySharePhrase } from 'const/joinPageContent'
import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'
import { readContract, toEther } from 'thirdweb'
import { trackJoinCtaClick } from '@/lib/analytics/ga4'
import { L2_GAS_BUDGET_ETH } from '@/lib/rpc/gasBudget'
import { citizenPayment, useCitizenMooneyShare } from '@/lib/subscription/citizenCheckout'
import viemChains from '@/lib/viem/viemChains'
import { useFundWallet } from '@/lib/wallet/hooks'
import ProfileSection from '../profile/ProfileSection'
import styles from '../profile/Records.module.css'

/** What someone who isn't a Citizen yet can do next: join, or first add the money for it. */
export default function GuestActions({ address, nativeBalance, citizenContract }: any) {
  const router = useRouter()

  // Undefined until the price is known.
  const [totalCost, setTotalCost] = useState<number>()
  const [failed, setFailed] = useState(false)

  const { fundWallet } = useFundWallet()
  const mooneyShare = useCitizenMooneyShare()

  useEffect(() => {
    let cancelled = false
    async function readCost() {
      try {
        const cost = await readContract({
          contract: citizenContract,
          method: 'getRenewalPrice' as string,
          params: [address, 365 * 24 * 60 * 60],
        })

        const { total } = await citizenPayment(citizenContract.chain ?? DEFAULT_CHAIN_V5, {
          wallet: address,
          treasuryWei: BigInt(cost.toString()),
        })
        if (!cancelled) setTotalCost(Number(toEther(total)) + L2_GAS_BUDGET_ETH)
      } catch (error) {
        console.error('Failed to read the citizenship price:', error)
        if (!cancelled) setFailed(true)
      }
    }

    setTotalCost(undefined)
    setFailed(false)
    if (address && citizenContract) readCost()
    return () => {
      cancelled = true
    }
  }, [address, citizenContract])

  const isChecking = address && citizenContract && totalCost === undefined && !failed
  // The join page shows the price too, so it is the way on when the price can't be read here.
  const canBuyCitizen = failed || (totalCost !== undefined && nativeBalance >= totalCost)

  return (
    <div id="guest-actions-container">
      <ProfileSection title="Next step">
        {isChecking ? (
          <div className={styles.waiting} role="status">
            <span className="sr-only">Checking your balance</span>
          </div>
        ) : canBuyCitizen ? (
          <button
            type="button"
            className={styles.tile}
            onClick={() => {
              trackJoinCtaClick({ cta_location: 'dashboard', plan: 'citizen' })
              router.push('/citizen')
            }}
          >
            <IdentificationIcon />
            <span>
              <span className={styles.tileTitle}>Become a Citizen</span>
              <span className={styles.tileText}>
                Create your profile and join the Space Acceleration Network.
              </span>
            </span>
          </button>
        ) : (
          <button
            type="button"
            className={styles.tile}
            onClick={() => {
              if (address)
                fundWallet({
                  address,
                  options: { chain: viemChains['arbitrum'] },
                })
            }}
          >
            <WalletIcon />
            <span>
              <span className={styles.tileTitle}>Add funds</span>
              <span className={styles.tileText}>
                To become a Citizen you need enough for one year, plus a small network fee.
                {mooneyShare &&
                  ` ${mooneySharePhrase(
                    mooneyShare
                  )} of the yearly fee buys MOONEY, and you can claim its voting power from your dashboard.`}
              </span>
            </span>
          </button>
        )}
      </ProfileSection>
    </div>
  )
}
