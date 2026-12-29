import {
  ANNOUNCE_PROJECT_BUDGET,
  MAX_BUDGET_USD,
  NEXT_QUARTER_BUDGET_USD,
  PROJECT_CYCLE,
} from 'const/config'
import type { ProjectCyclePhase } from 'const/config'
import { type ReactNode } from 'react'
import { daysUntilDate, getSubmissionCycleInfo, getSubmissionWindowClose } from '@/lib/utils/dates'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './ProjectSystem.module.css'

type ProposalCycleStatsProps = {
  phase: ProjectCyclePhase
  /** The window for new proposals has shut and the Senate hasn't started. */
  submissionsClosed: boolean
}

const usdc = (amount: number) => (
  <>
    ${amount.toLocaleString('en-US')} <span>in USDC</span>
  </>
)

/** Dates and money for the round a new proposal would join. */
export default function ProposalCycleStats({ phase, submissionsClosed }: ProposalCycleStatsProps) {
  const { quarterLabel, deadlineFormatted } = getSubmissionCycleInfo(phase)
  // Once the Senate starts voting, new proposals join the next round. Its later dates and budget
  // aren't set yet.
  const isNextRound = phase === 'senate' || phase === 'member'
  const daysLeft = isNextRound ? 0 : daysUntilDate(getSubmissionWindowClose())

  const facts: [string, ReactNode][] = [
    [
      submissionsClosed ? 'Proposals closed' : 'Send your proposal by',
      <>
        {deadlineFormatted}
        {!submissionsClosed && daysLeft > 0 && (
          <span className={styles.left} suppressHydrationWarning>
            {daysLeft === 1 ? '1 day left' : `${daysLeft} days left`}
          </span>
        )}
      </>,
    ],
  ]
  if (!isNextRound) {
    facts.push(
      ['Last day for changes', PROJECT_CYCLE.editingDeadline],
      ['Senate vote starts', PROJECT_CYCLE.votingDate]
    )
    if (ANNOUNCE_PROJECT_BUDGET)
      facts.push(
        ['Money for this round', usdc(NEXT_QUARTER_BUDGET_USD)],
        ['Most for one project', usdc(MAX_BUDGET_USD)]
      )
  }

  return (
    <div>
      <h2 className={`${home.title} ${styles.statsTitle}`}>{quarterLabel} round</h2>
      {isNextRound && (
        <p className={styles.closed}>
          Voting is under way for {`Q${PROJECT_CYCLE.quarter} ${PROJECT_CYCLE.year}`}. A proposal
          you send now joins the next round.
        </p>
      )}
      {submissionsClosed && (
        <p className={styles.closed}>
          You can still change a proposal you already sent. New ones open again when the Senate
          starts voting.
        </p>
      )}
      <dl className={styles.facts}>
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
