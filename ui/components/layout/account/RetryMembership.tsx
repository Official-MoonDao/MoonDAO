import { useContext, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import styles from '../SiteNav.module.css'

/** Offers another try when the site couldn't read whether this person is a Citizen. */
export default function RetryMembership({
  short = false,
  className,
}: {
  short?: boolean
  className?: string
}) {
  const { lookupFailed, retryLookup } = useContext(CitizenContext)
  const [retrying, setRetrying] = useState(false)

  if (!lookupFailed || !retryLookup) return null

  const retry = async () => {
    setRetrying(true)
    try {
      await retryLookup()
    } catch {
      // The provider keeps the failed state, so this button stays.
    } finally {
      setRetrying(false)
    }
  }

  const button = (
    <button
      type="button"
      className={styles.retry}
      aria-label={short ? "Your membership didn't load. Try again" : undefined}
      disabled={retrying}
      onClick={retry}
    >
      {retrying ? 'Checking…' : short ? 'Retry' : 'Try again'}
    </button>
  )

  if (short) return button
  return (
    <div className={className}>
      <p>Your membership didn&apos;t load.</p>
      {button}
    </div>
  )
}
