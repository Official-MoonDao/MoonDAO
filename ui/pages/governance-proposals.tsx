import ProposalsABI from 'const/abis/Proposals.json'
import { DEFAULT_CHAIN_V5, PROJECT_TABLE_NAMES, PROPOSALS_ADDRESSES } from 'const/config'
import { gql, GraphQLClient } from 'graphql-request'
import { GetStaticProps } from 'next'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { isBlockedProject } from '@/lib/project/isBlockedProject'
import { Project } from '@/lib/project/useProjectData'
import queryTable from '@/lib/tableland/queryTable'
import { getChainSlug } from '@/lib/thirdweb/chain'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import { isFetchableUrl } from '@/lib/utils/links'
import Container from '@/components/layout/Container'
import ContentLayout from '@/components/layout/ContentLayout'
import WebsiteHead from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import PaginationButtons from '@/components/layout/PaginationButtons'
import StandardButton from '@/components/layout/StandardButton'
import Proposal from '@/components/nance/Proposal'
import SnapshotProposalCard, { SnapshotProposal } from '@/components/nance/SnapshotProposalCard'

type GovernanceProposalsPageProps = {
  proposals: Project[]
  snapshotProposals: SnapshotProposal[]
}

const PROPOSALS_PER_PAGE = 10

type FeedItem =
  | { kind: 'onchain'; key: string; project: Project }
  | { kind: 'snapshot'; key: string; proposal: SnapshotProposal }

export default function GovernanceProposalsPage({
  proposals,
  snapshotProposals,
}: GovernanceProposalsPageProps) {
  useChainDefault()

  // On-chain proposals carry no publish timestamp, but MDP numbers are issued
  // in submission order, so they sort newest-first ahead of the older
  // Snapshot votes, which are ordered by their real start date.
  const feed = useMemo<FeedItem[]>(
    () => [
      ...proposals.map((project): FeedItem => ({
        kind: 'onchain',
        key: `mdp-${project.MDP}`,
        project,
      })),
      ...snapshotProposals.map((proposal): FeedItem => ({
        kind: 'snapshot',
        key: `snapshot-${proposal.id}`,
        proposal,
      })),
    ],
    [proposals, snapshotProposals]
  )

  const [page, setPage] = useState(1)
  const maxPage = Math.max(1, Math.ceil(feed.length / PROPOSALS_PER_PAGE))
  const pagedFeed = feed.slice((page - 1) * PROPOSALS_PER_PAGE, page * PROPOSALS_PER_PAGE)

  const title = 'Governance Proposals'
  const description =
    'View and vote on non-project governance proposals for MoonDAO — constitutional amendments, policy changes, and other governance decisions.'

  return (
    <>
      <WebsiteHead title={title} description={description} />
      <section className="w-full animate-fadeIn">
        <Container>
          <ContentLayout
            header="Governance Proposals"
            description="Amendments, policy, and other decisions that are not project funding."
            frameClassName="px-0"
          >
            <div className="flex flex-col gap-6 md:gap-8 md:mb-[5vw] 2xl:mb-[2vw]">
              <div className="flex flex-col sm:flex-row gap-4">
                <StandardButton
                  backgroundColor="bg-gradient-to-r from-blue-600 to-purple-600"
                  textColor="text-white"
                  borderRadius="rounded-full"
                  hoverEffect={false}
                  link="/proposals"
                  className="w-full sm:w-auto"
                >
                  Submit a Proposal
                </StandardButton>
              </div>

              {feed.length > 0 ? (
                <>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6 w-full items-stretch">
                    {pagedFeed.map((item) => (
                      <div
                        key={item.key}
                        className="min-w-0 h-auto bg-black/20 backdrop-blur-sm rounded-2xl border border-white/10 hover:border-white/20 transition-all duration-200"
                      >
                        {item.kind === 'onchain' ? (
                          <Link
                            href={`/project/${item.project.MDP ?? item.project.id}`}
                            className="block h-full no-underline"
                          >
                            <Proposal project={item.project} linkDisabled showResults />
                          </Link>
                        ) : (
                          <SnapshotProposalCard proposal={item.proposal} />
                        )}
                      </div>
                    ))}
                  </div>
                  {maxPage > 1 && (
                    <PaginationButtons
                      handlePageChange={setPage}
                      maxPage={maxPage}
                      pageIdx={page}
                      label="Page"
                    />
                  )}
                </>
              ) : (
                <div className="text-center py-16">
                  <p className="text-gray-400 text-lg mb-6">
                    No governance proposals have been submitted yet.
                  </p>
                  <StandardButton
                    backgroundColor="bg-gradient-to-r from-blue-600 to-purple-600"
                    textColor="text-white"
                    borderRadius="rounded-full"
                    hoverEffect={false}
                    link="/proposals"
                  >
                    Be the First to Submit
                  </StandardButton>
                </div>
              )}
            </div>
          </ContentLayout>
          <NoticeFooter
            defaultImage="../assets/MoonDAO-Logo-White.svg"
            defaultTitle="Need Help?"
            defaultDescription="Submit a ticket in the support channel on MoonDAO's Discord!"
            defaultButtonText="Submit a Ticket"
            defaultButtonLink="https://moondao.com/discord"
            imageWidth={200}
            imageHeight={200}
          />
        </Container>
      </section>
    </>
  )
}

export const getStaticProps: GetStaticProps = async () => {
  try {
    const chain = DEFAULT_CHAIN_V5
    const chainSlug = getChainSlug(chain)

    const projectStatement = `SELECT * FROM ${PROJECT_TABLE_NAMES[chainSlug]}`
    const projects = (await queryTable(chain, projectStatement)) || []

    const { engineBatchRead } = await import('@/lib/thirdweb/engine')
    const mdpArgs = projects.map((project: Project) => [project.MDP])

    const readTempCheck = (method: string) =>
      engineBatchRead<string>(
        PROPOSALS_ADDRESSES[chainSlug],
        method,
        mdpArgs,
        ProposalsABI.abi,
        chain.id
      )

    const approveds = await readTempCheck('tempCheckApproved')

    // Vote tallies only feed the results preview; a failed read must not
    // take the whole page down.
    let voteCounts: string[] = []
    let approvalCounts: string[] = []
    try {
      ;[voteCounts, approvalCounts] = await Promise.all([
        readTempCheck('tempCheckVoteCount'),
        readTempCheck('tempCheckApprovalCount'),
      ])
    } catch (error) {
      console.error('Error reading Senate vote tallies:', error)
    }

    const proposals: Project[] = []

    await Promise.all(
      projects.map(async (project: Project, index: number) => {
        if (isBlockedProject(project)) return

        if (!isFetchableUrl(project.proposalIPFS)) return

        try {
          const proposalResponse = await fetch(project.proposalIPFS, {
            signal: AbortSignal.timeout(PROPOSAL_IPFS_TIMEOUT_MS),
          })
          const proposalJSON = await proposalResponse.json()

          // Author-deleted proposals disappear from the frontend.
          if (proposalJSON?.deleted) return

          // Only include non-project proposals
          if (!proposalJSON?.nonProjectProposal) return

          project.tempCheckApproved = approveds[index]
          if (voteCounts[index] !== undefined) project.tempCheckVoteCount = voteCounts[index]
          if (approvalCounts[index] !== undefined) {
            project.tempCheckApprovalCount = approvalCounts[index]
          }

          proposals.push(project)
        } catch (error) {
          console.error(`Error fetching proposal IPFS for project ${project.id}:`, error)
        }
      })
    )

    proposals.sort((a, b) => Number(b.MDP) - Number(a.MDP))

    return {
      props: {
        proposals,
        snapshotProposals: await fetchAllSnapshotProposals(),
      },
      revalidate: 60,
    }
  } catch (error) {
    console.error('Error fetching governance proposals:', error)
    return {
      props: {
        proposals: [],
        snapshotProposals: [],
      },
      revalidate: 60,
    }
  }
}

const SNAPSHOT_PAGE_SIZE = 1000
const SNAPSHOT_MAX_PAGES = 10
const SNAPSHOT_TIMEOUT_MS = 15_000
const PROPOSAL_IPFS_TIMEOUT_MS = 10_000

// Fetch all proposals from Snapshot's tomoondao.eth space, paginating through results
async function fetchAllSnapshotProposals(): Promise<SnapshotProposal[]> {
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
        quorum
        start
        end
        author
      }
    }
  `

  let allProposals: SnapshotProposal[] = []
  let skip = 0
  let hasMore = true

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
    }
  }

  return allProposals
}
