import { utils } from 'ethers'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import { InviteDashboardView } from '@/components/referral/InviteDashboard'
import { sampleInvites } from '@/components/referral/sampleInvites'

/** The invite page with made-up friends. Only loaded in local development. */
export default function SampleInviteDashboard() {
  const { data: ethPrice } = useETHPrice(1, 'ETH_TO_USD')
  const overview = sampleInvites(Math.floor(Date.now() / 1000))
  const toUsd = (wei: string | null | undefined) =>
    wei && ethPrice ? `$${Math.round(Number(utils.formatEther(wei)) * ethPrice)}` : null
  return (
    <InviteDashboardView
      citizenId="0"
      name="Sample Citizen"
      overview={overview}
      loading={false}
      onRetry={() => {}}
      reward={toUsd(overview.rewardWei)}
      toUsd={toUsd}
    />
  )
}
