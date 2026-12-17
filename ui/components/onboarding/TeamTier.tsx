import { annualPaymentTerms } from 'const/joinPageContent'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import { usePublicYearEth } from '@/lib/subscription/citizenCheckout'
import { displayedYearUsd, FALLBACK_TEAM_YEAR_USD } from '@/lib/subscription/publicYearPrice'
import Tier from '@/components/onboarding/Tier'

type TeamTierProps = {
  setSelectedTier: Function
  compact?: boolean
}

const TeamTier = ({ setSelectedTier, compact = false }: TeamTierProps) => {
  const priceEth = usePublicYearEth('team')
  const { data: usdPrice } = useETHPrice(priceEth ?? 0, 'ETH_TO_USD')

  // Team creation is open to anyone with no application or whitelist check.
  const handleTeamClick = () => {
    setSelectedTier('team')
  }

  return (
    <div id="team-pricing-container">
      <Tier
        price={priceEth == null ? 0 : Number(priceEth.toFixed(4))}
        usdPrice={displayedYearUsd(usdPrice, null, FALLBACK_TEAM_YEAR_USD)}
        label="Create a Team"
        description="Teams are driving innovation and tackling ambitious space challenges together. From non-profits to startups and university teams, every group has something to contribute to our multiplanetary future. We are all a part of Team Space."
        points={[
          'Funding: Pitch a project for review. Funding requires approval.',
          'Professional Network: Hire top talent including full-time roles or posting bounties, and connect with other cutting-edge organizations.',
          'Marketplace Listing: Sell products and services in a dedicated space marketplace, whether payload space or satellite imagery.',
          'Capital Raising Tools: Leverage new tools to raise capital or solicit donations from a global network of space enthusiasts.',
          'Team Tools: Use secure, built-in tools to manage your organization, members, and funds.',
        ]}
        buttoncta={compact ? 'Learn More' : 'Create a Team'}
        onClick={compact ? () => {} : handleTeamClick}
        type="team"
        compact={compact}
        priceNote={`Open to any team. ${annualPaymentTerms}`}
      />
    </div>
  )
}

export default TeamTier
