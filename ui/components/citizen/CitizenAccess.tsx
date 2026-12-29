import { useRouter } from 'next/router'
import { ReactNode, useContext, useEffect, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { isOffchainCitizen } from '@/lib/citizen/privateProfile/client'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { useActiveAccount } from '@/lib/wallet/hooks'
import FlowButton from '@/components/onboarding/flow/FlowButton'
import FlowHeading from '@/components/onboarding/flow/FlowHeading'
import OnboardingShell from '@/components/onboarding/flow/OnboardingShell'
import SignInStep from '@/components/onboarding/flow/SignInStep'
import Spinner from '@/components/onboarding/flow/Spinner'
import StepTransition from '@/components/onboarding/flow/StepTransition'
import PrivateSettings from './PrivateSettings'

/** Citizenship is looked up a moment after sign-in, so "no" has to hold this long. */
const SETTLE_MS = 1500
/** A wallet that takes longer than this to attach is not coming back by itself. */
const WALLET_WAIT_MS = 10_000

type CitizenAccessProps = {
  signInTitle: string
  onClose: () => void
  children: ReactNode
}

/** The signed-in citizen's own pages. Everyone else gets the one step they are missing. */
export default function CitizenAccess({ signInTitle, onClose, children }: CitizenAccessProps) {
  const router = useRouter()
  const { citizen, expiredCitizen, isExpired, isLoading, lookupFailed, retryLookup } =
    useContext(CitizenContext)
  // We still hold their data after it ends, so they can still get at it.
  const keepsPrivateData = isOffchainCitizen(expiredCitizen)
  const { ready, authenticated } = usePrivyAccount()
  const address = useActiveAccount()?.address

  const answer = citizen
    ? 'citizen'
    : !ready
    ? 'waiting'
    : !authenticated
    ? 'sign-in'
    : isExpired
    ? 'expired'
    : !address
    ? 'no-wallet'
    : lookupFailed
    ? 'failed'
    : isLoading
    ? 'waiting'
    : 'not-citizen'

  const needsTime = answer === 'not-citizen' || answer === 'no-wallet' || answer === 'failed'
  const [settled, setSettled] = useState<string | null>(null)
  useEffect(() => {
    setSettled(null)
    if (!needsTime) return
    const timer = setTimeout(
      () => setSettled(answer),
      answer === 'no-wallet' ? WALLET_WAIT_MS : SETTLE_MS
    )
    return () => clearTimeout(timer)
  }, [answer, needsTime])
  const screen = needsTime && settled !== answer ? 'waiting' : answer

  return (
    <OnboardingShell onClose={onClose}>
      <StepTransition stepKey={screen}>
        {screen === 'citizen' ? (
          children
        ) : screen === 'sign-in' ? (
          <SignInStep title={signInTitle} />
        ) : screen === 'waiting' ? (
          <div role="status" className="flex flex-col items-center gap-4 py-24 text-slate-300">
            <Spinner className="h-6 w-6" />
            <p className="text-base">Opening your profile</p>
          </div>
        ) : screen === 'expired' ? (
          <div className="text-center">
            <FlowHeading title="Your citizenship has ended">
              {keepsPrivateData
                ? 'Renew it any time. You can still manage the data we store about you.'
                : 'Renew it to get your profile back. Nothing was deleted.'}
            </FlowHeading>
            <FlowButton onClick={() => void router.push('/dashboard')}>
              Renew your citizenship
            </FlowButton>
            {keepsPrivateData && (
              <div className="mt-8 text-left">
                <PrivateSettings />
              </div>
            )}
          </div>
        ) : screen === 'not-citizen' ? (
          <div className="text-center">
            <FlowHeading title="This is for citizens">
              This account doesn’t have a MoonDAO citizenship yet.
            </FlowHeading>
            <FlowButton onClick={() => void router.push('/citizen')}>Become a citizen</FlowButton>
          </div>
        ) : (
          <div className="text-center">
            <FlowHeading title="We couldn’t open your profile">
              {screen === 'no-wallet'
                ? 'Your wallet isn’t connected. Open it, then try again.'
                : 'This is usually brief. Your profile is safe.'}
            </FlowHeading>
            <FlowButton
              onClick={() =>
                screen === 'failed' && retryLookup ? void retryLookup() : router.reload()
              }
            >
              Try again
            </FlowButton>
          </div>
        )}
      </StepTransition>
    </OnboardingShell>
  )
}
