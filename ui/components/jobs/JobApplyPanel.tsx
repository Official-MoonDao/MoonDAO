import { applyHref } from '@/lib/jobs/applyLink'
import CitizenButton, { Arrow } from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import styles from './JobPage.module.css'

type JobApplyPanelProps = {
  applyUrl?: string
  canApply: boolean
  /** Still finding out whether this is a Citizen, or how to apply. */
  loading?: boolean
  /** How to apply couldn't be read, as opposed to not being given. */
  failed?: boolean
  closed?: boolean
}

/** The one thing to do on a role's page. */
export default function JobApplyPanel({
  applyUrl,
  canApply,
  loading = false,
  failed = false,
  closed = false,
}: JobApplyPanelProps) {
  if (closed) return <p className={styles.note}>Applications have closed.</p>
  if (loading) return <div className={styles.waiting} aria-hidden="true" />

  if (!canApply) {
    return (
      <div id="job-apply-citizen-upsell" className={styles.apply} data-cta-location="job">
        <CitizenButton href="/join">Become a Citizen to apply</CitizenButton>
        <p className={styles.note}>How to apply is shown to Citizens.</p>
      </div>
    )
  }

  const href = applyHref(applyUrl)
  if (href) {
    return (
      <a
        id="job-apply-button"
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={home.button}
      >
        <span>Apply now</span>
        <Arrow className={home.buttonArrow} />
      </a>
    )
  }
  return (
    <p className={styles.note}>
      {failed
        ? "How to apply didn't load. Refresh the page to try again."
        : applyUrl?.trim() || 'The team gave no way to apply. Contact them directly.'}
    </p>
  )
}
