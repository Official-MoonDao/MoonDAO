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
        label="Create a team"
        description="For startups, nonprofits, university teams and any other group working on space."
        points={[
          'Funding: Pitch a project for review. Funding requires approval.',
          'Hiring: Post jobs and bounties for citizens to apply to.',
          'Marketplace: Sell your products and services to other members.',
          'Fundraising: Raise money for a mission from people around the world.',
          'Team tools: Manage your page, members and shared funds in one place.',
        ]}
        buttoncta={compact ? 'See what you get' : 'Create a team'}
        onClick={compact ? () => {} : handleTeamClick}
        type="team"
        compact={compact}
        priceNote={`Open to any team. ${annualPaymentTerms}`}
      />
    </div>
  )
}

export default TeamTier
