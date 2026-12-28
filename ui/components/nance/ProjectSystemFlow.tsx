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
        'Anyone can submit a project proposal through the proposal portal. Each proposal lays out the problem, the solution, the team, and a requested budget. A winner receives min(their ask, ¼ of the quarterly pot). Proposals can be edited at any time leading up to the Townhall.',
    },
    {
      id: 'present',
      label: 'Present',
      subtitle: 'Townhall',
      live: false,
      description:
        "At the quarterly Townhall, every proposal gets a chance to pitch to the community. Each project has 10 minutes to walk through the problem they're solving, their proposed solution, the team, and the budget, followed by Q&A from the community.",
    },
    {
      id: 'senate',
      label: 'Senate',
      subtitle: 'Review',
      live: isSenateVote,
      description:
        'After the Townhall, the Senate votes to approve or reject each proposal under the rules in the Constitution. Each Senator has one vote. Approval requires a super-majority (more than 66.6%) of Senate votes in favor, with a quorum of at least 70% of all Senators participating. Only proposals that pass the Senate advance to the Member Vote.',
    },
    {
      id: 'member',
      label: 'Member',
      subtitle: 'Vote',
      live: isMemberVote,
      description:
        'Once the Senate has approved proposals, voting members distribute their voting power across the approved proposals as percentages. The top three by voting power are funded at min(ask, ¼ of the pot). If fewer than three Senate-passed proposals are considered, all of them are funded. Project authors, managers and members cannot vote on their own project.',
    },
    {
      id: 'build',
      label: 'Build',
      subtitle: 'Execute',
      live: false,
      description:
        "Funded teams execute the project over the quarter, with budgets paid through the project's multisig. Leads give monthly written updates to the Senate and attend weekly Townhalls; Contributors post weekly progress in the #wdygdtw Discord channel. Missed updates and townhalls reduce retroactive rewards.",
    },
    {
      id: 'retro',
      label: 'Retroactive',
      subtitle: 'Rewards',
      live: isMemberVote && rewardVotingActive,
      description:
        'At the end of the quarter, each completed project submits a Final Report with its contributor split. Citizens and Voting Members then allocate their voting power across the projects to determine retroactive financial rewards and voting power based on impact.',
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
