import { MOONEY_DECIMALS, DEFAULT_CHAIN_V5 } from 'const/config'
import useRetroactiveRewards from '@/lib/tokens/hooks/useRetroactiveRewards'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'

/** Quarterly rewards waiting to be claimed. Renders nothing when there are none. */
export default function ClaimRewardsSection() {
  const { withdrawable, withdraw } = useRetroactiveRewards()
  const amount = Number(withdrawable) / 10 ** MOONEY_DECIMALS
  if (!(amount > 0)) return null

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-5 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-base font-semibold text-white">
        You earned {amount.toLocaleString('en-US', { maximumFractionDigits: 2 })} vMOONEY last
        quarter
      </p>
      <PrivyWeb3Button
        label="Claim rewards"
        action={withdraw}
        className="rounded-xl bg-gradient-to-r from-green-500 to-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:from-green-600 hover:to-emerald-700"
        requiredChain={DEFAULT_CHAIN_V5}
      />
    </div>
  )
}
