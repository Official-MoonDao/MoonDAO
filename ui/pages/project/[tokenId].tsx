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
import { buildCitizenOwnerLookupStatement } from '@/lib/citizen/citizenLookup'
import { useSubHats } from '@/lib/hats/useSubHats'
import { PROJECT_ACTIVE, PROJECT_PENDING, PROJECT_VOTE_FAILED } from '@/lib/nance/types'
import { getProposalStatus } from '@/lib/nance/useProposalStatus'
import { loadFinalReport } from '@/lib/project/finalReport'
import { getProjectDisplayName } from '@/lib/project/getProjectDisplayName'
import { isBlockedProject } from '@/lib/project/isBlockedProject'
import { toProjectOwnerId } from '@/lib/project/projectOwnerId'
import {
  isServerRow,
  type LockedTally,
  lockedTally,
  projectOutcome,
  proposalField,
  proposalText,
  webLink,
  withoutTitle,
} from '@/lib/project/proposalText'
import useProjectData, { Project } from '@/lib/project/useProjectData'
import { isProposalAuthor } from '@/lib/proposals/isProposalAuthor'
import {
  getMemberProposalVMooneySnapshot,
  resolveSnapshotMemberProposalVotes,
  resolveSnapshotVMooney,
  snapshotHasDistributions,
} from '@/lib/proposals/vMooneySnapshots'
import { readSafeOwners } from '@/lib/safe/readSafeOwners'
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
import { useActiveAccount } from '@/lib/wallet/hooks'
import DirectoryShell from '@/components/directory/DirectoryShell'
import home from '@/components/home/citizen/CitizenHome.module.css'
import Container from '@/components/layout/Container'
import Head from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import MarkdownWithTOC from '@/components/nance/MarkdownWithTOC'
import ProposalEditSection from '@/components/nance/ProposalEditSection'
import AuthorCitizenLink from '@/components/project/AuthorCitizenLink'
import CloseAndTallyButton from '@/components/project/CloseAndTallyButton'
import MemberVoteSidebar from '@/components/project/MemberVoteSidebar'
import ProjectJobsAndMarketplace from '@/components/project/ProjectJobsAndMarketplace'
import styles from '@/components/project/ProjectPage.module.css'
import SenateVote from '@/components/project/SenateVote'
import WriteVoteSnapshotButton from '@/components/project/WriteVoteSnapshotButton'
import TeamManageMembers from '@/components/subscription/TeamManageMembers'
import TeamMembers from '@/components/subscription/TeamMembers'
import TeamTreasury from '@/components/subscription/TeamTreasury'

const PROJECT_TABS = ['report', 'proposal', 'team', 'treasury', 'jobs', 'marketplace'] as const
type ProjectTab = (typeof PROJECT_TABS)[number]

const TAB_LABELS: Record<ProjectTab, string> = {
  report: 'Final report',
  proposal: 'Proposal',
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
  /** The stored proposal couldn't be fetched, so what kind it is may be unknown. */
  proposalFailed?: boolean
  /** The final report's text. Missing when there is none, or when it didn't load. */
  finalReport?: string
  votes: any[]
  voterNames?: Record<string, { id: string | number; name: string }>
  /** The result the server stored when a governance proposal's member vote closed. */
  locked?: LockedTally | null
  proposalStatus: any
  // address (lowercased or checksummed — we look up both) -> quadratic
  // voting power (sqrt of vMOONEY at the voting-window close).
  // Empty object when the proposal has no votes yet or isn't a
  // non-project proposal.
  addressToVotingPower: { [address: string]: number }
  /** 'snapshot' when voting power is read as it was at the close, 'live' when it can still move. */
  voteSnapshotMeta?: { source: 'snapshot' | 'live'; voteCloseTimestamp: number } | null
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
  proposalFailed,
  finalReport,
  votes,
  voterNames,
  locked,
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

  const { adminHatId, managerHatId, isManager, isActive, finalReportMarkdown, finalReportFailed } =
    useProjectData(projectContract, hatsContract, project, { finalReport })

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

  // A finished project opens on what came of it.
  const defaultTab: ProjectTab = finalReport ? 'report' : 'proposal'
  const askedTab = router.query.tab as ProjectTab
  const [tab, setTab] = useState<ProjectTab>(
    PROJECT_TABS.includes(askedTab) ? askedTab : defaultTab
  )

  // Matches the operator relay's check in `pages/api/project/table-write.ts`.
  const canManageListings = isManager || isProposalAuthor(proposalJSON?.authorAddress, address)

  // Back and forward move between the tabs someone has opened.
  useEffect(() => {
    const urlTab = router.query.tab as ProjectTab
    setTab(PROJECT_TABS.includes(urlTab) ? urlTab : defaultTab)
  }, [router.query.tab, defaultTab])

  const handleTabChange = (nextTab: ProjectTab) => {
    setTab(nextTab)
    // Shallow, and without scrolling: only the tab changes.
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
      <>
        <Head title="Setting up your proposal" />
        <DirectoryShell
          title="Setting up your proposal"
          intro={`MDP-${tokenId} was submitted. This page opens it as soon as it is ready, which usually takes a few seconds.`}
          artwork="/assets/home-print/launch-land.webp"
          focus="12% 70%"
        >
          <p role="status">Waiting for it to be saved…</p>
        </DirectoryShell>
        <NoticeFooter isFullwidth />
      </>
    )
  }

  const body: string = proposalJSON?.body || ''
  const displayName = getProjectDisplayName(project, proposalJSON)
  const text = proposalText(body, displayName).trim()
  const submittedDate = proposalField(body, 'Date')
  // Only governance proposals have member votes, so votes tell the kind when the text is missing.
  const showVotes = Boolean(proposalJSON?.nonProjectProposal) || votes.length > 0
  const isProject = showVotes ? false : proposalFailed ? undefined : true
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

  const voteMode: 'voting' | 'closed' | 'inactive' =
    project.active === PROJECT_PENDING && proposalStatus === 'Voting'
      ? 'voting'
      : project.active !== PROJECT_PENDING
      ? 'closed'
      : 'inactive'
  // The Senate votes first, on projects as well.
  const senateIsVoting =
    project.active === PROJECT_PENDING && proposalStatus === 'Temperature Check'

  const available: Record<ProjectTab, boolean> = {
    report: Boolean(project.finalReportIPFS),
    proposal: true,
    team: true,
    treasury: Boolean(safeAddress),
    jobs: Boolean(hasJobs) || canManageListings,
    marketplace: Boolean(hasListings) || canManageListings,
  }
  const shownTab: ProjectTab = available[tab] ? tab : defaultTab

  const teamHats = Array.isArray(hats) ? hats : []
  const hasTeam = teamHats.some((hat: any) => hat?.wearers?.length > 0)
  // `null` is what didn't load. The hats are asked for once the admin hat is known.
  const teamFailed = adminHatId === null || hats === null
  const teamIsLoading = !teamFailed && hats === undefined

  const memberVote = showVotes && (
    <div className={styles.aside}>
      <MemberVoteSidebar
        project={project}
        votes={votes}
        voterNames={voterNames}
        addressToVotingPower={addressToVotingPower}
        proposalStatus={proposalStatus}
        mode={voteMode}
        lockedTally={locked}
        snapshotMeta={voteSnapshotMeta}
        footer={
          voteMode === 'voting' ? (
            <CloseAndTallyButton
              mdp={project.MDP}
              tempCheckApprovedTimestamp={tempCheckApprovedTimestamp}
            />
          ) : (project.active === PROJECT_ACTIVE || project.active === PROJECT_VOTE_FAILED) &&
            voteSnapshotMeta?.source === 'live' ? (
            <WriteVoteSnapshotButton mdp={project.MDP} />
          ) : null
        }
      />
    </div>
  )
  const senateVote = (showVotes || senateIsVoting) && (
    <div className={styles.aside}>
      <SenateVote
        mdp={project.MDP}
        open={senateIsVoting}
        closed={project.active !== PROJECT_PENDING}
      />
    </div>
  )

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
                  {projectOutcome(project.active, proposalStatus, isProject, locked?.passed)}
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
        <div id="page-container" className={memberVote || senateVote ? styles.columns : undefined}>
          {/* On phones the vote that matters now comes before the long text, the other after. */}
          {senateIsVoting ? senateVote : memberVote}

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
                  <MarkdownWithTOC body={withoutTitle(finalReportMarkdown, displayName)} />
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
                {text ? (
                  <div className={styles.text}>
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

            {shownTab === 'treasury' && (
              <div className={styles.treasury}>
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
                      : teamFailed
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

          {senateIsVoting ? memberVote : senateVote}
        </div>
      </DirectoryShell>
      <NoticeFooter isFullwidth />
    </>
  )
}

/** The Safe that holds a project and its signers. Empty when they can't be read. */
async function loadProjectSafe(
  chain: typeof DEFAULT_CHAIN_V5,
  projectId: Project['id']
): Promise<{ safeAddress: string; safeOwners: string[] }> {
  let safeAddress = ''
  try {
    safeAddress = await readContract({
      contract: getContract({
        client: serverClient,
        address: PROJECT_ADDRESSES[getChainSlug(chain)],
        abi: ProjectABI as any,
        chain,
      }),
      method: 'ownerOf' as string,
      params: [projectId],
    })
  } catch (error) {
    console.error(`Failed to read ownerOf for project ${projectId}:`, error)
  }
  if (!safeAddress) return { safeAddress: '', safeOwners: [] }

  try {
    return { safeAddress, safeOwners: await readSafeOwners(chain, safeAddress) }
  } catch (error) {
    console.error(`Failed to read Safe owners for project ${projectId}:`, error)
    return { safeAddress, safeOwners: [] }
  }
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
            tempCheckApprovedTimestamp: '0',
          },
        }
      }
      return {
        notFound: true,
      }
    }

    const mdp = project?.MDP

    // Everything from here to the proposal text is started now and awaited where it's
    // used, so the page takes as long as the slowest read and not all of them added up.
    // None of these reject: each falls back on its own.
    const readTempCheck = (method: string, fallback: any): Promise<any> =>
      readContract({
        contract: proposalContract,
        method,
        params: [mdp],
      }).catch((error) => {
        console.error(`Failed to read ${method} for MDP ${mdp}:`, error)
        return fallback
      })
    const tempCheck = Promise.all([
      readTempCheck('tempCheckApproved', false),
      readTempCheck('tempCheckFailed', false),
      readTempCheck('tempCheckApprovedTimestamp', '0'),
    ])
    const safe = loadProjectSafe(chain, project.id)
    // Unknown reads as "yes": an empty tab is better than a hidden role.
    const ownerId = toProjectOwnerId(project.id)
    const openPosts = Promise.all(
      [JOBS_TABLE_NAMES, MARKETPLACE_TABLE_NAMES].map((tables) =>
        queryTable(chain, `SELECT id FROM ${tables[chainSlug]} WHERE teamId = ${ownerId} LIMIT 1`)
          .then((rows: any[]) => rows.length > 0)
          .catch(() => true)
      )
    )
    const finalReportText = project.finalReportIPFS
      ? loadFinalReport(project.finalReportIPFS, 4000).catch((error) => {
          console.error('Error fetching the final report:', error)
          return undefined
        })
      : undefined

    let proposalJSON: any = {}
    let proposalFailed = false
    if (isFetchableUrl(project.proposalIPFS)) {
      try {
        const proposalResponse = await fetch(project.proposalIPFS)
        if (!proposalResponse.ok) {
          throw new Error(`Failed to fetch proposal IPFS: ${proposalResponse.status}`)
        }
        proposalJSON = await proposalResponse.json()
      } catch (error) {
        proposalFailed = true
        console.error('Error fetching proposal IPFS:', error)
      }
    }

    const [tempCheckApproved, tempCheckFailed, tempCheckApprovedTimestamp] = await tempCheck
    let proposalStatus = getProposalStatus(project.active, tempCheckApproved, tempCheckFailed)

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
    let locked: LockedTally | null = null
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
    if (proposalJSON?.nonProjectProposal || proposalFailed) {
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
              // Anyone can add rows of their own. Only the server's says how the vote closed.
              if (isServerRow(row)) {
                autoSnapshotPayload = parsed
                locked = lockedTally(row)
              }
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

    // Voters who are Citizens show by name. Without this list they show by address.
    const votersStatement = buildCitizenOwnerLookupStatement(
      chainSlug,
      votes.map((vote) => String(vote.address))
    )
    const voterRows: any[] = votersStatement
      ? await queryTable(chain, votersStatement).catch(() => [])
      : []
    const voterNames = Object.fromEntries(
      voterRows
        .filter(({ name }) => name)
        .map(({ id, name, owner }) => [String(owner).toLowerCase(), { id, name }])
    )

    const [{ safeAddress, safeOwners }, [hasJobs, hasListings], finalReport] = await Promise.all([
      safe,
      openPosts,
      finalReportText,
    ])

    return {
      props: {
        project,
        tokenId,
        safeAddress,
        safeOwners,
        votes,
        proposalStatus,
        proposalJSON,
        proposalFailed,
        voterNames,
        locked,
        ...(finalReport && { finalReport }),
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
