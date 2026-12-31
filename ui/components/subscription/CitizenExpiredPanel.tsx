import { useContext } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { formatCitizenshipExpiryDate } from '@/lib/citizen/citizenSubscription'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './Renewal.module.css'

type CitizenExpiredPanelProps = {
  feature?: string
}

/**
 * Placeholder shown in place of a citizen-gated feature when the viewer's
 * citizenship has lapsed. The renewal dialog itself lives in Layout; this just
 * explains the empty page and offers a way back to it once dismissed.
 */
export default function CitizenExpiredPanel({
  feature = 'This feature',
}: CitizenExpiredPanelProps) {
  const { subscriptionExpiresAt, openRenewalModal } = useContext(CitizenContext)

  const ended = subscriptionExpiresAt ? formatCitizenshipExpiryDate(subscriptionExpiresAt) : null
  const name = feature.charAt(0).toLowerCase() + feature.slice(1)

  return (
    <div data-testid="citizen-expired-panel" className={styles.panel}>
      <h1 className={home.heading}>Your citizenship has expired</h1>
      <p className={styles.text}>
        {ended ? `It ended on ${ended}. ` : ''}Extend it to use {name} again.
      </p>
      <button
        type="button"
        data-testid="open-renewal-modal-button"
        onClick={openRenewalModal}
        className={home.button}
      >
        Extend citizenship
      </button>
    </div>
  )
}
