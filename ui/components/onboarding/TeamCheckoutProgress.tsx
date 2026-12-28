import {
  getTeamCheckoutStepIndex,
  TEAM_CHECKOUT_PROGRESS_STEPS,
  TeamCheckoutProgressView,
} from '@/lib/onboarding/teamCheckoutState'
import CheckoutProgressCard from './flow/CheckoutProgressCard'
import FlowButton from './flow/FlowButton'

type TeamCheckoutProgressProps = {
  view: TeamCheckoutProgressView
  onCheckStatus?: () => void
  isBusy?: boolean
}

export function TeamCheckoutProgress({
  view,
  onCheckStatus,
  isBusy = false,
}: TeamCheckoutProgressProps) {
  return (
    <CheckoutProgressCard
      testId="team-checkout-progress"
      listLabel="Team creation progress"
      view={view}
      steps={TEAM_CHECKOUT_PROGRESS_STEPS}
      activeIndex={getTeamCheckoutStepIndex(view.step)}
      actions={
        view.isRecovery && onCheckStatus ? (
          <FlowButton pending={isBusy} onClick={onCheckStatus}>
            Check team status
          </FlowButton>
        ) : undefined
      }
    />
  )
}

export default TeamCheckoutProgress
