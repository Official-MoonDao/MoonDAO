import { NanceProvider } from '@nance/nance-hooks'
import { getProposal, ProposalPacket } from '@nance/nance-sdk'
import { BLOCKED_PROPOSALS } from 'const/whitelist'
import { GetServerSideProps } from 'next'
import { createEnumParam, useQueryParams, withDefault } from 'next-query-params'
import { useRouter } from 'next/router'
import { formatNumberUSStyle } from '@/lib/nance'
import { NANCE_API_URL, NANCE_SPACE_NAME } from '@/lib/nance/constants'
import { proposalOutcome, voteChoiceTone } from '@/lib/nance/proposalOutcome'
import { withoutTitle } from '@/lib/project/proposalText'
import {
  SnapshotGraphqlProposalVotingInfo,
  useVotesOfProposal,
  VotesOfProposal,
} from '@/lib/snapshot'
import DirectoryEmpty from '@/components/directory/DirectoryEmpty'
import DirectoryShell from '@/components/directory/DirectoryShell'
import Segmented from '@/components/directory/Segmented'
import home from '@/components/home/citizen/CitizenHome.module.css'
import Head from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import Votes from '@/components/layout/Votes'
import { AddressLink } from '@/components/nance/AddressLink'
import MarkdownWithTOC from '@/components/nance/MarkdownWithTOC'
import ResultBars from '@/components/vote/ResultBars'
import styles from '@/components/vote/Vote.module.css'
import VoterRow from '@/components/vote/VoterRow'

function SnapshotVotingResults({ info }: { info: SnapshotGraphqlProposalVotingInfo }) {
  const choices = info.choices || []
  const scores = info.scores || []
  const total = info.scores_total || 0
  // The count for a proposal that needed a minimum turnout, and whether it got there.
  const shortOfQuorum = info.quorum > 0 && total < info.quorum

  return (
    <div className={styles.result}>
      <h2 className={styles.sub}>Result</h2>
      {choices.length === 0 || total === 0 ? (
        <p className={styles.text}>No votes were counted.</p>
      ) : (
        <ResultBars
          bars={choices.map((choice, i) => ({
            key: i,
            name: choice,
            percent: ((scores[i] || 0) / total) * 100,
            detail: `${formatNumberUSStyle(scores[i] || 0, true)} voting power`,
            tone: voteChoiceTone(choice),
          }))}
        />
      )}
      {shortOfQuorum && (
        <p className={styles.text}>
          The vote needed {formatNumberUSStyle(info.quorum, true)} voting power in total to count.
        </p>
      )}
    </div>
  )
}

function SnapshotVotesList({
  votesData,
  sortBy,
  onSort,
}: {
  votesData: VotesOfProposal
  sortBy: 'time' | 'vp'
  onSort: (sortBy: 'time' | 'vp') => void
}) {
  const isClosed = votesData.proposal.state === 'closed'
  // They arrive newest first.
  const votes = [...(votesData.votes ?? [])]
  if (sortBy === 'vp') votes.sort((a, b) => b.vp - a.vp)

  return (
    <div id="votes" className={styles.voters}>
      <h2 className={styles.sub}>{votes.length === 1 ? '1 voter' : `${votes.length} voters`}</h2>
      {votes.length > 1 && (
        <Segmented
          label="Sort the votes"
          options={[
            { value: 'time', label: 'Newest' },
            { value: 'vp', label: 'Most power' },
          ]}
          value={sortBy}
          onChange={onSort}
          className={styles.sort}
        />
      )}
      <Votes
        emptyStateMessage={isClosed ? 'No one voted.' : 'No one has voted yet.'}
        voteItems={votes.map((vote) => (
          <VoterRow
            key={vote.id}
            voter={{ address: vote.voter }}
            choice={vote.choiceLabel === '🔐' ? 'Hidden until voting closes' : vote.choiceLabel}
            power={formatNumberUSStyle(vote.vp, true)}
          />
        ))}
      />
    </div>
  )
}

function Proposal({ proposalPacket }: { proposalPacket: ProposalPacket }) {
  const [query, setQuery] = useQueryParams({
    sortBy: withDefault(createEnumParam(['time', 'vp']), 'time'),
  })
  const sortBy = query.sortBy === 'vp' ? 'vp' : 'time'

  const { proposalIdPrefix } = proposalPacket.proposalInfo || {}
  const title =
    proposalIdPrefix && proposalPacket.proposalId
      ? `${proposalIdPrefix}${proposalPacket.proposalId}: ${proposalPacket.title}`
      : proposalPacket.title
  const description = (proposalPacket.body || '').replace(/[#*_\[\]()>`~|]/g, '').substring(0, 160)

  const hasVote =
    Boolean(proposalPacket.voteURL) &&
    ['Voting', 'Approved', 'Cancelled', 'Archived'].includes(proposalPacket.status)

  const {
    data: votes,
    error,
    mutate,
  } = useVotesOfProposal(
    proposalPacket.voteURL,
    1000, // first
    0, // skip
    'created', // orderBy
    hasVote // shouldFetch
  )
  // Some old proposals point at a vote that was never held.
  const showVote = hasVote && !(votes && !votes.proposal)

  return (
    <>
      <Head title={title} description={description} />
      <DirectoryShell
        title={title}
        longTitle
        details={
          <div className={styles.status}>
            <p>
              <b>{proposalOutcome(proposalPacket.status, votes?.proposal?.state)}</b>
            </p>
            {proposalPacket.authorAddress && (
              <p>
                By <AddressLink address={proposalPacket.authorAddress} />
              </p>
            )}
          </div>
        }
        artwork="/assets/home-print/control-land.webp"
      >
        <div className={showVote ? styles.layout : undefined}>
          <div className={styles.read}>
            {proposalPacket.body?.trim() ? (
              <MarkdownWithTOC body={withoutTitle(proposalPacket.body, proposalPacket.title)} />
            ) : (
              <p className={styles.lead}>This proposal has no text.</p>
            )}
          </div>

          {showVote && (
            <div className={styles.beside}>
              {votes?.proposal ? (
                <>
                  {votes.proposal.state === 'closed' && (
                    <SnapshotVotingResults info={votes.proposal} />
                  )}
                  <SnapshotVotesList
                    votesData={votes}
                    sortBy={sortBy}
                    onSort={(next) => setQuery({ sortBy: next }, 'replaceIn')}
                  />
                </>
              ) : error ? (
                <div role="status">
                  <h2 className={styles.sub}>The votes didn’t load</h2>
                  <button type="button" className={styles.retry} onClick={() => mutate()}>
                    Try again
                  </button>
                </div>
              ) : (
                <p className={styles.text} role="status">
                  Loading the votes
                </p>
              )}
            </div>
          )}
        </div>
      </DirectoryShell>
      <NoticeFooter isFullwidth />
    </>
  )
}

type ProposalPageProps = {
  /** Null when the proposal could not be read. */
  proposalPacket: ProposalPacket | null
}

export default function ProposalPage({ proposalPacket }: ProposalPageProps) {
  const router = useRouter()

  if (!proposalPacket) {
    return (
      <>
        <Head title="Proposal" robots="noindex" />
        <DirectoryShell title="Proposal" artwork="/assets/home-print/control-land.webp">
          <DirectoryEmpty
            message="This proposal didn’t load."
            action={{ label: 'Try again', onClick: () => router.reload() }}
          />
        </DirectoryShell>
        <NoticeFooter isFullwidth />
      </>
    )
  }

  return (
    <NanceProvider apiUrl={NANCE_API_URL}>
      <Proposal proposalPacket={proposalPacket} />
    </NanceProvider>
  )
}

export const getServerSideProps: GetServerSideProps<ProposalPageProps> = async (context) => {
  try {
    const params = context.params
    const uuid = params?.proposal as string
    if (!uuid) throw new Error('Proposal not found')
    if (BLOCKED_PROPOSALS.has(Number(uuid))) return { notFound: true }
    const proposalPacket = await getProposal({ space: NANCE_SPACE_NAME, uuid }, NANCE_API_URL)
    return {
      props: {
        proposalPacket,
      },
    }
  } catch (error) {
    console.error(error)
    // The proposal server names an error when it has no such proposal. Anything else is a failed
    // read, which must not look like a page that never existed.
    const isMissing =
      error instanceof Error &&
      /Proposal not found|fetching the data: (?!undefined)/.test(error.message)
    if (isMissing) return { notFound: true }
    context.res.statusCode = 503
    return { props: { proposalPacket: null } }
  }
}
