import Link from 'next/link'
import type { ProposalAIReviewResult } from '@/lib/proposals/aiReview'
import SiteDialog from '../layout/SiteDialog'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './ProposalForm.module.css'

const IDEATION_CHANNEL = 'https://discord.com/channels/914720248140279868/1027658256706961509'

type ProposalSubmissionCTAProps = {
  aiReview?: ProposalAIReviewResult
  /** Closing it takes the author to their proposal. */
  onClose: () => void
}

/** Shown once a new proposal is in: what its author does next. */
export default function ProposalSubmissionCTA({ aiReview, onClose }: ProposalSubmissionCTAProps) {
  return (
    <SiteDialog id="proposal-sent" title="Your proposal is in" onClose={onClose}>
      <p>Everyone can read it now. Here&apos;s what to do next.</p>
      <ol className={styles.next}>
        <li>
          <h3>Present it at Town Hall</h3>
          <p>
            Someone from your team has to be there. Take three to five minutes, and leave time for
            questions.{' '}
            <Link href="/townhall" target="_blank">
              See when the next one is
            </Link>
          </p>
        </li>
        <li>
          <h3>Share it in Discord</h3>
          <p>
            Post it in the ideation channel and answer questions there.{' '}
            <a href={IDEATION_CHANNEL} target="_blank" rel="noopener noreferrer">
              Open the channel
            </a>
          </p>
        </li>
        {!!aiReview?.topIssues.length && (
          <li>
            <h3>Fixes the AI check suggested</h3>
            <ul className={styles.points}>
              {aiReview.topIssues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          </li>
        )}
      </ol>
      <button type="button" className={home.button} onClick={onClose}>
        See your proposal
      </button>
    </SiteDialog>
  )
}
