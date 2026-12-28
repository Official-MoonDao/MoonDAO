import styles from './ProjectSystemFlow.module.css'

type ProjectSystemFlowProps = {
  isSenateVote: boolean
  isMemberVote: boolean
  rewardVotingActive: boolean
}

type FundingStep = {
  id: string
  label: string
  subtitle: string
  live: boolean
  description: string
}

function getPhases({
  isSenateVote,
  isMemberVote,
  rewardVotingActive,
}: ProjectSystemFlowProps): FundingStep[] {
  return [
    {
      id: 'submit',
      label: 'Submit',
      subtitle: 'Proposal',
      live: !isSenateVote && !isMemberVote,
      description:
        'Anyone can send in a proposal with the problem, the plan, the team and the budget. You can change it until the Townhall.',
    },
    {
      id: 'present',
      label: 'Present',
      subtitle: 'Townhall',
      live: false,
      description: 'Each team gets 10 minutes at the quarterly Townhall, then answers questions.',
    },
    {
      id: 'senate',
      label: 'Senate',
      subtitle: 'Review',
      live: isSenateVote,
      description:
        'Senators approve or reject each proposal. It needs more than 66.6% in favor, with at least 70% of Senators voting.',
    },
    {
      id: 'member',
      label: 'Member',
      subtitle: 'Vote',
      live: isMemberVote,
      description:
        'Members split their votes across the approved proposals. The top three each get what they asked for, up to a quarter of the budget. You can’t vote for your own project.',
    },
    {
      id: 'build',
      label: 'Build',
      subtitle: 'Execute',
      live: false,
      description:
        'Teams do the work over the quarter, with weekly progress posts and Townhalls and a monthly update to the Senate. Missing them lowers the final reward.',
    },
    {
      id: 'retro',
      label: 'Retroactive',
      subtitle: 'Rewards',
      live: isMemberVote && rewardVotingActive,
      description:
        'Finished projects send in a final report. Citizens and voting members then decide how to share the rewards, based on impact.',
    },
  ]
}

export default function ProjectSystemFlow(props: ProjectSystemFlowProps) {
  const steps = getPhases(props)

  return (
    <ol className={styles.steps} aria-label="How a project is funded">
      {steps.map((step, index) => (
        <li key={step.id} className={styles.step} data-now={step.live || undefined}>
          <span className={styles.number} aria-hidden>
            {index + 1}
          </span>
          <div>
            <p className={styles.name}>
              {step.label}
              <span className={styles.subtitle}> · {step.subtitle}</span>
            </p>
            {step.live && (
              <p className={styles.now}>
                <span className={styles.nowDot} />
                Live now
              </p>
            )}
            <p className={styles.detail}>{step.description}</p>
          </div>
        </li>
      ))}
    </ol>
  )
}
