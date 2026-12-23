import { useLogin } from '@privy-io/react-auth'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useContext } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import DashboardSignInPrompt from '@/components/dashboard/DashboardSignInPrompt'
import Head from '@/components/layout/Head'
import { LoadingSpinner } from '@/components/layout/LoadingSpinner'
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
  const { citizen, expiredCitizen, isLoading } = useContext(CitizenContext)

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
  if (!ready || (authenticated && isLoading)) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <LoadingSpinner width="w-12" height="h-12" />
      </div>
    )
  }
  if (!authenticated) {
    return (
      <DashboardSignInPrompt
        title="Sign in to see your invites"
        body="Get your invite link and QR code, and see who has joined. Log in the same way you did when you joined MoonDAO."
        onSignIn={() => login()}
      />
    )
  }
  return (
    <div className="mx-auto my-16 flex w-full max-w-2xl flex-col items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-8 text-center">
      <h1 className="font-heading text-2xl font-semibold text-white">Invites are for Citizens</h1>
      <p className="max-w-md text-slate-300">
        Once you join MoonDAO, you get your own link to give friends a free month, and you get paid
        when they become members. If you already joined, sign in with the account you used then.
      </p>
      <Link href="/join" className="gradient-2 rounded-full px-8 py-3 font-medium text-white">
        Become a Citizen
      </Link>
    </div>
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
    </>
  )
}
