import { MAX_BUDGET_USD, NEXT_QUARTER_BUDGET_USD } from 'const/config'
import type { NextStepKey } from '@/lib/dashboard/nextStep'
import { listNames } from '@/lib/dashboard/opportunities'
import type { ProposalPreview } from '@/lib/dashboard/types'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import d from './Dashboard.module.css'

const usd = (n: number) => `$${n.toLocaleString('en-US')}`

type NextStepProps = {
  step: NextStepKey
  openVotes: ProposalPreview[]
  pitchDeadline: string | null
  onDismissIntroduce: () => void
}

/** Pinned above the feed when something is running out. Sharing work has its own box. */
export default function NextStep({
  step,
  openVotes,
  pitchDeadline,
  onDismissIntroduce,
}: NextStepProps) {
  if (step === 'contribute') return null
  const content = {
    introduce: {
      title: 'Introduce yourself',
      detail: 'Add a short bio so other Citizens can get to know you.',
      href: '/citizen/edit',
      cta: 'Complete your profile',
    },
    vote: {
      title: 'Your vote is open',
      detail: `${listNames(openVotes)} ${
        openVotes.length === 1 ? 'is' : 'are'
      } asking MoonDAO for funding this quarter.`,
      href: '/projects',
      cta: 'Vote now',
    },
    pitch: {
      title: pitchDeadline ? `Pitch a project by ${pitchDeadline}` : 'Pitch a project',
      detail: `${usd(NEXT_QUARTER_BUDGET_USD)} is set aside this round, up to ${usd(
        MAX_BUDGET_USD
      )} each.`,
      href: '/proposals',
      cta: 'Start your pitch',
    },
  }[step]

  return (
    <section
      className={`${d.panel} ${d.pinned}`}
      data-testid="next-step"
      data-step={step}
      data-cta-location="dashboard-next-step"
    >
      <h2 className={d.postTitle}>{content.title}</h2>
      <p className={d.postBody}>{content.detail}</p>
      <div className={d.pinnedActions}>
        <CitizenButton href={content.href}>{content.cta}</CitizenButton>
        {step === 'introduce' && (
          <button type="button" onClick={onDismissIntroduce} className={d.quiet}>
            Not now
          </button>
        )}
      </div>
    </section>
  )
}
