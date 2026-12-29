import { DEFAULT_CHAIN_V5, MOONEY_DECIMALS } from 'const/config'
import React from 'react'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import useRetroactiveRewards from '@/lib/tokens/hooks/useRetroactiveRewards'
import lock from '@/components/lock/Lock.module.css'
import trade from '@/components/mooney/MooneyTrade.module.css'
import { PrivyWeb3Button } from '@/components/privy/PrivyWeb3Button'

/** Rewards waiting for this wallet. Shows nothing when there are none. */
export default function RetroactiveRewards() {
  useChainDefault()
  const chain = DEFAULT_CHAIN_V5

  const { withdrawable, withdraw } = useRetroactiveRewards()

  const handleWithdraw = async () => {
    await withdraw()
    // No need for router.reload() anymore since the hook handles state refresh automatically
  }

  if (Number(withdrawable) <= 0) {
    return null
  }

  const amount = (Number(withdrawable) / 10 ** MOONEY_DECIMALS).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

  return (
    <section className={trade.card} data-testid="retroactive-rewards">
      <div className={lock.pad}>
        <h2 className={lock.heading}>You have {amount} vMOONEY to claim</h2>
        <p className={lock.note}>
          Rewards for your work, paid as voting power. Claiming locks MOONEY for four years, or
          extends the lock you have. Expect to sign 2 to 4 transactions.
        </p>
      </div>
      <PrivyWeb3Button
        className={trade.action}
        noGradient
        noPadding
        action={handleWithdraw}
        isDisabled={Number(withdrawable) === 0}
        requiredChain={chain}
        label="Claim rewards"
      />
    </section>
  )
}
