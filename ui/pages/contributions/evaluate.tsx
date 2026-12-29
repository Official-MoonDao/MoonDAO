import Link from 'next/link'
import { useRouter } from 'next/router'
import { useCallback, useState } from 'react'
import { EVALUATIONS_BEFORE_SUBMIT, SUBMIT_PATH } from '@/lib/contributions/evaluateFirst'
import ContributionMatchups, {
  type MatchupProgress,
} from '@/components/contribution/ContributionMatchups'
import styles from '@/components/contribution/Contributions.module.css'
import EvaluationMeter from '@/components/contribution/EvaluationMeter'
import DirectoryShell from '@/components/directory/DirectoryShell'
import home from '@/components/home/citizen/CitizenHome.module.css'
import WebsiteHead from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'

/** The step before a submission: how far along they are, and the way through. */
function ThenSubmit({ done }: { done: number }) {
  const total = EVALUATIONS_BEFORE_SUBMIT
  const ready = done >= total
  return (
    <div className={styles.actions}>
      <div className={styles.action}>
        <div>
          <h2>{ready ? 'Thank you. Your turn.' : `First, compare ${total} pairs`}</h2>
          <p>
            {ready
              ? `You compared ${total} pairs. Now tell us about your own work.`
              : `You've done ${done} of ${total}. Other Citizens will do the same for your work.`}
          </p>
          <EvaluationMeter done={done} total={total} />
        </div>
        <Link href={SUBMIT_PATH} className={ready ? home.button : home.ghost}>
          {ready ? 'Submit your work' : 'Skip for now'}
        </Link>
      </div>
    </div>
  )
}

export default function EvaluateContributionsPage() {
  const router = useRouter()
  const [progress, setProgress] = useState<MatchupProgress>({ sinceSubmission: null })
  const onProgress = useCallback((next: MatchupProgress) => setProgress(next), [])

  return (
    <>
      <WebsiteHead
        title="Compare Contributions"
        description="Compare Citizens' space work two at a time and pick the one that had more impact."
      />
      <DirectoryShell
        title="Compare work"
        intro="Your picks help share out the quarter's rewards. You see who did the work after you choose."
        details={
          <p className={styles.back}>
            <Link href="/contributions" className={home.link}>
              All contributions
            </Link>
          </p>
        }
        artwork="/assets/home-print/control-land.webp"
      >
        {router.query.next === 'submit' && <ThenSubmit done={progress.sinceSubmission ?? 0} />}
        <ContributionMatchups onProgress={onProgress} />
      </DirectoryShell>
      <NoticeFooter isFullwidth />
    </>
  )
}
