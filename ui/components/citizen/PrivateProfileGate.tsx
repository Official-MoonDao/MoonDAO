import { ReactNode } from 'react'
import { type OwnProfileState, useOwnProfileState } from '@/lib/citizen/privateProfile/client'
import flow from '@/components/onboarding/flow/Flow.module.css'
import FlowButton from '@/components/onboarding/flow/FlowButton'
import Waiting from '@/components/onboarding/flow/Waiting'

type Found = Exclude<OwnProfileState, { state: 'none' }>

type PrivateProfileGateProps = {
  children: (own: Found, refresh: () => Promise<unknown>) => ReactNode
}

/** Waits for a private profile before showing a screen that edits it. */
export default function PrivateProfileGate({ children }: PrivateProfileGateProps) {
  const { own, error, refresh } = useOwnProfileState()

  if (own && own.state !== 'none') return <>{children(own, refresh)}</>
  if (!own && !error) {
    return <Waiting label="Opening your profile" />
  }
  return (
    <div data-testid="private-profile-unavailable" className={`${flow.step} ${flow.stack}`}>
      <p role="alert" className={flow.sub}>
        {own
          ? 'Your profile is still being set up. This can take a few minutes after you join.'
          : 'We couldn’t load your profile. Check your connection and try again.'}
      </p>
      <FlowButton onClick={() => void refresh()}>Try again</FlowButton>
    </div>
  )
}
