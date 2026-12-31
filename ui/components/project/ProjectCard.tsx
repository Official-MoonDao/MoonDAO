import { trimActionsFromBody } from '@nance/nance-sdk'
import CitizenABI from 'const/abis/Citizen.json'
import { CITIZEN_ADDRESSES } from 'const/config'
import { getProposalVideoUrl } from 'const/proposalVideos'
import Link from 'next/link'
import { useContext, useId, useMemo, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { decodeHtmlEntities } from '@/lib/google/docsTitle'
import { PROJECT_ACTIVE, PROJECT_PENDING } from '@/lib/nance/types'
import useProposalJSON from '@/lib/nance/useProposalJSON'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { getProjectDisplayName } from '@/lib/project/getProjectDisplayName'
import { budgetLabel, projectSummary, projectTitle } from '@/lib/project/projectListing'
import type { Project } from '@/lib/project/useProjectData'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { useOnceVisible } from '@/lib/utils/hooks/useOnceVisible'
import { normalizeJsonString } from '@/lib/utils/rewards'
import { useActiveAccount } from '@/lib/wallet/hooks'
import AuthorCitizenLink from '@/components/project/AuthorCitizenLink'
import { SenateVoteButtons } from '@/components/project/SenateVote'
import NumberStepper from '../layout/NumberStepper'
import list from './ProjectList.module.css'
import styles from './ProjectVote.module.css'

/** The proposal without its first heading, which repeats the title above it. */
const proposalBody = (body: string) =>
  trimActionsFromBody(body.replace(/^\s*#\s+[^\n]*\n?/, '').trim())

function ProposalText({ body }: { body: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        // Below the row's own title, which is an h3.
        h1: ({ node, ...props }) => <h4 {...props} />,
        h2: ({ node, ...props }) => <h4 {...props} />,
        h3: ({ node, ...props }) => <h5 {...props} />,
        h4: ({ node, ...props }) => <h5 {...props} />,
        h5: ({ node, ...props }) => <h5 {...props} />,
        h6: ({ node, ...props }) => <h5 {...props} />,
        a: ({ node, ...props }) => <a target="_blank" rel="noopener noreferrer" {...props} />,
        // Focusable, so a keyboard can scroll it.
        table: ({ node, ...props }) => (
          <div className={styles.scroll} role="group" aria-label="Table" tabIndex={0}>
            <table {...props} />
          </div>
        ),
      }}
    >
      {proposalBody(body)}
    </ReactMarkdown>
  )
}

type ProjectCardProps = {
  project: Project
  /** Members are sharing out their votes between these projects. */
  distribute?: boolean
  /** The connected wallet's shares. Left out when it has no voting power. */
  distribution?: Record<string, number>
  handleDistributionChange?: (projectId: string, value: number) => void
  /** The connected wallet wears this project's manager or member hat, so it can't vote for it. */
  isProjectTeamMember?: boolean
  isSenateVote: boolean
  /** The tab already says what state its projects are in. */
  hideStatus?: boolean
}

/** A project that is up for a vote. `ProjectList` shows the ones to read about. */
export default function ProjectCard({
  project,
  distribute = false,
  distribution,
  handleDistributionChange,
  isProjectTeamMember,
  isSenateVote,
  hideStatus = false,
}: ProjectCardProps) {
  const address = useActiveAccount()?.address
  const { authenticated } = usePrivyAccount()
  const { selectedChain } = useContext(ChainContextV5)
  const citizenContract = useContract({
    address: CITIZEN_ADDRESSES[getChainSlug(selectedChain)],
    abi: CitizenABI as any,
    chain: selectedChain,
  })

  const [open, setOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const bodyId = useId()

  // The proposal is only fetched for rows near the screen, so a long list doesn't load them all
  // at once. While voting, every row needs it: it says who the author is, and they can't vote.
  const row = useRef<HTMLLIElement>(null)
  const isVisible = useOnceVisible(row, { rootMargin: '300px 0px' })
  const voting = distribute || isSenateVote
  const proposal = useProposalJSON(project, { enabled: isVisible || voting })

  const authorAddress: string | undefined = proposal?.authorAddress
  const isAuthor = Boolean(
    authorAddress && address && authorAddress.toLowerCase() === address.toLowerCase()
  )
  const authorName = decodeHtmlEntities(
    proposal?.body?.match(/^Author:\s*(.+)$/m)?.[1]?.trim() ?? ''
  )

  // Only people the final report pays count as contributors, as in the tally itself
  // (`zeroOutDistributionForContributors` in lib/utils/rewards.ts).
  const contributed = useMemo(() => {
    if (!address || !authenticated || !project.rewardDistribution) return false
    try {
      const paid: Record<string, number> = normalizeJsonString(project.rewardDistribution)
      return Object.keys(paid).some((wallet) => wallet.toLowerCase() === address.toLowerCase())
    } catch (error) {
      console.error('Error parsing rewardDistribution:', error)
      return false
    }
  }, [address, authenticated, project.rewardDistribution])

  const title = projectTitle(getProjectDisplayName(project, proposal))
  const summary = projectSummary(project.description)
  const pending = Number(project.active) === PROJECT_PENDING
  const reportUrl = project.finalReportIPFS ? `/project/${project.MDP}` : project.finalReportLink
  const videoUrl = getProposalVideoUrl(project.MDP)
  const senateVotes = isSenateVote && Boolean(project.MDP) && pending
  // Someone voting reads the proposal here, so they keep their place and their shares.
  const canRead = Boolean(proposal?.body) && (senateVotes || (distribute && !!distribution))

  // Nothing until the proposal arrives: "not listed" would be a guess.
  const status = proposal?.nonProjectProposal
    ? 'Governance proposal'
    : pending
    ? proposal && budgetLabel(proposal.usdBudget)
    : Number(project.active) === PROJECT_ACTIVE
    ? 'Active'
    : 'Inactive'

  const own = isAuthor
    ? 'You wrote this one'
    : isProjectTeamMember
    ? "You're on this team"
    : contributed
    ? 'You worked on this'
    : null

  const close = () => {
    setOpen(false)
    toggle.current?.focus()
  }

  return (
    <li ref={row} className={list.row} data-plain={canRead || undefined}>
      <h3 className={list.title}>
        <Link href={`/project/${project.MDP}`}>{title}</Link>
      </h3>
      <div className={styles.about}>
        <span data-testid="project-mdp-number">MDP-{project.MDP}</span>
        {authorAddress && (
          <div data-testid="project-author">
            <AuthorCitizenLink
              authorAddress={authorAddress}
              citizenContract={citizenContract}
              authorName={authorName}
              compact
            />
          </div>
        )}
        {!hideStatus && status && <b>{status}</b>}
      </div>
      {summary && !open && <p className={list.about}>{summary}</p>}
      {(canRead || reportUrl || videoUrl) && (
        <div className={list.links}>
          {canRead && (
            <button
              ref={toggle}
              type="button"
              className={styles.read}
              aria-expanded={open}
              aria-controls={bodyId}
              onClick={() => setOpen(!open)}
            >
              {open ? 'Close the proposal' : 'Read the proposal'}
            </button>
          )}
          {reportUrl && (
            <a
              href={reportUrl}
              {...(!project.finalReportIPFS && { target: '_blank', rel: 'noopener noreferrer' })}
            >
              Final report
            </a>
          )}
          {videoUrl && (
            <a href={videoUrl} target="_blank" rel="noopener noreferrer">
              Watch presentation
            </a>
          )}
        </div>
      )}
      {canRead && (
        <div id={bodyId} hidden={!open} className={styles.wide}>
          {open && (
            <>
              <div className={styles.proposal}>
                <ProposalText body={proposal.body} />
              </div>
              <button type="button" className={styles.read} onClick={close}>
                Close the proposal
              </button>
            </>
          )}
        </div>
      )}
      {senateVotes && (
        <div className={styles.side}>
          <SenateVoteButtons mdp={project.MDP} />
        </div>
      )}
      {!isSenateVote && distribute && (own || distribution) && (
        <div className={styles.side}>
          {own ? (
            <p className={styles.own}>{own}</p>
          ) : (
            <NumberStepper
              number={distribution?.[project.id] || 0}
              setNumber={(value) => handleDistributionChange?.(String(project.id), value)}
              step={1}
              min={0}
              max={100}
              label={`Your share for ${title}, in percent`}
            />
          )}
        </div>
      )}
    </li>
  )
}
