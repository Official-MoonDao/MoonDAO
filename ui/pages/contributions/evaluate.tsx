import Link from 'next/link'
import { useRouter } from 'next/router'
import { useCallback, useState } from 'react'
import { EVALUATIONS_BEFORE_SUBMIT, SUBMIT_PATH } from '@/lib/contributions/evaluateFirst'
import ContributionMatchups, {
  type MatchupProgress,
} from '@/components/contribution/ContributionMatchups'
import Container from '@/components/layout/Container'
import ContentLayout from '@/components/layout/ContentLayout'
import WebsiteHead from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'

/** The step before a submission: how far along they are, and the way through. */
function ThenSubmit({ done }: { done: number }) {
  const total = EVALUATIONS_BEFORE_SUBMIT
  const shown = Math.min(done, total)
  const ready = done >= total
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-blue-500/25 bg-blue-500/10 px-5 py-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-white">
          {ready
            ? 'Thank you. Your turn.'
            : `Before you submit, evaluate ${total} of your peers' contributions`}
        </p>
        <div
          className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"
          role="progressbar"
          aria-label="Evaluations done"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={shown}
        >
          <div
            className="h-full rounded-full bg-blue-400 transition-all"
            style={{ width: `${(shown / total) * 100}%` }}
          />
        </div>
        <p className="mt-1 text-xs tabular-nums text-white/50">
          {shown} of {total}
        </p>
      </div>
      <Link
        href={SUBMIT_PATH}
        className={
          ready
            ? 'flex-shrink-0 rounded-xl bg-blue-500 px-5 py-3 text-center text-sm font-semibold text-white hover:bg-blue-400'
            : 'flex-shrink-0 text-center text-sm text-white/60 underline underline-offset-4 hover:text-white'
        }
      >
        {ready ? 'Continue to your submission' : 'Skip for now'}
      </Link>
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
        title="Evaluate Your Peers"
        description="Compare Citizen contributions two at a time and pick the one that had more impact."
      />
      <section className="mt-5 flex w-full animate-fadeIn flex-col items-start justify-start">
        <Container>
          <ContentLayout
            header="Evaluate Your Peers"
            description={
              <p className="text-sm md:text-base text-white/60">
                Pick the contribution that had more impact. Your picks help decide how the
                quarter&apos;s rewards are shared. Authors stay hidden until you choose.
              </p>
            }
            back={
              <Link
                href="/contributions"
                className="text-sm text-white/60 hover:text-white transition-colors"
              >
                ← Citizen Contributions
              </Link>
            }
            preFooter={<NoticeFooter />}
          >
            <div className="flex flex-col gap-6">
              {router.query.next === 'submit' && (
                <ThenSubmit done={progress.sinceSubmission ?? 0} />
              )}
              <ContributionMatchups onProgress={onProgress} />
            </div>
          </ContentLayout>
        </Container>
      </section>
    </>
  )
}
