import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import CitizenAccess from '@/components/citizen/CitizenAccess'
import CitizenSettings from '@/components/citizen/CitizenSettings'
import { useLeaveProfilePage } from '@/components/citizen/useLeaveProfilePage'
import Head from '@/components/layout/Head'

export default function CitizenSettingsPage() {
  const leave = useLeaveProfilePage()
  useChainDefault()

  return (
    <>
      <Head title="Settings" description="Your MoonDAO settings." robots="noindex" />
      <CitizenAccess signInTitle="Sign in to open your settings" onClose={leave}>
        <CitizenSettings />
      </CitizenAccess>
    </>
  )
}
