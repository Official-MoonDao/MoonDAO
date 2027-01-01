import { useRouter } from 'next/router'
import { useContext, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { isOffchainCitizen } from '@/lib/citizen/privateProfile/client'
import flow from '@/components/onboarding/flow/Flow.module.css'
import FlowButton from '@/components/onboarding/flow/FlowButton'
import FlowHeading from '@/components/onboarding/flow/FlowHeading'
import DeleteDataSetting from './DeleteDataSetting'
import DirectorySetting from './DirectorySetting'
import EmailSetting from './EmailSetting'
import PrivateSettings from './PrivateSettings'
import styles from './Settings.module.css'

export default function CitizenSettings() {
  const router = useRouter()
  const { citizen } = useContext(CitizenContext)
  const [deleted, setDeleted] = useState(false)

  if (deleted) {
    return (
      <div data-testid="profile-deleted" className={flow.step}>
        <FlowHeading title="Your profile data is deleted">
          You’re still a citizen. You can fill in your profile again any time.
        </FlowHeading>
        <FlowButton onClick={() => void router.push('/dashboard')}>Go to your dashboard</FlowButton>
      </div>
    )
  }

  return (
    <div data-testid="citizen-settings" className={flow.wideStep}>
      <FlowHeading title="Settings" />
      {isOffchainCitizen(citizen) ? (
        <PrivateSettings />
      ) : (
        <div className={styles.rows}>
          <EmailSetting />
          <DirectorySetting />
          <DeleteDataSetting onDeleted={() => setDeleted(true)} />
        </div>
      )}
      <div className="pt-5">
        <FlowButton variant="quiet" onClick={() => void router.push('/citizen/edit')}>
          Edit your profile
        </FlowButton>
      </div>
    </div>
  )
}
