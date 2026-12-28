import { annualPaymentTerms } from 'const/joinPageContent'
import useYearQuote from '@/lib/subscription/useYearQuote'
import Tier from '@/components/onboarding/Tier'

type TeamTierProps = {
  setSelectedTier: Function
  compact?: boolean
}

const TeamTier = ({ setSelectedTier, compact = false }: TeamTierProps) => {
  const quote = useYearQuote('team')

  // Team creation is open to anyone with no application or whitelist check.
  const handleTeamClick = () => {
    setSelectedTier('team')
  }

  return (
    <div id="team-pricing-container">
      <Tier
        price={quote.yearEth}
        usdPrice={quote.yearUsd}
        pricePending={quote.pending}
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
