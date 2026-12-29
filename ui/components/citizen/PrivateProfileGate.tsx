import { ReactNode } from 'react'
import { type OwnProfileState, useOwnProfileState } from '@/lib/citizen/privateProfile/client'
import FlowButton from '@/components/onboarding/flow/FlowButton'
import Spinner from '@/components/onboarding/flow/Spinner'

type Found = Exclude<OwnProfileState, { state: 'none' }>

type PrivateProfileGateProps = {
  children: (own: Found, refresh: () => Promise<unknown>) => ReactNode
}

/** Waits for a private profile before showing a screen that edits it. */
export default function PrivateProfileGate({ children }: PrivateProfileGateProps) {
  const { own, error, refresh } = useOwnProfileState()

  if (own && own.state !== 'none') return <>{children(own, refresh)}</>
  if (!own && !error) {
    return (
      <div role="status" className="flex flex-col items-center gap-4 py-16 text-slate-300">
        <Spinner className="h-6 w-6" />
        <p className="text-base">Opening your profile</p>
      </div>
    )
  }
  return (
    <div data-testid="private-profile-unavailable" className="space-y-4 py-8 text-center">
      <p role="alert" className="text-[15px] leading-relaxed text-slate-300">
        {own
          ? 'Your profile is still being set up. This can take a few minutes after you join.'
          : 'We couldn’t load your profile. Check your connection and try again.'}
      </p>
      <FlowButton onClick={() => void refresh()}>Try again</FlowButton>
    </div>
  )
}
