import { useRouter } from 'next/router'
import { useState } from 'react'
import FlowButton from '@/components/onboarding/flow/FlowButton'
import FlowHeading from '@/components/onboarding/flow/FlowHeading'
import DeleteDataSetting from './DeleteDataSetting'
import DirectorySetting from './DirectorySetting'
import EmailSetting from './EmailSetting'

export default function CitizenSettings() {
  const router = useRouter()
  const [deleted, setDeleted] = useState(false)

  if (deleted) {
    return (
      <div data-testid="profile-deleted">
        <FlowHeading title="Your profile data is deleted">
          You’re still a citizen. You can fill in your profile again any time.
        </FlowHeading>
        <FlowButton onClick={() => void router.push('/dashboard')}>Go to your dashboard</FlowButton>
      </div>
    )
  }

  return (
    <div data-testid="citizen-settings">
      <FlowHeading title="Settings" />
      <div className="space-y-3">
        <EmailSetting />
        <DirectorySetting />
        <DeleteDataSetting onDeleted={() => setDeleted(true)} />
      </div>
      <div className="pt-4 text-center">
        <FlowButton variant="quiet" onClick={() => void router.push('/citizen/edit')}>
          Edit your profile
        </FlowButton>
      </div>
    </div>
  )
}
