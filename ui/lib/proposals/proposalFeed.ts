import { PROJECT_PENDING } from '@/lib/nance/types'
import { getProposalStatus } from '@/lib/nance/useProposalStatus'
import { LockedTally, projectOutcome } from '@/lib/project/proposalText'

export type SnapshotProposal = {
  id: string
  title: string
  state: string // 'closed' | 'active' | 'pending'
  choices: string[]
  scores: number[]
  scores_total: number
  votes: number
  start: number
}

/** One line in the list of proposals. */
export type ProposalRow = {
  key: string
  title: string
  href: string
  /** Where it stands: "In member vote", "Yes 91%". */
  outcome: string
  open: boolean
  /** Anything else worth knowing: "MDP-271", "45 votes". */
  details: string[]
}

export type SenateVote = {
  approved?: boolean
  failed?: boolean
  votes?: number
  approvals?: number
}

export function onchainRow(
  project: { MDP: number; active: number; quarter?: number; year?: number },
  title: string,
  senate: SenateVote,
  tally?: LockedTally | null
): ProposalRow {
  const pending = Number(project.active) === PROJECT_PENDING
  const known = senate.approved !== undefined
  const status = getProposalStatus(
    project.active,
    Number(senate.approved ?? 0),
    Number(senate.failed ?? 0)
  )
  const outcome =
    pending && !known ? 'In progress' : projectOutcome(project.active, status, false, tally?.passed)
  return {
    key: `mdp-${project.MDP}`,
    title,
    href: `/project/${project.MDP}`,
    outcome,
    open: pending && outcome !== 'Not approved',
    details: [
      `MDP-${project.MDP}`,
      project.quarter && project.year ? `Q${project.quarter} ${project.year}` : '',
      // Abstentions are left out of the share, so say so when there were any.
      tally
        ? `${tally.forPctOfDecided.toFixed(1)}% for${
            tally.abstainVP ? ', not counting abstentions' : ''
          }`
        : '',
      senate.votes ? `Senate: ${senate.approvals ?? 0} of ${senate.votes} approved` : '',
    ].filter(Boolean),
  }
}

export function snapshotRow(proposal: SnapshotProposal): ProposalRow {
  const scores = proposal.scores ?? []
  const top = scores.indexOf(Math.max(...scores))
  const share = proposal.scores_total > 0 ? scores[top] / proposal.scores_total : 0
  const result =
    share > 0 && proposal.choices[top]
      ? `${proposal.choices[top]} ${Math.round(share * 100)}%`
      : 'No votes'
  const open = proposal.state === 'active'
  return {
    key: `snapshot-${proposal.id}`,
    title: proposal.title,
    href: `https://snapshot.box/#/s:tomoondao.eth/proposal/${proposal.id}`,
    outcome: open ? 'Open for votes' : proposal.state === 'pending' ? 'Not open yet' : result,
    open,
    details: [
      new Date(proposal.start * 1000).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      }),
      `${proposal.votes} ${proposal.votes === 1 ? 'vote' : 'votes'}`,
    ],
  }
}

/** Matches words in the title, and a proposal's number typed as 12, MDP12 or MDP-12. */
export function searchProposals(rows: ProposalRow[], search: string): ProposalRow[] {
  const query = search.trim().toLowerCase()
  if (!query) return rows
  const number = query.match(/^(?:mdp[\s-]*)?(\d+)$/)?.[1]
  const text = (row: ProposalRow) =>
    [row.title, ...row.details.filter((detail) => detail.startsWith('MDP-'))].join(' ')
  if (number) {
    const mdp = new RegExp(`\\bmdp[\\s-]*${number}\\b`, 'i')
    const numbered = rows.filter((row) => mdp.test(text(row)))
    // A bare number can also be a year or an amount in a title.
    if (numbered.length > 0 || query !== number) return numbered
  }
  return rows.filter((row) => text(row).toLowerCase().includes(query))
}
