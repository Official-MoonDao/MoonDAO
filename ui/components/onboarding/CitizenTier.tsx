import CitizenABI from 'const/abis/Citizen.json'
import { CITIZEN_ADDRESSES } from 'const/config'
import { annualPaymentTerms, citizenVotingTerms } from 'const/joinPageContent'
import { useContext } from 'react'
import toast from 'react-hot-toast'
import { getContract, readContract } from 'thirdweb'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { useCitizenCheckoutLive } from '@/lib/subscription/citizenCheckout'
import useYearQuote from '@/lib/subscription/useYearQuote'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import client from '@/lib/thirdweb/client'
import { useActiveAccount } from '@/lib/wallet/hooks'
import Tier from '@/components/onboarding/Tier'

type CitizenTierProps = {
  setSelectedTier: Function
  compact?: boolean
}

const CitizenTier = ({ setSelectedTier, compact = false }: CitizenTierProps) => {
  const { selectedChain } = useContext(ChainContextV5)
  const quote = useYearQuote('citizen')
  const stakeIncluded = useCitizenCheckoutLive()
  const chainSlug = getChainSlug(selectedChain)
  const account = useActiveAccount()
  const address = account?.address
  const { authenticated } = usePrivyAccount()

  const handleCitizenClick = async () => {
    // Let users enter the citizen creation flow without signing in first —
    // wallet sign-in/creation happens later, right before minting. This keeps
    // the click count low and avoids an upfront login wall.
    //
    // If a wallet IS already connected (and the Privy session is live — we
    // only trust the address when `authenticated` so a stale thirdweb address
    // can't linger past logout), make sure it isn't already a citizen before
    // sending them into the flow. Any failure here is non-blocking: we still
    // let them proceed.
    if (authenticated && address) {
      try {
        const citizenContract = getContract({
          client,
          address: CITIZEN_ADDRESSES[chainSlug],
          abi: CitizenABI as any,
          chain: selectedChain,
        })
        const citizenBalance = await readContract({
          contract: citizenContract,
          method: 'balanceOf' as string,
          params: [address],
        })
        if (citizenBalance > 0) {
          return toast.error('This account is already registered as a citizen.')
        }
      } catch (err) {
        console.error('Failed to check existing citizen status:', err)
      }
    }

    setSelectedTier('citizen')
  }

  return (
    <div id="citizen-tier-container">
      <Tier
        price={quote.yearEth}
        usdPrice={quote.yearUsd}
        pricePending={quote.pending}
        label="Become a citizen"
        description="Citizens are MoonDAO’s members. Join on your own or with a team."
        points={[
          'Your passport: A citizen profile with your name and photo.',
          'People: Meet space startups, nonprofits and other citizens.',
          'Jobs: See how to apply when teams have open roles.',
          'Projects: Work with other citizens, or pitch your own project.',
        ]}
        buttoncta={compact ? 'See what you get' : 'Become a citizen'}
        onClick={compact ? () => {} : handleCitizenClick}
        type="citizen"
        compact={compact}
        gateOnAuth={false}
        priceNote={`${annualPaymentTerms} ${citizenVotingTerms(stakeIncluded)}`}
      />
    </div>
  )
}

export default CitizenTier
