import { usePrivy } from '@privy-io/react-auth'
import { useState, useMemo } from 'react'
import useAccountAddress from '../../lib/nance/useAccountAddress'
import { ProposalStatus, STATUS_DISPLAY_LABELS } from '@/lib/nance/useProposalStatus'
import { Project } from '@/lib/project/useProjectData'
import { voteChoice } from '@/lib/proposals/voteChoice'
import { useTotalLockedMooney } from '@/lib/tokens/hooks/useTotalLockedMooney'
import { useTotalVMOONEY } from '@/lib/tokens/hooks/useTotalVMOONEY'
import VotingModal from './VotingModal'
import styles from './ProposalActions.module.css'

export default function NewVoteButton({
  votes,
  proposalStatus,
  project,
}: {
  votes: any[]
  proposalStatus: ProposalStatus
  project: Project
}) {
  const [modalIsOpen, setModalIsOpen] = useState(false)
  const { address } = useAccountAddress()
  const { connectWallet: openConnectModal, authenticated, login } = usePrivy()
  const { breakdown: lockedMooneyBreakdown } = useTotalLockedMooney(address)
  const { totalVMOONEY, isLoading: isLoadingPower } = useTotalVMOONEY(
    address,
    lockedMooneyBreakdown
  )

  // `votes` came with the page, so a vote cast since then isn't in it. Without this, voting
  // again before a refresh is sent as a first vote instead of a change.
  const [cast, setCast] = useState<{ address: string; vote: Record<string, number> } | null>(null)
  const allVotes = useMemo(
    () =>
      cast
        ? [
            ...(votes ?? []).filter(
              (v) => String(v?.address).toLowerCase() !== cast.address.toLowerCase()
            ),
            cast,
          ]
        : votes,
    [votes, cast]
  )

  // The connected wallet's own vote, if it has cast one.
  const myVote = useMemo(() => {
    if (!allVotes || !address) return null
    const lower = address.toLowerCase()
    for (const v of allVotes) {
      if (v && typeof v.address === 'string' && v.address.toLowerCase() === lower) {
        return v
      }
    }
    return null
  }, [allVotes, address])

  const myChoice = useMemo(() => voteChoice(myVote?.vote), [myVote])

  const edit = Boolean(myVote)

  let buttonLabel = 'Vote'
  if (proposalStatus === undefined) {
    buttonLabel = 'Loading'
  }
  if (proposalStatus == 'Temperature Check') {
    buttonLabel = STATUS_DISPLAY_LABELS['Temperature Check'] ?? proposalStatus
  } else if (proposalStatus !== 'Voting') {
    buttonLabel = 'Voting is closed'
  } else if (address) {
    buttonLabel = edit ? 'Change your vote' : 'Vote'
  } else {
    buttonLabel = authenticated ? 'Connect your wallet' : 'Sign in to vote'
  }

  return (
    <div>
      <button
        id="vote"
        type="button"
        className={styles.vote}
        onClick={(e) => {
          e.stopPropagation()
          if (address) {
            setModalIsOpen(true)
          } else if (!authenticated) {
            login()
          } else {
            openConnectModal?.()
          }
        }}
        disabled={proposalStatus !== 'Voting'}
      >
        {buttonLabel}
      </button>
      {myChoice && (
        <p className={styles.mine}>
          {myChoice === 'Abstained' ? 'You abstained.' : `You voted ${myChoice.toLowerCase()}.`}
        </p>
      )}

      {modalIsOpen && (
        <VotingModal
          modalIsOpen={modalIsOpen}
          closeModal={() => setModalIsOpen(false)}
          onVoted={setCast}
          votes={allVotes}
          project={project}
          address={address}
          totalVMOONEY={isLoadingPower ? undefined : totalVMOONEY}
        />
      )}
    </div>
  )
}
