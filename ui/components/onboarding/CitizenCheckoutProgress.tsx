import {
  CHECKOUT_PROGRESS_STEPS,
  CheckoutProgressView,
  FREE_CHECKOUT_PROGRESS_STEPS,
  getCheckoutStepIndex,
} from '@/lib/onboarding/citizenCheckoutState'
import CheckoutProgressCard from './flow/CheckoutProgressCard'
import FlowButton from './flow/FlowButton'

type CitizenCheckoutProgressProps = {
  view: CheckoutProgressView
  onResumeActivation?: () => void
  onCheckStatus?: () => void
  onRetryInviteCheck?: () => void
  isBusy?: boolean
}

export function CitizenCheckoutProgress({
  view,
  onResumeActivation,
  onCheckStatus,
  onRetryInviteCheck,
  isBusy = false,
}: CitizenCheckoutProgressProps) {
  const canResume = view.substate === 'recovery_discount_activation' && Boolean(onResumeActivation)

  return (
    <CheckoutProgressCard
      testId="citizen-checkout-progress"
      listLabel="Citizenship checkout progress"
      view={view}
      steps={view.free ? FREE_CHECKOUT_PROGRESS_STEPS : CHECKOUT_PROGRESS_STEPS}
      activeIndex={getCheckoutStepIndex(view.step)}
      actions={
        view.isRecovery ? (
          <>
            {canResume && (
              <FlowButton pending={isBusy} onClick={onResumeActivation}>
                Resume activation (no extra charge)
              </FlowButton>
            )}
            {onCheckStatus && (
              <FlowButton
                variant={canResume ? 'secondary' : 'primary'}
                pending={isBusy && !canResume}
                disabled={isBusy}
                onClick={onCheckStatus}
              >
                Check membership status
              </FlowButton>
            )}
            {onRetryInviteCheck && (
              <FlowButton variant="secondary" disabled={isBusy} onClick={onRetryInviteCheck}>
                Retry invite check
              </FlowButton>
            )}
          </>
        ) : undefined
      }
    />
  )
}

export default CitizenCheckoutProgress
