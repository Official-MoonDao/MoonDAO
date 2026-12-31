import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'
import { useContext } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { useLogin } from '@/lib/wallet/hooks'
import CitizenLookup from '@/components/dashboard/CitizenLookup'
import DashboardSignInPrompt from '@/components/dashboard/DashboardSignInPrompt'
import DirectoryShell from '@/components/directory/DirectoryShell'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import Head from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import InviteDashboard from '@/components/referral/InviteDashboard'

// Local development only: /invite?sample=1 shows the page with made-up friends.
const SampleInviteDashboard =
  process.env.NODE_ENV === 'development'
    ? dynamic(() => import('@/components/referral/SampleInviteDashboard'), { ssr: false })
    : null

function InviteContent() {
  const router = useRouter()
  const { ready, authenticated } = usePrivyAccount()
  const { login } = useLogin()
  const { citizen, expiredCitizen, isLoading, lookupFailed } = useContext(CitizenContext)

  if (SampleInviteDashboard && router.query.sample) return <SampleInviteDashboard />

  // Lapsed members can still refer and earn.
  const member = citizen ?? expiredCitizen
  if (authenticated && member) {
    return (
      <InviteDashboard
        citizenId={String(member.metadata?.id ?? member.id)}
        name={String(member.metadata?.name ?? '')}
      />
    )
  }
  if (!ready || (authenticated && (isLoading || lookupFailed))) {
    return (
      <CitizenLookup
        title="Your invites"
        artwork="/assets/home-print/city-dusk.webp"
        focus="50% 100%"
      />
    )
  }
  if (!authenticated) {
    return (
      <DashboardSignInPrompt
        title="Sign in to see your invites"
        body="Get your invite link and QR code, and see who has joined. Use the same email, Google account or wallet you joined with."
        onSignIn={() => login()}
      />
    )
  }
  return (
    <DirectoryShell
      title="Invites are for Citizens"
      intro="Once you join MoonDAO, you get your own link to give friends a free month, and you get paid when they become members."
      artwork="/assets/home-print/city-dusk.webp"
      focus="50% 100%"
    >
      <CitizenButton href="/join">Become a Citizen</CitizenButton>
      <p className="mt-6 max-w-[44ch]">
        This account isn&apos;t a Citizen yet. If you joined with another email or wallet, sign in
        with that one.
      </p>
    </DirectoryShell>
  )
}

/** A plain /invite: the signed-in citizen's own invite page. */
export default function InviteHome() {
  return (
    <>
      <Head
        title="Invite friends"
        description="Give a friend a free month of MoonDAO, and get paid when they become a member."
      />
      <InviteContent />
      <NoticeFooter isFullwidth />
    </>
  )
}
