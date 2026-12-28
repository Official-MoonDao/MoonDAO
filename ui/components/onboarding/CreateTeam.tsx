import dynamic from 'next/dynamic'
import { useTeamCheckout } from '@/lib/onboarding/useTeamCheckout'
import TeamCreationScreen from './TeamCreationScreen'

const FundOnrampModal = dynamic(
  () => import('@/components/onramp/FundOnrampModal').then((mod) => mod.FundOnrampModal),
  { ssr: false }
)

type CreateTeamProps = {
  selectedChain: any
  priceEth?: number | null
  priceUsd?: number | null
  /** The listed price is still being read. */
  pricePending?: boolean
}

export default function CreateTeam({ pricePending, ...props }: CreateTeamProps) {
  const checkout = useTeamCheckout(props)
  return (
    <TeamCreationScreen checkout={checkout} pricePending={pricePending}>
      {/* Stays mounted while closed, so a card payment being converted can finish. */}
      {checkout.fundModal && (
        <FundOnrampModal
          {...checkout.fundModal}
          summary={
            checkout.priceUsd
              ? `About $${checkout.priceUsd.toLocaleString(
                  'en-US'
                )} for your team, plus a little extra in case prices move. What’s left stays in your wallet.`
              : undefined
          }
        />
      )}
    </TeamCreationScreen>
  )
}
