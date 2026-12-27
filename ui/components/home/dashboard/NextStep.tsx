import { MAX_BUDGET_USD, NEXT_QUARTER_BUDGET_USD, PROJECT_CYCLE } from 'const/config'
import { EVALUATE_PATH } from '@/lib/contributions/evaluateFirst'
import { communityRewardPool } from '@/lib/contributions/rewardPool'
import { quarterCloses, type NextStepKey } from '@/lib/dashboard/nextStep'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import styles from '@/components/home/citizen/CitizenHome.module.css'
import d from './Dashboard.module.css'

const usd = (n: number) => `$${n.toLocaleString('en-US')}`

function contributeDetail(cycleId: number | null): string {
  const pool = cycleId == null ? null : communityRewardPool(cycleId, PROJECT_CYCLE)
  if (!pool) return 'Citizens share a reward pool every quarter.'
  const mooney = `${Number(pool.mooney.toPrecision(2)).toLocaleString('en-US')} vMOONEY`
  const amount = pool.usd == null ? mooney : `${usd(pool.usd)} and ${mooney}`
  const closes = quarterCloses(cycleId, Date.now())
  return `Citizens share ${amount} this quarter.${closes ? ` It closes ${closes}.` : ''}`
}

type NextStepProps = {
  step: NextStepKey
  openVotes: number
  pitchDeadline: string | null
  contributionCycle: number | null
  onDismissIntroduce: () => void
}

/** The one thing worth doing next. */
export default function NextStep({
  step,
  openVotes,
  pitchDeadline,
  contributionCycle,
  onDismissIntroduce,
}: NextStepProps) {
  const content = {
    introduce: {
      title: 'Introduce yourself.',
      detail: 'Add a short bio and where to find you, so other Citizens can get to know you.',
      href: '/citizen/edit',
      cta: 'Complete your profile',
    },
    vote: {
      title: 'Your vote is open.',
      detail: `Help decide which of ${openVotes} ${
        openVotes === 1 ? 'proposal' : 'proposals'
      } MoonDAO funds this quarter.`,
      href: '/projects',
      cta: 'Vote now',
    },
    pitch: {
      title: pitchDeadline ? `Pitch a project by ${pitchDeadline}.` : 'Pitch a project.',
      detail: `${usd(NEXT_QUARTER_BUDGET_USD)} is set aside this round, up to ${usd(
        MAX_BUDGET_USD
      )} each.`,
      href: '/proposals',
      cta: 'Start your pitch',
    },
    contribute: {
      title: 'Get rewarded for your space work.',
      detail: contributeDetail(contributionCycle),
      href: '/contributions',
      cta: 'Submit your work',
    },
  }[step]

  return (
    <section data-testid="next-step" data-step={step} data-cta-location="dashboard-next-step">
      <h2 className={`${styles.heading} ${d.nextTitle}`}>{content.title}</h2>
      <p className={`${styles.lead} ${d.nextDetail}`}>{content.detail}</p>
      <div className={d.nextActions}>
        <CitizenButton href={content.href}>{content.cta}</CitizenButton>
        {step === 'introduce' && (
          <button type="button" onClick={onDismissIntroduce} className={d.quiet}>
            Not now
          </button>
        )}
        {step === 'contribute' && (
          <CitizenButton href={EVALUATE_PATH} variant="link">
            Evaluate your peers
          </CitizenButton>
        )}
      </div>
    </section>
  )
}
