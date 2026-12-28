import ProposalsABI from 'const/abis/Proposals.json'
import {
  DEFAULT_CHAIN_V5,
  NON_PROJECT_PROPOSAL_TABLE_NAMES,
  PROJECT_TABLE_NAMES,
  PROPOSALS_ADDRESSES,
} from 'const/config'
import { gql, GraphQLClient } from 'graphql-request'
import { GetStaticProps } from 'next'
import { useRouter } from 'next/router'
import { useMemo, useRef, useState } from 'react'
import { getProjectDisplayName } from '@/lib/project/getProjectDisplayName'
import { isBlockedProject } from '@/lib/project/isBlockedProject'
import { LockedTally, lockedTally } from '@/lib/project/proposalText'
import { Project } from '@/lib/project/useProjectData'
import {
  onchainRow,
  ProposalRow,
  searchProposals,
  SenateVote,
  SnapshotProposal,
  snapshotRow,
} from '@/lib/proposals/proposalFeed'
import queryTable from '@/lib/tableland/queryTable'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import { isFetchableUrl } from '@/lib/utils/links'
import directory from '@/components/directory/Directory.module.css'
import DirectoryEmpty from '@/components/directory/DirectoryEmpty'
import DirectoryPages from '@/components/directory/DirectoryPages'
import DirectorySearch from '@/components/directory/DirectorySearch'
import DirectoryShell from '@/components/directory/DirectoryShell'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import WebsiteHead from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import ProposalFeed from '@/components/nance/ProposalFeed'
import styles from '@/components/nance/ProposalFeed.module.css'

type GovernanceProposalsPageProps = {
  rows: ProposalRow[]
  /** Some proposals couldn't be read, so the list is short. */
  incomplete?: boolean
}

const PER_PAGE = 20

export default function GovernanceProposalsPage({
  rows,
  incomplete = false,
}: GovernanceProposalsPageProps) {
  useChainDefault()
  const router = useRouter()
  const top = useRef<HTMLDivElement>(null)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const found = useMemo(() => searchProposals(rows, search), [rows, search])
  const maxPage = Math.ceil(found.length / PER_PAGE)

  function changeSearch(value: string) {
    setSearch(value)
    setPage(1)
  }

  function changePage(next: number) {
    setPage(next)
    top.current?.scrollIntoView()
  }

  function renderRows() {
    if (rows.length === 0) {
      return incomplete ? (
        <DirectoryEmpty
          message="The proposals didn't load."
          action={{ label: 'Try again', onClick: () => router.reload() }}
        />
      ) : (
        <DirectoryEmpty message="No proposals yet." />
      )
    }
    if (found.length === 0) {
      return (
        <DirectoryEmpty
          message={`No proposals match "${search.trim()}".`}
          action={{ label: 'Show all proposals', onClick: () => changeSearch('') }}
        />
      )
    }
    return <ProposalFeed rows={found.slice((page - 1) * PER_PAGE, page * PER_PAGE)} />
  }

  return (
    <>
      <WebsiteHead
        title="Governance Proposals"
        description="Proposals on how MoonDAO runs, and how each vote ended."
      />
      <DirectoryShell
        title="Proposals"
        intro="Votes on how MoonDAO runs. Those before 2026 include projects too."
        artwork="/assets/home-print/earthrise.webp"
        focus="50% 38%"
        details={
          <div className={styles.submit}>
            <CitizenButton href="/proposals">Submit a proposal</CitizenButton>
          </div>
        }
      >
        <div ref={top} className={directory.controls}>
          {rows.length > 0 && (
            <DirectorySearch
              value={search}
              onChange={changeSearch}
              placeholder="Search by title or MDP number"
            />
          )}
        </div>
        {incomplete && rows.length > 0 && (
          <p className={styles.note} role="status">
            Some proposals didn&apos;t load. Refresh the page to try again.
          </p>
        )}
        <div id="proposals-content">{renderRows()}</div>
        <DirectoryPages page={page} maxPage={maxPage} onChange={changePage} />
      </DirectoryShell>
      <NoticeFooter
        defaultTitle="Need Help?"
        defaultDescription="Submit a ticket in the support channel on MoonDAO's Discord!"
        defaultButtonText="Submit a Ticket"
        defaultButtonLink="https://moondao.com/discord"
        isFullwidth
      />
    </>
  )
}

export const getStaticProps: GetStaticProps<GovernanceProposalsPageProps> = async () => {
  // Read apart, so one source failing doesn't hide the other.
  const [onchain, snapshot] = await Promise.all([
    fetchOnchainRows().catch((error) => {
      console.error('Error fetching on-chain proposals:', error)
      return { rows: [] as ProposalRow[], complete: false }
    }),
    fetchAllSnapshotProposals(),
  ])
  const incomplete = !onchain.complete || !snapshot.complete

  return {
    props: {
      // On-chain proposals carry no publish date, but all are newer than the Snapshot ones.
      rows: [...onchain.rows, ...snapshot.proposals.map(snapshotRow)],
      incomplete,
    },
    revalidate: incomplete ? 10 : 60,
  }
}

async function fetchOnchainRows(): Promise<{ rows: ProposalRow[]; complete: boolean }> {
  const chainSlug = getChainSlug(DEFAULT_CHAIN_V5)
  const projects: Project[] =
    (await queryTable(DEFAULT_CHAIN_V5, `SELECT * FROM ${PROJECT_TABLE_NAMES[chainSlug]}`)) || []

  const loaded = await Promise.all(
    projects
      .filter((project) => !isBlockedProject(project) && isFetchableUrl(project.proposalIPFS))
      .map(async (project) => {
        try {
          const response = await fetch(project.proposalIPFS, {
            signal: AbortSignal.timeout(PROPOSAL_IPFS_TIMEOUT_MS),
          })
          return { project, proposalJSON: await response.json() }
        } catch (error) {
          console.error(`Error fetching proposal IPFS for project ${project.id}:`, error)
          return null
        }
      })
  )
  // A dead link or two is normal. Many failing at once means the file host is down.
  const failures = loaded.filter((item) => !item).length
  const complete = failures <= loaded.length / 10

  const proposals = loaded
    .flatMap((item) =>
      // Author-deleted proposals disappear from the frontend.
      item?.proposalJSON?.nonProjectProposal && !item.proposalJSON.deleted ? [item] : []
    )
    .sort((a, b) => Number(b.project.MDP) - Number(a.project.MDP))

  const [senate, tallies] = await Promise.all([
    readSenateVotes(proposals.map(({ project }) => project.MDP)).catch((error): SenateVote[] => {
      console.error('Error reading Senate votes:', error)
      return []
    }),
    readLockedTallies().catch((error) => {
      console.error('Error reading member vote results:', error)
      return new Map<number, LockedTally>()
    }),
  ])
  return {
    rows: proposals.map(({ project, proposalJSON }, i) =>
      onchainRow(
        project,
        getProjectDisplayName(project, proposalJSON),
        senate[i] ?? {},
        tallies.get(Number(project.MDP))
      )
    ),
    complete,
  }
}

async function readLockedTallies(): Promise<Map<number, LockedTally>> {
  const rows: { mdp: number; vote: unknown }[] =
    (await queryTable(
      DEFAULT_CHAIN_V5,
      `SELECT mdp, vote FROM ${NON_PROJECT_PROPOSAL_TABLE_NAMES[getChainSlug(DEFAULT_CHAIN_V5)]}`
    )) || []
  const tallies = new Map<number, LockedTally>()
  for (const { mdp, vote } of rows) {
    const tally = lockedTally(vote)
    if (tally) tallies.set(Number(mdp), tally)
  }
  return tallies
}

async function readSenateVotes(mdps: (number | string)[]): Promise<SenateVote[]> {
  if (!mdps.length) return []
  const { engineBatchRead } = await import('@/lib/thirdweb/engine')
  const read = (method: string) =>
    engineBatchRead<any>(
      PROPOSALS_ADDRESSES[getChainSlug(DEFAULT_CHAIN_V5)],
      method,
      mdps.map((mdp) => [mdp]),
      ProposalsABI.abi,
      DEFAULT_CHAIN_V5.id
    )
  const [approved, failed, votes, approvals] = await Promise.all(
    ['tempCheckApproved', 'tempCheckFailed', 'tempCheckVoteCount', 'tempCheckApprovalCount'].map(
      read
    )
  )
  const flag = (value: unknown) => value === true || value === 'true'
  return mdps.map((_, i) => ({
    approved: flag(approved[i]),
    failed: flag(failed[i]),
    votes: Number(votes[i]) || 0,
    approvals: Number(approvals[i]) || 0,
  }))
}

const SNAPSHOT_PAGE_SIZE = 1000
const SNAPSHOT_MAX_PAGES = 10
const SNAPSHOT_TIMEOUT_MS = 15_000
const PROPOSAL_IPFS_TIMEOUT_MS = 10_000

// Fetch all proposals from Snapshot's tomoondao.eth space, paginating through results
async function fetchAllSnapshotProposals(): Promise<{
  proposals: SnapshotProposal[]
  complete: boolean
}> {
  const snapshotEndpoint = 'https://hub.snapshot.org/graphql'
  const snapshotClient = new GraphQLClient(snapshotEndpoint, {
    headers: {
      'x-api-key': process.env.NEXT_PUBLIC_SNAPSHOT_API_KEY || '',
    },
  })

  const query = gql`
    query AllProposals($skip: Int!) {
      proposals(
        first: 1000
        skip: $skip
        where: { space_in: ["tomoondao.eth"] }
        orderBy: "created"
        orderDirection: desc
      ) {
        id
        title
        state
        choices
        scores
        scores_total
        votes
        start
      }
    }
  `

  let allProposals: SnapshotProposal[] = []
  let skip = 0
  let hasMore = true
  let complete = true

  // The build has no Snapshot API key, so the public hub throttles us. Bound
  // every request and cap the pages: an unbounded loop of untimed requests
  // outlives Next's static generation timeout and fails the whole build.
  while (hasMore && skip < SNAPSHOT_PAGE_SIZE * SNAPSHOT_MAX_PAGES) {
    try {
      const data = await snapshotClient.request<{
        proposals: SnapshotProposal[]
      }>({
        document: query,
        variables: { skip },
        signal: AbortSignal.timeout(SNAPSHOT_TIMEOUT_MS),
      })

      allProposals = [...allProposals, ...data.proposals]

      if (data.proposals.length < SNAPSHOT_PAGE_SIZE) {
        hasMore = false
      } else {
        skip += SNAPSHOT_PAGE_SIZE
      }
    } catch (error) {
      console.error('Error fetching Snapshot proposals:', error)
      hasMore = false
      complete = false
    }
  }

  return { proposals: allProposals, complete }
}
