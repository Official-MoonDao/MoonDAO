import { useRouter } from 'next/router'
import { ReactNode, useContext, useEffect, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { isOffchainCitizen } from '@/lib/citizen/privateProfile/client'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { useActiveAccount } from '@/lib/wallet/hooks'
import flow from '@/components/onboarding/flow/Flow.module.css'
import FlowButton from '@/components/onboarding/flow/FlowButton'
import FlowHeading from '@/components/onboarding/flow/FlowHeading'
import OnboardingShell from '@/components/onboarding/flow/OnboardingShell'
import SignInStep from '@/components/onboarding/flow/SignInStep'
import StepTransition from '@/components/onboarding/flow/StepTransition'
import Waiting from '@/components/onboarding/flow/Waiting'
import PrivateSettings from './PrivateSettings'

/** Citizenship is looked up a moment after sign-in, so "no" has to hold this long. */
const SETTLE_MS = 1500
/** A wallet that takes longer than this to attach is not coming back by itself. */
const WALLET_WAIT_MS = 10_000
/** Sign-in or the lookup is blocked or down by now, so the wait has to end. */
const STUCK_MS = 25_000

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
  const waiting = needsTime && settled !== answer ? true : answer === 'waiting'
  const [stuck, setStuck] = useState(false)
  useEffect(() => {
    setStuck(false)
    if (!waiting) return
    const timer = setTimeout(() => setStuck(true), STUCK_MS)
    return () => clearTimeout(timer)
  }, [waiting])
  const screen = !waiting ? answer : stuck ? 'stuck' : 'waiting'

  return (
    <OnboardingShell onClose={onClose}>
      <StepTransition stepKey={screen}>
        {screen === 'citizen' ? (
          children
        ) : screen === 'sign-in' ? (
          <SignInStep title={signInTitle} />
        ) : screen === 'waiting' ? (
          <Waiting label="Opening your profile" />
        ) : screen === 'expired' ? (
          <div className={keepsPrivateData ? flow.wideStep : flow.step}>
            <FlowHeading title="Your citizenship has ended">
              {keepsPrivateData
                ? 'Renew it any time. You can still manage the data we store about you.'
                : 'Renew it to get your profile back. Nothing was deleted.'}
            </FlowHeading>
            <FlowButton onClick={() => void router.push('/dashboard')}>
              Renew your citizenship
            </FlowButton>
            {keepsPrivateData && (
              <div className="pt-8">
                <PrivateSettings />
              </div>
            )}
          </div>
        ) : screen === 'not-citizen' ? (
          <div className={flow.step}>
            <FlowHeading title="This is for citizens">
              This account doesn’t have a MoonDAO citizenship yet.
            </FlowHeading>
            <FlowButton onClick={() => void router.push('/citizen')}>Become a citizen</FlowButton>
          </div>
        ) : (
          <div className={flow.step}>
            <FlowHeading title="We couldn’t open your profile">
              {screen === 'no-wallet'
                ? 'Your wallet isn’t connected. Open it, then try again.'
                : screen === 'stuck'
                ? 'It is taking too long. Check your internet, turn off any ad blocker for this site, then try again. Your profile is safe.'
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
