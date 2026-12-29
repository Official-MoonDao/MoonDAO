// Shared Senate vote UI used by both /projects (ProjectCard, in the
// senate-vote phase) and /project/[tokenId] (non-project proposal page).
//
// Two render targets, two exports:
//   - SenateVoteButtons (+ SenatorsStatus): compact pill cluster sized for the
//     right rail of ProjectCard. Kept for backward compatibility.
//   - SenateVote (default): the card beside a proposal on its own page. Senators
//     vote on it while the vote is open. Afterwards it keeps the result.
//
// Voting writes to the on-chain Proposals contract via voteTempCheck(mdp, pass).
import confetti from 'canvas-confetti'
import ProposalsABI from 'const/abis/Proposals.json'
import { DEFAULT_CHAIN_V5, OPERATORS, PROPOSALS_ADDRESSES } from 'const/config'
import { useRouter } from 'next/router'
import React, { memo, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { readContract } from 'thirdweb'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { castSenateTempCheckVote } from '@/lib/project/castSenateTempCheckVote'
import useProposalData from '@/lib/project/useProposalData'
import { getChainSlug } from '@/lib/thirdweb/chain'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { useIsSenator } from '@/lib/thirdweb/hooks/useIsSenator'
import { useActiveAccount } from '@/lib/wallet/hooks'
import { PrivyWeb3Button } from '@/components/privy/PrivyWeb3Button'
import row from './ProjectVote.module.css'
import { LoadingSpinner } from '../layout/LoadingSpinner'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './VoteCard.module.css'

const VOTE_CONFETTI = (pass: boolean) =>
  confetti({
    particleCount: 150,
    spread: 100,
    origin: { y: 0.6 },
    shapes: ['circle', 'star'],
    colors: pass
      ? ['#22c55e', '#4ade80', '#86efac', '#ffffff', '#FFD700']
      : ['#ef4444', '#f87171', '#fca5a5', '#ffffff', '#FFD700'],
  })

// Which senators have voted on a proposal in the list, and who is still to come.
export const SenatorsStatus = memo(
  ({ senatorVotes, isLoading }: { senatorVotes: any[]; isLoading: boolean }) => {
    if (isLoading) {
      return (
        <p data-testid="senators-loading" className={row.senators}>
          Loading the senators…
        </p>
      )
    }
    if (senatorVotes.length === 0) return null

    const voted = senatorVotes.filter((senator) => senator.hasVoted)
    const waiting = senatorVotes.filter((senator) => !senator.hasVoted)
    const names = (senators: any[], state: string) =>
      senators.map((senator, i) => (
        <span key={senator.address}>
          {i > 0 && ', '}
          <span data-testid={`senator-${state}-${senator.name}`}>{senator.name}</span>
        </span>
      ))

    return (
      <div data-testid="senators-status" className={row.senators}>
        <p data-testid="senators-count">
          {voted.length} of {senatorVotes.length} senators have voted
        </p>
        {voted.length > 0 && (
          <p>
            <b>Voted:</b> {names(voted, 'voted')}
          </p>
        )}
        {waiting.length > 0 && (
          <p>
            <b>Not yet:</b> {names(waiting, 'pending')}
          </p>
        )}
      </div>
    )
  }
)
SenatorsStatus.displayName = 'SenatorsStatus'

// The Senate's vote on a proposal in the list: the count, the buttons for a senator, and who voted.
export const SenateVoteButtons = memo(({ mdp }: { mdp: number }) => {
  const chain = DEFAULT_CHAIN_V5
  const chainSlug = getChainSlug(chain)
  const account = useActiveAccount()
  const { authenticated } = usePrivyAccount()
  const { isSenator, isLoading: isSenatorLoading } = useIsSenator()

  const proposalContract = useContract({
    address: PROPOSALS_ADDRESSES[chainSlug],
    chain: chain,
    abi: ProposalsABI.abi as any,
  })

  const { proposalData, senatorVotes, isLoading, refetch } = useProposalData(proposalContract, mdp)

  const handleVote = (pass: boolean) => async () => {
    if (!account) return
    await castSenateTempCheckVote({
      account,
      proposalContract,
      mdp,
      pass,
      surface: 'projects_list',
    })
    VOTE_CONFETTI(pass)
    refetch()
  }

  // Until the counts arrive, "0 for, 0 against" would be a guess.
  const known = 'tempCheckVoteCount' in proposalData
  const approvalCount = Number(proposalData?.tempCheckApprovalCount || 0)
  const rejectionCount = Math.max(
    Number(proposalData?.tempCheckVoteCount || 0) - approvalCount,
    0
  )

  const voteButton = (pass: boolean) => (
    <PrivyWeb3Button
      action={handleVote(pass)}
      requiredChain={DEFAULT_CHAIN_V5}
      onError={() =>
        toast.error("Your vote wasn't confirmed. Check your wallet, then try again.", {
          style: toastStyle,
        })
      }
      noGradient
      noPadding
      className={row.cast}
      label={
        <>
          <span className={`${row.dot} ${pass ? row.for : row.against}`} aria-hidden />
          {pass ? 'Approve' : 'Reject'}
        </>
      }
    />
  )

  if (isSenatorLoading) return <LoadingSpinner width="w-5" height="h-5" />

  return (
    <div className={row.senate}>
      {known && (
        <p className={row.tally}>
          {approvalCount} <span>for</span> {rejectionCount} <span>against</span>
        </p>
      )}
      {isSenator && account && authenticated && (
        <div className={row.casts}>
          {voteButton(true)}
          {voteButton(false)}
        </div>
      )}
      {(known || isLoading) && <SenatorsStatus senatorVotes={senatorVotes} isLoading={!known} />}
    </div>
  )
})
SenateVoteButtons.displayName = 'SenateVoteButtons'

// ---------------------------------------------------------------------------
// Executive-Lead "Close Senate Vote" controls.
//
// Mirrors the pattern of `CloseAndTallyButton` (which closes the Member
// Vote): visible only to OPERATORS (Executive Lead allowlist), POSTs to a
// backend endpoint which signs `Proposals.tallyVotes(mdp)` as the Proposals
// contract owner — the owner is the team's HSM/server wallet
// (`createHSMWallet()`), not any individual EOA, so we can't call
// `tallyVotes` straight from the browser. The contract's `tallyVotes` is a
// no-op below quorum, so we disable the button until quorum is met to
// avoid burning gas on a no-op tx; the API performs the same check before
// signing as a defense in depth.
// ---------------------------------------------------------------------------
function CloseSenateVoteButton({
  mdp,
  proposalContract,
  votedCount,
  approvalCount,
  onClosed,
}: {
  mdp: number
  proposalContract: any
  votedCount: number
  approvalCount: number
  onClosed?: () => void
}) {
  const router = useRouter()
  const account = useActiveAccount()
  const address = account?.address

  const isOperator = useMemo(() => {
    if (!address) return false
    return OPERATORS.includes(address.toLowerCase())
  }, [address])

  const [quorum, setQuorum] = useState<number | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!proposalContract) return
    let cancelled = false
    readContract({
      contract: proposalContract,
      method: 'function getQuorum() view returns (uint256)',
      params: [],
    })
      .then((result: unknown) => {
        if (cancelled) return
        try {
          setQuorum(Number(result))
        } catch {
          setQuorum(null)
        }
      })
      .catch(() => {
        if (cancelled) return
        setQuorum(null)
      })
    return () => {
      cancelled = true
    }
  }, [proposalContract])

  if (!isOperator) return null

  const quorumReached = quorum != null && votedCount >= quorum
  const wouldPass = approvalCount * 3 >= votedCount * 2 && votedCount > 0
  const projectedOutcome = quorumReached
    ? wouldPass
      ? 'Closing now passes it on to the member vote.'
      : 'Closing now cancels the proposal.'
    : null

  const handleClose = async () => {
    if (submitting || !quorumReached) return
    setSubmitting(true)
    try {
      const res = await fetch('/api/proposals/closeSenate', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mdp }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        // Surface the underlying contract revert reason (e.g.
        // `OwnableUnauthorizedAccount`) when the API includes it; falls
        // back to the high-level message otherwise. The diagnostic detail
        // is what the EB needs to fix the actual failure mode without
        // having to read the server log.
        const detail =
          typeof data?.details === 'string' && data.details.length > 0
            ? `${data.error || 'Failed to close senate vote.'} — ${data.details}`
            : data?.error || 'Failed to close senate vote.'
        throw new Error(detail)
      }
      toast.success(
        data?.passed
          ? 'Senate vote closed — advancing to Member Vote.'
          : 'Senate vote closed — proposal did not pass.',
        { style: toastStyle }
      )
      onClosed?.()
      // Re-trigger getServerSideProps so `proposalStatus` flips from
      // Temperature Check → Voting / Cancelled.
      router.replace(router.asPath)
    } catch (err: any) {
      console.error('Close senate vote failed:', err)
      toast.error(err?.message || 'Failed to close senate vote.', {
        style: toastStyle,
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className={styles.footer}>
      <p className={styles.ops}>For Executive Leads</p>
      <p>
        {quorum == null
          ? 'Loading the quorum…'
          : `${votedCount} of the ${quorum} senators needed have voted.`}
        {projectedOutcome && ` ${projectedOutcome}`}
      </p>
      <button
        type="button"
        onClick={handleClose}
        disabled={!quorumReached || submitting}
        className={styles.opsButton}
      >
        {submitting ? 'Closing…' : 'Close the Senate vote'}
      </button>
    </div>
  )
}

type SenateVoteProps = {
  mdp: number
  /** Senators can vote. */
  open: boolean
  /** The proposal has moved on, so the vote can't still be running. */
  closed: boolean
}

/** The Senate's vote on a proposal: the result, and the buttons while it is open. */
export default function SenateVote({ mdp, open, closed }: SenateVoteProps) {
  const chain = DEFAULT_CHAIN_V5
  const chainSlug = getChainSlug(chain)
  const account = useActiveAccount()
  const { authenticated } = usePrivyAccount()
  const { isSenator } = useIsSenator()

  const proposalContract = useContract({
    address: PROPOSALS_ADDRESSES[chainSlug],
    chain: chain,
    abi: ProposalsABI.abi as any,
  })

  const { proposalData, senatorVotes, failed, refetch } = useProposalData(proposalContract, mdp)

  const handleVote = (pass: boolean) => async () => {
    if (!account) return
    await castSenateTempCheckVote({
      account,
      proposalContract,
      mdp,
      pass,
      surface: 'proposal_page',
    })
    VOTE_CONFETTI(pass)
    refetch()
  }

  // Nothing is known until the counts arrive, and "0 for, 0 against" would be a guess.
  const known = !failed && proposalData?.tempCheckVoteCount !== undefined
  const approvalCount = Number(proposalData?.tempCheckApprovalCount || 0)
  const totalVoteCount = Number(proposalData?.tempCheckVoteCount || 0)
  const rejectionCount = Math.max(totalVoteCount - approvalCount, 0)

  const listed = senatorVotes.filter((senator) => senator.hasVoted).length
  // The list is today's Senate. Someone who voted may have left it since.
  const others = Math.max(totalVoteCount - listed, 0)
  const senators = open ? senatorVotes : senatorVotes.filter((senator) => senator.hasVoted)

  const canVote = open && isSenator && Boolean(account) && authenticated
  const mine = proposalData?.tempCheckApprove
    ? 'approve'
    : proposalData?.tempCheckDeny
    ? 'reject'
    : null

  const outcome = proposalData?.tempCheckApproved
    ? 'Approved'
    : proposalData?.tempCheckFailed
    ? 'Not approved'
    : closed
    ? null
    : 'Open now'

  const voteButton = (pass: boolean) => {
    const cast = mine === (pass ? 'approve' : 'reject')
    return (
      <PrivyWeb3Button
        action={handleVote(pass)}
        requiredChain={DEFAULT_CHAIN_V5}
        actionDisabled={cast}
        onError={() =>
          toast.error("Your vote wasn't confirmed. Check your wallet, then try again.", {
            style: toastStyle,
          })
        }
        noGradient
        noPadding
        className={`${styles.cast} ${cast ? styles.castMine : ''}`}
        label={
          <>
            <span className={`${styles.dot} ${pass ? styles.for : styles.against}`} aria-hidden />
            {pass ? 'Approve' : 'Reject'}
          </>
        }
      />
    )
  }

  return (
    <section className={styles.card} aria-labelledby="senate-vote">
      <div className={styles.head}>
        <h2 id="senate-vote" className={home.title}>
          Senate vote
        </h2>
        {known && outcome && <p className={styles.outcome}>{outcome}</p>}
      </div>

      {!known ? (
        <p className={styles.note} role="status">
          {failed ? "The Senate vote didn't load. Refresh the page to try again." : 'Loading…'}
        </p>
      ) : totalVoteCount === 0 && !open ? (
        <p className={styles.note}>
          {closed ? 'No Senate vote was recorded for this proposal.' : 'No senator has voted yet.'}
        </p>
      ) : (
        <>
          <p className={styles.big}>
            {approvalCount} <span>for</span> {rejectionCount} <span>against</span>
          </p>
          {senators.length > 0 && (
            <ul className={styles.voters}>
              {senators.map((senator) => (
                <li key={senator.address}>
                  <span className={styles.voter}>{senator.name}</span>
                  <span className={styles.choice}>
                    {senator.hasVoted && (
                      <span
                        className={`${styles.dot} ${
                          senator.votedApprove ? styles.for : styles.against
                        }`}
                        aria-hidden
                      />
                    )}
                    {!senator.hasVoted ? 'Not yet' : senator.votedApprove ? 'For' : 'Against'}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className={styles.note}>
            {others > 0 &&
              `${others} ${
                others === 1 ? 'vote came from a senator' : 'votes came from senators'
              } not listed here. `}
            It takes two thirds of the votes cast to pass.
            {open && ' Then the members vote.'}
          </p>
        </>
      )}

      {canVote && (
        <div className={styles.action}>
          <p className={styles.outcome}>
            {mine
              ? `You voted ${mine === 'approve' ? 'for' : 'against'}. You can still change it.`
              : 'Your vote'}
          </p>
          <div className={styles.casts}>
            {voteButton(true)}
            {voteButton(false)}
          </div>
        </div>
      )}

      {open && (
        <CloseSenateVoteButton
          mdp={mdp}
          proposalContract={proposalContract}
          votedCount={listed}
          approvalCount={approvalCount}
          onClosed={refetch}
        />
      )}
    </section>
  )
}
