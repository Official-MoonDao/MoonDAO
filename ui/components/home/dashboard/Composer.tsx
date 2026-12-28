import { PROJECT_CYCLE } from 'const/config'
import Link from 'next/link'
import {
  EVALUATE_THEN_SUBMIT_PATH,
  shouldEvaluateFirst,
  SUBMIT_PATH,
} from '@/lib/contributions/evaluateFirst'
import { communityRewardPool } from '@/lib/contributions/rewardPool'
import { useEvaluationProgress } from '@/lib/contributions/useEvaluationProgress'
import { quarterCloses } from '@/lib/dashboard/nextStep'
import type { Face } from '@/lib/dashboard/types'
import Avatar from './Avatar'
import d from './Dashboard.module.css'

function poolLine(cycleId: number | null): string {
  const pool = cycleId == null ? null : communityRewardPool(cycleId, PROJECT_CYCLE)
  if (!pool) return 'Citizens share a reward pool every quarter.'
  const mooney = `${Number(pool.mooney.toPrecision(2)).toLocaleString('en-US')} vMOONEY`
  const amount = pool.usd == null ? mooney : `$${pool.usd.toLocaleString('en-US')} and ${mooney}`
  const closes = quarterCloses(cycleId, Date.now())
  return `Citizens share ${amount} this quarter.${closes ? ` It closes ${closes}.` : ''}`
}

/** Opens the contribution form, by way of evaluating peers when that comes first. */
export default function Composer({
  me,
  address,
  contributionCycle,
}: {
  me: Face
  address?: string
  contributionCycle: number | null
}) {
  const progress = useEvaluationProgress(address ? address.toLowerCase() : null)
  return (
    <section className={d.panel} data-cta-location="dashboard-composer">
      <Link
        href={shouldEvaluateFirst(progress) ? EVALUATE_THEN_SUBMIT_PATH : SUBMIT_PATH}
        className={d.composer}
        data-testid="dashboard-composer"
      >
        <Avatar face={me} />
        <span className={d.ask}>What did you do for space?</span>
        <span className={d.share}>Share</span>
      </Link>
      <p className={d.pool}>{poolLine(contributionCycle)}</p>
    </section>
  )
}
