/**
 * Discord notification for proposal votes.
 *
 * Two flavors, distinguished by the `kind` field in the request body:
 *   - 'senate': a single-proposal Senate vote (NonProjectProposal contract).
 *               Payload: { proposalName, proposalMDP, isEdit }
 *   - 'member': a quarterly Member Vote across many proposals (Proposals contract).
 *               Payload: { quarter, year, proposalCount, isEdit }
 */
import {
  DEFAULT_CHAIN_V5,
  DEPLOYED_ORIGIN,
  NON_PROJECT_PROPOSAL_ADDRESSES,
  PROPOSALS_ADDRESSES,
} from 'const/config'
import { authMiddleware } from 'middleware/authMiddleware'
import withMiddleware from 'middleware/withMiddleware'
import {
  acrossLabel,
  createTxNotificationHandler,
  quarterLabel,
} from '@/lib/notifications/txNotificationRoute'
import { getChainSlug } from '@/lib/thirdweb/chain'

const chain = DEFAULT_CHAIN_V5
const chainSlug = getChainSlug(chain)

function parseMDP(raw: unknown): number | null {
  const mdp =
    typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN
  return Number.isFinite(mdp) ? mdp : null
}

function senateContent(data: any, voterDisplay: string): string {
  const name = typeof data.proposalName === 'string' ? data.proposalName.trim() : ''
  const mdp = parseMDP(data.proposalMDP)
  const label = [mdp != null && `MDP-${mdp}`, name].filter(Boolean).join(': ') || 'a proposal'
  const verb = data.isEdit ? 'updated their vote on' : 'voted on'
  const content = `## 🗳️ **${voterDisplay}** ${verb} **${label}**`
  // Link to /project/<MDP>, where people vote. /proposal/<MDP> is a read-only legacy page.
  return mdp != null
    ? `${content}\n\n[View proposal →](${DEPLOYED_ORIGIN}/project/${mdp})`
    : content
}

function memberContent(data: any, voterDisplay: string): string {
  const verb = data.isEdit ? 'updated their member vote' : 'submitted a member vote'
  const across = acrossLabel(data.proposalCount, 'proposal')
  return (
    `## 🗳️ **${voterDisplay}** ${verb}${quarterLabel(data)}${across}` +
    `\n\n[View proposals →](${DEPLOYED_ORIGIN}/projects)`
  )
}

const handler = createTxNotificationHandler({
  chain,
  label: 'vote',
  validate: ({ kind }) =>
    kind === 'senate' || kind === 'member'
      ? null
      : "Invalid 'kind' (expected 'senate' or 'member')",
  // Each `kind` has exactly one valid destination contract.
  expectedContract: ({ kind }) =>
    (kind === 'senate' ? NON_PROJECT_PROPOSAL_ADDRESSES : PROPOSALS_ADDRESSES)[chainSlug],
  wrongContractMessage: 'Transaction is not to the expected contract for this vote',
  buildMessage: ({ data, voterDisplay, voterCitizen }) => ({
    content: (data.kind === 'senate' ? senateContent : memberContent)(data, voterDisplay),
    picturedCitizens: [voterCitizen],
  }),
})

export default withMiddleware(handler, authMiddleware)
