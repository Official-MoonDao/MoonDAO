import Safe from '@safe-global/protocol-kit'
import CitizenABI from 'const/abis/Citizen.json'
import HatsABI from 'const/abis/Hats.json'
import ProjectABI from 'const/abis/Project.json'
import ProposalsABI from 'const/abis/Proposals.json'
import {
  CITIZEN_ADDRESSES,
  DEFAULT_CHAIN_V5,
  HATS_ADDRESS,
  PROJECT_ADDRESSES,
  PROPOSALS_ADDRESSES,
  NON_PROJECT_PROPOSAL_TABLE_NAMES,
  JOBS_TABLE_NAMES,
  MARKETPLACE_TABLE_NAMES,
  PROJECT_TABLE_NAMES,
} from 'const/config'
import { GetServerSideProps } from 'next'
import { useRouter } from 'next/router'
import { useContext, useEffect, useState } from 'react'
import { getContract, readContract } from 'thirdweb'
import { getRpcUrlForChain } from 'thirdweb/chains'
import { useActiveAccount } from 'thirdweb/react'
import { useSubHats } from '@/lib/hats/useSubHats'
import { PROJECT_ACTIVE, PROJECT_PENDING, PROJECT_VOTE_FAILED } from '@/lib/nance/types'
import { getProposalStatus } from '@/lib/nance/useProposalStatus'
import { getProjectDisplayName } from '@/lib/project/getProjectDisplayName'
import { isBlockedProject } from '@/lib/project/isBlockedProject'
import { toProjectOwnerId } from '@/lib/project/projectOwnerId'
import {
  lockedTally,
  projectOutcome,
  proposalField,
  proposalText,
  webLink,
} from '@/lib/project/proposalText'
import useProjectData, { Project } from '@/lib/project/useProjectData'
import { computeMemberProposalTally } from '@/lib/proposals/computeMemberProposalTally'
import { isProposalAuthor } from '@/lib/proposals/isProposalAuthor'
import {
  getMemberProposalVMooneySnapshot,
  resolveSnapshotMemberProposalVotes,
  resolveSnapshotVMooney,
  snapshotHasDistributions,
} from '@/lib/proposals/vMooneySnapshots'
import useSafe from '@/lib/safe/useSafe'
import queryTable from '@/lib/tableland/queryTable'
import { DistributionVote } from '@/lib/tableland/types'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { serverClient } from '@/lib/thirdweb/serverClient'
import { fetchTotalVMOONEYs, fetchTotalVMOONEYsAtBlocks } from '@/lib/tokens/hooks/useTotalVMOONEY'
import { isFetchableUrl } from '@/lib/utils/links'
import DirectoryShell from '@/components/directory/DirectoryShell'
import home from '@/components/home/citizen/CitizenHome.module.css'
import Container from '@/components/layout/Container'
import Head from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import MarkdownWithTOC from '@/components/nance/MarkdownWithTOC'
import ProposalEditSection from '@/components/nance/ProposalEditSection'
import VotingResults from '@/components/nance/VotingResults'
import AuthorCitizenLink from '@/components/project/AuthorCitizenLink'
import CloseAndTallyButton from '@/components/project/CloseAndTallyButton'
import MemberVoteSidebar from '@/components/project/MemberVoteSidebar'
import ProjectJobsAndMarketplace from '@/components/project/ProjectJobsAndMarketplace'
import styles from '@/components/project/ProjectPage.module.css'
import SenateVote from '@/components/project/SenateVote'
import SenateVoteSidebar from '@/components/project/SenateVoteSidebar'
import WriteVoteSnapshotButton from '@/components/project/WriteVoteSnapshotButton'
import TeamManageMembers from '@/components/subscription/TeamManageMembers'
import TeamMembers from '@/components/subscription/TeamMembers'
import TeamTreasury from '@/components/subscription/TeamTreasury'

// Small inline tag that names the provenance of the rendered Member
// Vote tally. Two states matter: 'snapshot' (numbers locked in
// `MEMBER_PROPOSAL_VMOONEY_SNAPSHOTS`, audit-stable forever) vs 'live'
// (live vMOONEY query during the active voting window — drifts post-
// close because `balanceOf(addr, _t)` extrapolation is not truly
// historical). When a snapshot is `historical` we also surface the
// per-chain block-at-close so an external auditor can re-derive the
// numbers via any explorer.
function TallyProvenanceTag({
  meta,
}: {
  meta?: {
    source: 'snapshot' | 'live'
    voteCloseTimestamp: number
    method?: 'historical' | 'projected'
    blockAtClose?: Record<string, number>
  } | null
}) {
  if (!meta) return null
  const closeIso = meta.voteCloseTimestamp
    ? new Date(meta.voteCloseTimestamp * 1000).toISOString().slice(0, 10)
    : null
  if (meta.source === 'snapshot') {
    const arbBlock = meta.blockAtClose?.arbitrum
    const detail =
      meta.method === 'historical' && arbBlock
        ? `block #${arbBlock} on Arbitrum`
        : meta.method === 'projected'
        ? 'projected at close'
        : null
    return (
      <div
        className="inline-flex items-center gap-2 self-start rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] uppercase tracking-wider text-emerald-200"
        title="Tally is locked: voting power is read via balanceOfAt(addr, _block) against the close-time block snapshotted in the NonProjectProposal table. Values won't drift even if voters change their locks later."
      >
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
        <span className="font-semibold">Final tally</span>
        {closeIso && <span className="opacity-70">· closed {closeIso}</span>}
        {detail && <span className="opacity-70">· {detail}</span>}
      </div>
    )
  }

  // Live source has two sub-states the UI must distinguish:
  //
  //   1. Vote still open (voteCloseTimestamp in the future): "Live
  //      tally" with the pulsing blue dot — current behavior.
  //   2. Vote already closed but no snapshot row yet (close handler
  //      mid-flight, or its snapshot write failed): "Awaiting
  //      snapshot" amber pill, no pulse. Calling this "Live tally" in
  //      this window misrepresents the state — the vote isn't moving
  //      anymore, we're just waiting for the canonical pin to land.
  //
  // The post-close window is normally a few seconds (the close
  // handler resolves blockAtClose and inserts the row before
  // returning), but it can extend if the snapshot write throws and
  // the EB needs to retry. Surfacing it as a distinct state makes
  // that retry path obvious.
  const nowSec = Math.floor(Date.now() / 1000)
  const closeHasPassed = meta.voteCloseTimestamp != null && nowSec >= meta.voteCloseTimestamp
  if (closeHasPassed) {
    return (
      <div
        className="inline-flex items-center gap-2 self-start rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] uppercase tracking-wider text-amber-200"
        title="Vote has closed but the on-chain snapshot row hasn't landed yet. The displayed numbers come from balanceOf(addr, _t), which is NOT truly historical — they may drift if a voter changes their lock before the snapshot lands. The close handler normally writes the snapshot in the same invocation; if you're seeing this for more than a minute, the snapshot write likely failed and an operator needs to retry."
      >
        <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
        <span className="font-semibold">Awaiting snapshot</span>
        {closeIso && <span className="opacity-70">· closed {closeIso}</span>}
      </div>
    )
  }
  return (
    <div
      className="inline-flex items-center gap-2 self-start rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-[11px] uppercase tracking-wider text-blue-200"
      title="Live tally — voting power is queried with balanceOf(addr, _t) on every page load. This call extrapolates from each voter's latest lock entry, so the displayed numbers can drift if a voter changes their lock after the vote closes. Once the close handler writes a snapshot row, the tally switches to a drift-proof balanceOfAt lookup."
    >
      <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
      <span className="font-semibold">Live tally</span>
      {closeIso && <span className="opacity-70">· closes {closeIso}</span>}
    </div>
  )
}

const PROJECT_TABS = [
  'report',
  'proposal',
  'results',
  'team',
  'treasury',
  'jobs',
  'marketplace',
] as const
type ProjectTab = (typeof PROJECT_TABS)[number]

const TAB_LABELS: Record<ProjectTab, string> = {
  report: 'Final report',
  proposal: 'Proposal',
  results: 'Voting results',
  team: 'Team',
  treasury: 'Treasury',
  jobs: 'Jobs',
  marketplace: 'For sale',
}

type ProjectProfileProps = {
  tokenId: string
  project: Project
  safeAddress: string
  safeOwners: string[]
  proposalJSON: any
  votes: any[]
  voteOutcome: any
  /** The result locked in when a governance proposal's member vote closed. */
  lockedPassed?: boolean
  proposalStatus: any
  // address (lowercased or checksummed — we look up both) -> quadratic
  // voting power (sqrt of vMOONEY at the voting-window close).
  // Empty object when the proposal has no votes yet or isn't a
  // non-project proposal.
  addressToVotingPower: { [address: string]: number }
  // Provenance for the rendered Member Vote tally. `source: 'snapshot'`
  // means the numbers came from `MEMBER_PROPOSAL_VMOONEY_SNAPSHOTS` in
  // `lib/proposals/vMooneySnapshots.ts` and are locked for audit.
  // `source: 'live'` means we computed them from a live vMOONEY query
  // and they may drift (vMOONEY's `balanceOf(addr, _t)` extrapolation
  // is not truly historical). `null` for proposals without a Member
  // Vote phase or with no voters yet.
  voteSnapshotMeta?: {
    source: 'snapshot' | 'live'
    voteCloseTimestamp: number
    method?: 'historical' | 'projected'
    blockAtClose?: Record<string, number>
    snapshotTakenAt?: number
  } | null
  tempCheckApprovedTimestamp?: string
  /** Whether the project has posted any, so empty tabs can stay hidden. */
  hasJobs?: boolean
  hasListings?: boolean
  pending?: boolean
}

export default function ProjectProfile({
  tokenId,
  project,
  safeAddress,
  safeOwners,
  proposalJSON,
  votes,
  voteOutcome,
  lockedPassed,
  proposalStatus,
  addressToVotingPower,
  voteSnapshotMeta,
  tempCheckApprovedTimestamp,
  hasJobs,
  hasListings,
  pending,
}: ProjectProfileProps) {
  const router = useRouter()
  const account = useActiveAccount()
  const address = account?.address

  const { selectedChain } = useContext(ChainContextV5)
  const chainSlug = getChainSlug(selectedChain)

  //Contracts
  const hatsContract = useContract({
    address: HATS_ADDRESS,
    abi: HatsABI as any,
    chain: selectedChain,
  })
  const projectContract = useContract({
    address: PROJECT_ADDRESSES[chainSlug],
    abi: ProjectABI as any,
    chain: selectedChain,
  })
  const citizenContract = useContract({
    address: CITIZEN_ADDRESSES[chainSlug],
    abi: CitizenABI as any,
    chain: selectedChain,
  })

  const {
    adminHatId,
    managerHatId,
    isManager,
    isActive,
    finalReportMarkdown,
    finalReportFailed,
    isLoading: isLoadingProjectData,
  } = useProjectData(projectContract, hatsContract, project)

  const safeData = useSafe(safeAddress)
  const isSigner = safeOwners.includes(address || '')
  //Hats
  const hats = useSubHats(selectedChain, adminHatId, true)

  useChainDefault()

  // If this is a pending proposal that hasn't been indexed yet, show a loading state
  // and auto-retry after a few seconds
  useEffect(() => {
    if (!pending) return
    const timer = setTimeout(() => {
      router.replace(`/project/${tokenId}?new=1`)
    }, 5000)
    return () => clearTimeout(timer)
  }, [pending, tokenId, router])

  // Tabbed main column. The right rail (Senate + Member vote
  // sidebars) is intentionally outside the tab system so the
  // primary action stays visible across all four tabs.
  // A finished project opens on what came of it.
  const defaultTab: ProjectTab = project.finalReportIPFS ? 'report' : 'proposal'
  const [tab, setTab] = useState<ProjectTab>(defaultTab)

  // Matches the operator relay's check in `pages/api/project/table-write.ts`.
  const canManageListings = isManager || isProposalAuthor(proposalJSON?.authorAddress, address)

  // Hydrate from `?tab=` so deep links land on the right tab and
  // browser back/forward navigates between tabs the user has
  // already visited.
  useEffect(() => {
    const urlTab = router.query.tab as ProjectTab
    setTab(PROJECT_TABS.includes(urlTab) ? urlTab : defaultTab)
  }, [router.query.tab, defaultTab])

  const handleTabChange = (nextTab: ProjectTab) => {
    setTab(nextTab)
    // `shallow + scroll: false`: don't re-run getServerSideProps
    // and don't yank the user back to the top of the page when
    // they're switching tabs — the rail is sticky and the tab
    // strip itself sits inside the main column.
    const { tab: _omit, ...restQuery } = router.query
    router.replace(
      {
        pathname: router.pathname,
        query: nextTab === defaultTab ? restQuery : { ...restQuery, tab: nextTab },
      },
      undefined,
      { shallow: true, scroll: false }
    )
  }

  if (pending) {
    return (
      <Container>
        <Head title="Proposal Submitted" />
        <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
          <img
            src="/assets/MoonDAO-Loading-Animation.svg"
            alt="Loading..."
            className="w-20 h-20 mb-6"
          />
          <h1 className="text-2xl font-bold text-white mb-3 font-heading">
            Setting Up Your Proposal...
          </h1>
          <p className="text-gray-300 text-lg mb-2 max-w-md">
            Your proposal (MDP-{tokenId}) was submitted successfully and is being set up.
          </p>
          <p className="text-gray-500 text-sm">
            This page will automatically refresh. It usually takes a few seconds.
          </p>
          <div className="mt-6 flex items-center gap-2 text-gray-400 text-sm">
            <svg
              className="animate-spin h-4 w-4"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>
            Waiting for confirmation...
          </div>
        </div>
      </Container>
    )
  }

  const body: string = proposalJSON?.body || ''
  const displayName = getProjectDisplayName(project, proposalJSON)
  const text = proposalText(body, displayName).trim()
  const submittedDate = proposalField(body, 'Date')
  const isProject = !proposalJSON?.nonProjectProposal
  const reportLink = webLink(project.finalReportLink)
  const originalLink = webLink(project.proposalLink)

  const totalBudgetDisplay = (() => {
    const match = body.match(/\*{0,2}Total\s+Budget\*{0,2}[:\s|]+(.+?)(?:\s*\||\s*$)/im)
    if (match) return match[1].replace(/\*{1,2}/g, '').trim()
    if (!proposalJSON?.budget || proposalJSON.budget.length === 0) return null
    const totals: Record<string, number> = {}
    proposalJSON.budget.forEach((item: any) => {
      totals[item.token] = (totals[item.token] || 0) + Number(item.amount)
    })
    return Object.entries(totals)
      .map(([token, amount]) => `${amount.toLocaleString()} ${token.toUpperCase()}`)
      .join(' + ')
  })()

  // Non-project proposals carry a member vote, shown beside the text.
  const showVotes = !isProject
  const voteMode: 'voting' | 'closed' | 'inactive' =
    project.active === PROJECT_PENDING && proposalStatus === 'Voting'
      ? 'voting'
      : project.active !== PROJECT_PENDING
      ? 'closed'
      : 'inactive'
  const hasVotingResults = project.active !== PROJECT_PENDING && showVotes

  const available: Record<ProjectTab, boolean> = {
    report: Boolean(project.finalReportIPFS),
    proposal: true,
    results: hasVotingResults,
    team: true,
    treasury: Boolean(safeAddress),
    jobs: Boolean(hasJobs) || canManageListings,
    marketplace: Boolean(hasListings) || canManageListings,
  }
  const shownTab: ProjectTab = available[tab] ? tab : defaultTab

  // Hats answers with a list, or with an error message when it can't be read.
  const teamHats = Array.isArray(hats) ? hats : []
  const hasTeam = teamHats.some((hat: any) => hat?.wearers?.length > 0)
  const teamIsLoading = isLoadingProjectData || (Boolean(adminHatId) && hats === undefined)

  return (
    <>
      <Head title={displayName} description={project.description} />
      <DirectoryShell
        title={displayName}
        longTitle
        artwork="/assets/home-print/launch-land.webp"
        focus="12% 70%"
        details={
          <>
            <ul className={styles.facts}>
              <li>
                <strong>
                  {projectOutcome(project.active, proposalStatus, isProject, lockedPassed)}
                </strong>
              </li>
              <li>MDP-{project.MDP}</li>
              {project.quarter && project.year ? (
                <li>
                  Q{project.quarter} {project.year}
                </li>
              ) : null}
              {submittedDate && <li>{submittedDate}</li>}
              {totalBudgetDisplay && <li>Budget: {totalBudgetDisplay}</li>}
            </ul>
            <div className={styles.actions}>
              {proposalJSON?.authorAddress && (
                <AuthorCitizenLink
                  authorAddress={proposalJSON.authorAddress}
                  citizenContract={citizenContract}
                  authorName={proposalField(body, 'Author')}
                />
              )}
              {reportLink && (
                <a
                  className={home.link}
                  href={reportLink}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Final report
                </a>
              )}
              <ProposalEditSection
                proposalJSON={proposalJSON}
                projectName={project.name}
                mdp={project.MDP}
                proposalStatus={proposalStatus}
              />
            </div>
          </>
        }
      >
        <div id="page-container" className={showVotes ? styles.columns : undefined}>
          {/* First in the source, so phones show the vote above the long text. */}
          {showVotes && (
            <div className={styles.votes}>
              <MemberVoteSidebar
                project={project}
                votes={votes}
                addressToVotingPower={addressToVotingPower}
                proposalStatus={proposalStatus}
                mode={voteMode}
                snapshotMeta={voteSnapshotMeta}
                footer={
                  voteMode === 'voting' ? (
                    <CloseAndTallyButton
                      mdp={project.MDP}
                      tempCheckApprovedTimestamp={tempCheckApprovedTimestamp}
                    />
                  ) : (project.active === PROJECT_ACTIVE ||
                      project.active === PROJECT_VOTE_FAILED) &&
                    voteSnapshotMeta?.source === 'live' ? (
                    <WriteVoteSnapshotButton mdp={project.MDP} />
                  ) : null
                }
              />
              <SenateVoteSidebar
                mdp={project.MDP}
                secondary={voteMode === 'voting'}
                closed={project.active !== PROJECT_PENDING}
              />
            </div>
          )}

          <div className={styles.main}>
            <div role="group" aria-label="Show" className={styles.tabs}>
              {PROJECT_TABS.filter((key) => available[key]).map((key) => (
                <button
                  key={key}
                  type="button"
                  className={styles.tab}
                  aria-pressed={key === shownTab}
                  onClick={() => handleTabChange(key)}
                >
                  {TAB_LABELS[key]}
                </button>
              ))}
            </div>

            {shownTab === 'report' && (
              <div className={styles.text}>
                {finalReportMarkdown ? (
                  <div className="prose prose-invert max-w-none">
                    <MarkdownWithTOC body={finalReportMarkdown} />
                  </div>
                ) : (
                  <p role="status">
                    {finalReportFailed
                      ? "The final report didn't load. Refresh the page to try again."
                      : 'Loading the final report…'}
                  </p>
                )}
              </div>
            )}

            {shownTab === 'proposal' && (
              <>
                {/* Senators vote here, and operators close the vote. Afterwards
                    `SenateVoteSidebar` keeps the result. */}
                {project.active === PROJECT_PENDING && proposalStatus === 'Temperature Check' && (
                  <section className="mb-10">
                    <h2 className={`${home.title} mb-4`}>Senate vote</h2>
                    <div className={`${styles.panel} ${styles.panelPadded}`}>
                      <SenateVote mdp={project.MDP} />
                    </div>
                  </section>
                )}
                {text ? (
                  <div className={`${styles.text} prose prose-base prose-invert max-w-none`}>
                    <MarkdownWithTOC body={text} />
                  </div>
                ) : (
                  <div className={styles.missing}>
                    {project.description?.trim() && <p>{project.description}</p>}
                    <p>
                      {isFetchableUrl(project.proposalIPFS)
                        ? "The proposal didn't load. Refresh the page to try again."
                        : "This project's full proposal isn't stored on this page."}
                    </p>
                    {reportLink && (
                      <a
                        className={home.button}
                        href={reportLink}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Read the final report
                      </a>
                    )}
                    {originalLink && (
                      <a className={home.link} href={originalLink}>
                        Read the original proposal
                      </a>
                    )}
                  </div>
                )}
              </>
            )}

            {shownTab === 'results' && (
              <div className={`${styles.panel} ${styles.panelPadded} flex flex-col gap-3`}>
                <TallyProvenanceTag meta={voteSnapshotMeta} />
                <VotingResults voteOutcome={voteOutcome} votes={votes} />
              </div>
            )}

            {shownTab === 'treasury' && (
              <div className={styles.panel}>
                <TeamTreasury
                  isSigner={isSigner}
                  safeData={safeData}
                  multisigAddress={safeAddress}
                  safeOwners={safeOwners}
                  projectActive={project.active}
                  hideHeader
                />
              </div>
            )}

            {shownTab === 'team' && (
              <>
                {isManager && (
                  <div className="flex justify-end mb-5">
                    <TeamManageMembers
                      account={account}
                      hats={hats}
                      hatsContract={hatsContract}
                      teamContract={projectContract}
                      teamId={tokenId}
                      selectedChain={selectedChain}
                      multisigAddress={safeAddress}
                      adminHatId={adminHatId}
                      managerHatId={managerHatId}
                    />
                  </div>
                )}
                {hasTeam ? (
                  <TeamMembers
                    hats={teamHats}
                    hatsContract={hatsContract}
                    citizenContract={citizenContract}
                  />
                ) : (
                  <p role="status">
                    {teamIsLoading
                      ? 'Loading the team…'
                      : typeof hats === 'string'
                      ? "The team didn't load. Refresh the page to try again."
                      : 'No team members are listed.'}
                  </p>
                )}
              </>
            )}

            {(shownTab === 'jobs' || shownTab === 'marketplace') && (
              <ProjectJobsAndMarketplace
                section={shownTab}
                projectId={project.id}
                selectedChain={selectedChain}
                canManage={canManageListings}
                isActive={isActive}
              />
            )}
          </div>
        </div>
      </DirectoryShell>
      <NoticeFooter isFullwidth />
    </>
  )
}

export const getServerSideProps: GetServerSideProps = async ({ params, query: pageQuery }) => {
  try {
    const rawTokenId = params?.tokenId
    const tokenId = /^\d+$/.test(String(rawTokenId)) ? Number(rawTokenId) : NaN

    const chain = DEFAULT_CHAIN_V5
    const chainSlug = getChainSlug(chain)

    if (!Number.isSafeInteger(tokenId)) {
      return {
        notFound: true,
      }
    }

    const projectTableName = PROJECT_TABLE_NAMES[chainSlug]
    const proposalContract = getContract({
      client: serverClient,
      address: PROPOSALS_ADDRESSES[chainSlug],
      abi: ProposalsABI.abi as any,
      chain: chain,
    })

    // If this is a newly submitted or updated proposal, retry a few times to allow Tableland to index
    const isNewSubmission = pageQuery?.new === '1'
    const isUpdated = pageQuery?.updated === '1'
    const maxRetries = isNewSubmission || isUpdated ? 4 : 1
    const retryDelay = 3000 // 3 seconds between retries

    let project: Project | undefined
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      if (attempt > 0) {
        await new Promise((resolve) => setTimeout(resolve, retryDelay))
      }

      let projects = (
        await queryTable(chain, `SELECT * FROM ${projectTableName} WHERE MDP = ${tokenId}`)
      ).filter((p: Project) => !isBlockedProject(p))

      if (!projects[0]) {
        projects = (
          await queryTable(chain, `SELECT * FROM ${projectTableName} WHERE id = ${tokenId}`)
        ).filter((p: Project) => !isBlockedProject(p))
      }

      if (projects[0]) {
        project = projects[0]
        break
      }
    }

    if (!project) {
      // If this was a new submission and we still couldn't find it, show a pending page
      if (isNewSubmission) {
        return {
          props: {
            pending: true,
            tokenId: String(tokenId),
            project: {} as any,
            safeAddress: '',
            safeOwners: [],
            votes: [],
            proposalStatus: 'Discussion',
            proposalJSON: {},
            voteOutcome: {},
            tempCheckApprovedTimestamp: '0',
          },
        }
      }
      return {
        notFound: true,
      }
    }

    const mdp = project?.MDP

    let tempCheckApproved: any = false
    let tempCheckFailed: any = false
    let tempCheckApprovedTimestamp: any = '0'
    try {
      tempCheckApproved = await readContract({
        contract: proposalContract,
        method: 'tempCheckApproved' as string,
        params: [mdp],
      })
      tempCheckFailed = await readContract({
        contract: proposalContract,
        method: 'tempCheckFailed' as string,
        params: [mdp],
      })
      tempCheckApprovedTimestamp = await readContract({
        contract: proposalContract,
        method: 'tempCheckApprovedTimestamp' as string,
        params: [mdp],
      })
    } catch (error) {
      console.error(`Failed to read proposal contract for MDP ${mdp}:`, error)
    }

    let proposalStatus = getProposalStatus(project.active, tempCheckApproved, tempCheckFailed)

    let proposalJSON: any = {}
    if (isFetchableUrl(project.proposalIPFS)) {
      try {
        const proposalResponse = await fetch(project.proposalIPFS)
        if (!proposalResponse.ok) {
          console.error(`Failed to fetch proposal IPFS: ${proposalResponse.status}`)
        } else {
          proposalJSON = await proposalResponse.json()
        }
      } catch (error) {
        console.error('Error fetching proposal IPFS:', error)
      }
    }

    // Author-deleted proposals are treated as gone — 404 so a direct link
    // can't resurface a proposal the author removed.
    if (proposalJSON?.deleted) {
      return { notFound: true }
    }

    // Non-project proposals do not exist in nance and are tallied on-chain
    // via the NonProjectProposal Tableland table, so the nance status overlay
    // would only mask the correct on-chain status. Skip it for those.
    if (proposalStatus === 'Temperature Check' && !proposalJSON?.nonProjectProposal) {
      try {
        const { NANCE_API_URL, NANCE_SPACE_NAME } = await import('@/lib/nance/constants')
        const nanceRes = await fetch(`${NANCE_API_URL}/${NANCE_SPACE_NAME}/proposal/${mdp}`)
        if (nanceRes.ok) {
          const nanceData = await nanceRes.json()
          const nanceStatus = nanceData?.data?.status
          if (nanceStatus && nanceStatus !== 'Temperature Check') {
            proposalStatus = nanceStatus
          }
        }
      } catch {
        // Nance API unavailable, use on-chain status
      }
    }

    let votes: DistributionVote[] = []
    let voteOutcome = {}
    let lockedPassed: boolean | undefined
    // address -> quadratic voting power (sqrt of vMOONEY at the voting
    // window close). Same number we'd use to tally on-chain, so the
    // sidebar list stays consistent with the eventual outcome. Empty
    // object when there are no voters yet (or this is a project
    // proposal that doesn't carry vote rows).
    let addressToVotingPower: { [address: string]: number } = {}
    // Provenance for the rendered tally so the UI can show whether the
    // numbers are still moving (live vMOONEY query during the active
    // voting window) or locked (snapshot pinned in
    // `MEMBER_PROPOSAL_VMOONEY_SNAPSHOTS` after close). Null when this
    // isn't a non-project proposal, or there are no voters yet.
    let voteSnapshotMeta: {
      source: 'snapshot' | 'live'
      voteCloseTimestamp: number
      method?: 'historical' | 'projected'
      blockAtClose?: Record<string, number>
      snapshotTakenAt?: number
    } | null = null
    if (proposalJSON?.nonProjectProposal) {
      try {
        // Voting window is 5 days after temp-check approval. Must match
        // pages/api/proposals/nonProjectVote.ts and
        // ui/scripts/snapshot-vmooney.mjs so the previewed outcome here,
        // the on-chain tally, and the snapshot capture all use the same
        // close moment.
        const votingPeriodClosedTimestamp = parseInt(tempCheckApprovedTimestamp) + 60 * 60 * 24 * 5

        // Resolve votes for this proposal, with three layered fallbacks
        // for the vMOONEY voting-power lookup so the rendered tally is
        // drift-proof whenever possible:
        //
        //   1. Auto-written sentinel row in the NonProjectProposal_*
        //      table (preferred). The close handler at
        //      `pages/api/proposals/nonProjectVote.ts` writes a row
        //      with `vote.kind === 'snapshot'` that pins
        //      `closeBlocks` per chain. We then call
        //      `balanceOfAt(addr, _block)` on each chain — the
        //      VotingEscrow's truly-historical lookup — so the
        //      result is permanent regardless of post-close lock
        //      activity.
        //
        //   2. Manual constants-file snapshot in
        //      `MEMBER_PROPOSAL_VMOONEY_SNAPSHOTS`. This is the
        //      legacy/override path (kept so previously-pinned audits
        //      keep rendering exactly as captured, and so an EB can
        //      still freeze a tally manually if the auto-snapshot
        //      misses a chain).
        //
        //   3. Live recompute via `balanceOf(addr, _t)`. Drift-prone
        //      (extrapolates from latest user_point) but the only
        //      option for in-flight votes where neither snapshot
        //      exists yet.
        const constantsSnapshot = getMemberProposalVMooneySnapshot(mdp)

        if (constantsSnapshot && snapshotHasDistributions(constantsSnapshot)) {
          // Constants-file pin reproduces both VP and per-voter
          // distributions standalone — no Tableland round-trip needed.
          votes = resolveSnapshotMemberProposalVotes(constantsSnapshot) as any[]
          const voteAddresses = votes.map((v) => v.address)
          const vMOONEYs = resolveSnapshotVMooney(constantsSnapshot, voteAddresses)
          addressToVotingPower = Object.fromEntries(
            voteAddresses.map((address, index) => [address, Math.sqrt(vMOONEYs[index])])
          )
          voteOutcome = computeMemberProposalTally(votes as any, addressToVotingPower)
          voteSnapshotMeta = {
            source: 'snapshot',
            voteCloseTimestamp: constantsSnapshot.voteCloseTimestamp,
            method: constantsSnapshot.method,
            blockAtClose: constantsSnapshot.blockAtClose,
            snapshotTakenAt: constantsSnapshot.snapshotTakenAt,
          }
        } else {
          const voteStatement = `SELECT * FROM ${NON_PROJECT_PROPOSAL_TABLE_NAMES[chainSlug]} WHERE MDP = ${mdp}`
          const allRows = (await queryTable(chain, voteStatement)) as DistributionVote[]

          // Pull the auto-snapshot sentinel row out of the vote list
          // so it doesn't show up as a "voter" in the sidebar list or
          // contribute to the tally. Identified by SHAPE (vote JSON
          // has `kind: 'snapshot'` instead of '1'/'2'/'3' choice
          // keys), not by address — keeps the filter robust against
          // HSM wallet rotations.
          let autoSnapshotPayload: any = null
          votes = allRows.filter((row: any) => {
            const raw = row?.vote
            const parsed =
              raw && typeof raw === 'object'
                ? raw
                : typeof raw === 'string'
                ? (() => {
                    try {
                      return JSON.parse(raw)
                    } catch {
                      return null
                    }
                  })()
                : null
            if (parsed && parsed.kind === 'snapshot') {
              autoSnapshotPayload = parsed
              lockedPassed = lockedTally(parsed)?.passed
              return false
            }
            return true
          })

          const voteAddresses = votes.map((v) => v.address)

          if (voteAddresses.length > 0) {
            // Prefer the auto-snapshot's `closeBlocks` if present —
            // drift-proof. Then a constants-file VP map (legacy).
            // Otherwise fall back to the timestamp-based live fetcher.
            let vMOONEYs: number[] | null = null
            if (
              autoSnapshotPayload?.closeBlocks &&
              typeof autoSnapshotPayload.closeBlocks === 'object'
            ) {
              vMOONEYs = await fetchTotalVMOONEYsAtBlocks(
                voteAddresses,
                autoSnapshotPayload.closeBlocks
              )
            } else if (constantsSnapshot) {
              vMOONEYs = resolveSnapshotVMooney(constantsSnapshot, voteAddresses)
            } else {
              vMOONEYs = await fetchTotalVMOONEYs(voteAddresses, votingPeriodClosedTimestamp)
            }
            addressToVotingPower = Object.fromEntries(
              voteAddresses.map((address, index) => [address, Math.sqrt(vMOONEYs![index] ?? 0)])
            )
            voteOutcome = computeMemberProposalTally(votes as any, addressToVotingPower)
            if (autoSnapshotPayload?.closeBlocks) {
              voteSnapshotMeta = {
                source: 'snapshot',
                voteCloseTimestamp:
                  autoSnapshotPayload.voteCloseTimestamp ?? votingPeriodClosedTimestamp,
                method: 'historical',
                blockAtClose: autoSnapshotPayload.closeBlocks,
                snapshotTakenAt: autoSnapshotPayload.capturedAt,
              }
            } else if (constantsSnapshot) {
              voteSnapshotMeta = {
                source: 'snapshot',
                voteCloseTimestamp: constantsSnapshot.voteCloseTimestamp,
                method: constantsSnapshot.method,
                blockAtClose: constantsSnapshot.blockAtClose,
                snapshotTakenAt: constantsSnapshot.snapshotTakenAt,
              }
            } else {
              voteSnapshotMeta = {
                source: 'live',
                voteCloseTimestamp: votingPeriodClosedTimestamp,
              }
            }
          }
        }
      } catch (error) {
        console.error('Error fetching votes:', error)
      }
    }

    let safeAddress = ''
    try {
      const projectContract = getContract({
        client: serverClient,
        address: PROJECT_ADDRESSES[chainSlug],
        abi: ProjectABI as any,
        chain: chain,
      })

      safeAddress = await readContract({
        contract: projectContract,
        method: 'ownerOf' as string,
        params: [project.id],
      })
    } catch (error) {
      console.error(`Failed to read ownerOf for project ${project.id}:`, error)
    }

    // Unknown reads as "yes": an empty tab is better than a hidden role.
    const ownerId = toProjectOwnerId(project.id)
    const [hasJobs, hasListings] = await Promise.all(
      [JOBS_TABLE_NAMES, MARKETPLACE_TABLE_NAMES].map((tables) =>
        queryTable(chain, `SELECT id FROM ${tables[chainSlug]} WHERE teamId = ${ownerId} LIMIT 1`)
          .then((rows: any[]) => rows.length > 0)
          .catch(() => true)
      )
    )

    let safeOwners: string[] = []
    if (safeAddress) {
      try {
        const rpcUrl = getRpcUrlForChain({
          client: serverClient,
          chain: chain,
        })
        const safe = await Safe.init({
          provider: rpcUrl,
          safeAddress: safeAddress,
        })
        safeOwners = await safe.getOwners()
      } catch (error) {
        console.error('Error initializing Safe:', error)
      }
    }

    return {
      props: {
        project,
        tokenId,
        safeAddress,
        safeOwners,
        votes,
        proposalStatus,
        proposalJSON,
        voteOutcome,
        ...(lockedPassed !== undefined && { lockedPassed }),
        addressToVotingPower,
        voteSnapshotMeta,
        hasJobs,
        hasListings,
        tempCheckApprovedTimestamp: tempCheckApprovedTimestamp
          ? tempCheckApprovedTimestamp.toString()
          : '0',
      },
    }
  } catch (error) {
    console.error('Error in getServerSideProps:', error)
    // An outage is not a missing project: a 404 here would drop it from search engines.
    throw error
  }
}
