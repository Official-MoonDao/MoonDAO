import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react'
import { CheckIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { useWallets } from '@privy-io/react-auth'
import confetti from 'canvas-confetti'
import NonProjectProposalABI from 'const/abis/NonProjectProposal.json'
import { DEFAULT_CHAIN_V5, NON_PROJECT_PROPOSAL_ADDRESSES } from 'const/config'
import Link from 'next/link'
import { useState, useEffect, useMemo, useContext } from 'react'
import toast from 'react-hot-toast'
import { prepareContractCall, sendAndConfirmTransaction } from 'thirdweb'
import { useActiveAccount } from 'thirdweb/react'
import { trackProposalVote } from '@/lib/analytics/ga4'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import { formatNumberUSStyle } from '@/lib/nance'
import { sendOnchainNotification } from '@/lib/notifications/sendOnchainNotification'
import PrivyWalletContext from '@/lib/privy/privy-wallet-context'
import { Project } from '@/lib/project/useProjectData'
import { voteChoice } from '@/lib/proposals/voteChoice'
import { getChainSlug } from '@/lib/thirdweb/chain'
import useContract from '@/lib/thirdweb/hooks/useContract'
import home from '@/components/home/citizen/CitizenHome.module.css'
import { PrivyWeb3Button } from '@/components/privy/PrivyWeb3Button'
import voteStyles from '@/components/project/VoteCard.module.css'
import styles from './ProposalActions.module.css'

interface VotingProps {
  modalIsOpen: boolean
  closeModal: () => void
  onVoted?: (cast: { address: string; vote: Record<string, number> }) => void
  address: string | undefined
  project: Project
  votes: any[]
  /** Undefined while it loads. */
  totalVMOONEY: any
}

// The keys are what the vote table stores. A vote is one of them at 100%.
const CHOICES = [
  { key: '1', label: 'For', mark: voteStyles.for },
  { key: '2', label: 'Against', mark: voteStyles.against },
  { key: '3', label: 'Abstain', mark: voteStyles.abstain },
]

export default function VotingModal({
  modalIsOpen,
  closeModal,
  onVoted,
  address,
  project,
  votes,
  totalVMOONEY,
}: VotingProps) {
  // state
  const [choice, setChoice] = useState<any>()
  const chain = DEFAULT_CHAIN_V5
  const chainSlug = getChainSlug(chain)
  const account = useActiveAccount()
  const userAddress = account?.address
  const proposalTableContract = useContract({
    address: NON_PROJECT_PROPOSAL_ADDRESSES[chainSlug],
    chain: chain,
    abi: NonProjectProposalABI.abi as any,
  })
  const [edit, setEdit] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  useEffect(() => {
    if (votes && userAddress) {
      for (const v of votes) {
        if (v.address.toLowerCase() === userAddress.toLowerCase()) {
          setChoice(v.vote)
          setEdit(true)
          break
        }
      }
    }
  }, [userAddress, votes])

  const vp = Math.sqrt(totalVMOONEY) || 0

  // The previous voter to hit `nonce has already been used` was on the wrong
  // network — MetaMask was on Ethereum, vote was sent against the
  // NonProjectProposal contract that only exists on Arbitrum, and the
  // signed tx ended up at a stale nonce. Surface the chain mismatch as a
  // first-class banner inside the modal so the user sees it *before*
  // signing, in addition to the Submit button auto-flipping to a "Switch
  // Network" CTA via PrivyWeb3Button.
  // Read the chainId from the *same* wallet PrivyWeb3Button will sign
  // with (selectedWallet via PrivyWalletContext). Earlier this read
  // wallets?.[0] which silently disagreed with the button when the
  // user had multiple wallets connected and a non-zero one selected
  // — the banner could green-light a Submit while the button was
  // still showing "Switch Network", or vice versa.
  const { wallets } = useWallets()
  const { selectedWallet } = useContext(PrivyWalletContext)
  const connectedChainId = useMemo(() => {
    const raw = wallets?.[selectedWallet]?.chainId
    if (!raw) return undefined
    const parts = String(raw).split(':')
    return Number(parts[parts.length - 1]) || undefined
  }, [wallets, selectedWallet])
  const requiredChainId = DEFAULT_CHAIN_V5.id
  const isWrongNetwork =
    Boolean(address) && Boolean(connectedChainId) && connectedChainId !== requiredChainId

  const handleSubmit = async () => {
    if (!choice) {
      return
    }
    const totalPercentage = Object.values(choice as Record<string, number>).reduce(
      (sum, value) => sum + (value as number),
      0
    )
    if (totalPercentage !== 100) {
      toast.error('Total distribution must equal 100%.', {
        style: toastStyle,
      })
      return
    }

    // Preflight checks. These previously failed *during* the
    // transaction and surfaced as a generic "Error submitting
    // distribution" toast, leaving the user with no actionable
    // information. Catch the well-known modes up front and tell
    // the user exactly what to fix.

    if (!account) {
      toast.error('Wallet not connected to the app. Disconnect and reconnect, then try again.', {
        style: toastStyle,
      })
      return
    }

    // (1) Defense-in-depth: re-check the chain from the same wallet
    // PrivyWeb3Button signs with. The `requiredChain` prop on the
    // button should already gate this, but if Privy's app-level
    // network dropdown desyncs from the wallet provider (we've
    // seen this with MetaMask retaining Ethereum after the user
    // picks Arbitrum in our dropdown) we'd otherwise fall through
    // to a confusing on-chain failure.
    if (isWrongNetwork) {
      toast.error(
        `Wrong network. Switch your wallet to ${
          DEFAULT_CHAIN_V5.name ?? 'Arbitrum One'
        } and try again.`,
        { style: toastStyle }
      )
      return
    }

    // (2) Privy can have multiple wallets connected at once; the
    // selected one feeds the displayed `address` / VP / "have you
    // voted" lookup, but `useActiveAccount()` (Thirdweb v5) picks
    // a separate active wallet. If they disagree, the user signs
    // with a wallet that may have zero VP, and any "edit
    // existing vote" path keyed off the Privy address breaks
    // (insertIntoTable would hit a duplicate-row revert).
    const signingAddress = account.address?.toLowerCase()
    const displayAddress = (address ?? '').toLowerCase()
    if (signingAddress && displayAddress && signingAddress !== displayAddress) {
      toast.error(
        'Active signing wallet differs from the wallet shown in the header. Switch wallets in the dropdown to the one displayed and try again.',
        { style: toastStyle }
      )
      return
    }

    // (3) Auto-correct the edit flag from a fresh `votes` lookup
    // against the signing address. The mounted `setEdit` effect
    // keys on `userAddress`, but if `votes` arrived after the
    // modal mounted (or the user has multiple wallets and the
    // active one differs), `edit` can be stale.
    const effectiveEdit =
      edit ||
      Boolean(
        signingAddress && votes?.some((v: any) => v.address?.toLowerCase() === signingAddress)
      )

    try {
      setSubmitting(true)
      let receipt
      if (effectiveEdit) {
        const transaction = prepareContractCall({
          contract: proposalTableContract,
          method: 'updateTableCol' as string,
          params: [project.MDP, JSON.stringify(choice)],
        })
        receipt = await sendAndConfirmTransaction({
          transaction,
          account,
        })
        toast.success('Vote updated!')
      } else {
        const transaction = prepareContractCall({
          contract: proposalTableContract,
          method: 'insertIntoTable' as string,
          params: [project.MDP, JSON.stringify(choice)],
        })
        receipt = await sendAndConfirmTransaction({
          transaction,
          account,
        })
        toast.success('Vote submitted!')
      }

      trackProposalVote(project?.MDP, { vote_stage: 'member', surface: 'modal' })

      // Post a Discord notification about this Senate vote. Fire-and-forget:
      // never block the UI on it. The helper handles auth, retries, and logs
      // failures to the console so we can spot regressions.
      void sendOnchainNotification(
        '/api/proposals/vote-notification',
        {
          txHash: receipt?.transactionHash,
          kind: 'senate',
          proposalName: project?.name,
          proposalMDP: project?.MDP,
          isEdit: effectiveEdit,
        },
        { label: 'senate-vote-notification' }
      )

      // Celebrate + dismiss. Same confetti palette the SenateVote
      // component uses on a successful approve so the visual language
      // stays consistent across both vote stages. Closing the modal
      // here means the user lands back on the proposal page (where
      // the right-rail sidebar reflects their vote on the next
      // getServerSideProps refresh) without having to hunt for the X.
      confetti({
        particleCount: 150,
        spread: 100,
        origin: { y: 0.6 },
        shapes: ['circle', 'star'],
        colors: ['#22c55e', '#4ade80', '#86efac', '#ffffff', '#FFD700'],
      })
      setSubmitting(false)
      onVoted?.({ address: account.address, vote: choice })
      closeModal()
    } catch (error: any) {
      // Pull the most useful piece of context out of whatever shape
      // the error happens to take (Thirdweb wraps EVM errors in a
      // few different envelopes). Surface that to the user instead
      // of the previous generic "Please try again." which gave them
      // no way to self-diagnose.
      const raw =
        error?.shortMessage ||
        error?.reason ||
        error?.data?.message ||
        error?.cause?.shortMessage ||
        error?.message ||
        ''
      const lower = String(raw).toLowerCase()

      let friendly = 'Could not submit your vote.'
      if (
        lower.includes('user rejected') ||
        lower.includes('user denied') ||
        error?.code === 4001
      ) {
        friendly = 'Transaction was rejected in your wallet.'
      } else if (lower.includes('insufficient funds')) {
        friendly = `Not enough ETH on ${
          DEFAULT_CHAIN_V5.name ?? 'Arbitrum One'
        } to pay gas. Bridge a small amount and try again.`
      } else if (
        lower.includes('nonce') ||
        lower.includes('replacement') ||
        lower.includes('already known')
      ) {
        friendly =
          'Wallet nonce out of sync. Reset your wallet activity (or close and reopen the wallet) and try again.'
      } else if (
        lower.includes('chain') ||
        lower.includes('network') ||
        lower.includes('unsupported')
      ) {
        friendly = `Network mismatch. Make sure your wallet is on ${
          DEFAULT_CHAIN_V5.name ?? 'Arbitrum One'
        }.`
      } else if (lower.includes('already voted') || lower.includes('duplicate')) {
        friendly = 'It looks like you have already voted. Refresh the page to change your vote.'
      } else if (raw) {
        friendly = `Could not submit your vote: ${String(raw).slice(0, 160)}`
      }

      console.error('Error submitting distribution:', {
        error,
        edit: effectiveEdit,
        signingAddress,
        displayAddress,
        connectedChainId,
        requiredChainId,
        choice,
      })
      toast.error(friendly, { style: toastStyle })
      setSubmitting(false)
    }
  }

  const renderVoteButton = () => {
    // PrivyWeb3Button owns the wallet/network state machine: it flips
    // its own label/handler to "Sign In" when unauthenticated and to
    // "Switch Network" when the connected chain doesn't match
    // `requiredChain`. We only need to drive the *action* button
    // label (state 2). `actionDisabled` (vs `isDisabled`) is
    // important here: blocking the whole button would also block
    // the Switch Network affordance, leaving wrong-network users
    // unable to resolve their network *before* the form considers
    // itself submittable.
    let canVote = false
    let actionLabel = 'Submit vote'

    // The Privy wallet (header dropdown / VP) and the Thirdweb v5
    // active account (transaction signer) are wired up
    // independently inside PrivyThirdwebV5Provider. For non
    // auto-switch wallets — notably MetaMask — that adapter setup
    // can fail silently (provider/signer init throws and the
    // catch in PrivyThirdwebV5Provider swallows it), leaving
    // `account` null even though Privy reports the wallet
    // connected and `vp` is computed off the Privy address. If we
    // only gate on `vp <= 0` the Submit button is fully clickable
    // here, the user clicks, and the catch block one layer below
    // surfaces a generic "Could not submit" toast. Treat the v5
    // account as a hard prereq so we tell the user up front.
    const v5AccountReady = Boolean(account?.address)
    const addressMismatch =
      Boolean(account?.address) &&
      Boolean(address) &&
      account!.address.toLowerCase() !== address!.toLowerCase()

    if (choice === undefined) {
      actionLabel = 'Pick one to vote'
    } else if (totalVMOONEY === undefined) {
      actionLabel = 'Checking your voting power…'
    } else if (vp <= 0) {
      actionLabel = 'No voting power'
    } else if (!v5AccountReady) {
      actionLabel = 'Reconnect your wallet'
    } else if (addressMismatch) {
      actionLabel = 'Wrong active wallet'
    } else if (submitting) {
      actionLabel = 'Submitting...'
    } else {
      canVote = true
      actionLabel = 'Submit vote'
    }

    return (
      <PrivyWeb3Button
        label={actionLabel}
        loadingLabel="Submitting..."
        action={handleSubmit}
        requiredChain={DEFAULT_CHAIN_V5}
        actionDisabled={!canVote}
        noGradient
        noPadding
        className={styles.submit}
      />
    )
  }

  const picked = voteChoiceKey(choice)

  return (
    // A click outside doesn't close it while the vote is being sent: the wallet's own
    // window counts as outside.
    <Dialog open={modalIsOpen} onClose={() => !submitting && closeModal()} className={styles.layer}>
      <div className={styles.shade} aria-hidden />
      <div className={styles.scroll}>
        <DialogPanel className={`${home.root} ${styles.panel}`}>
          <button type="button" className={styles.close} onClick={closeModal}>
            <span className="sr-only">Close</span>
            <XMarkIcon aria-hidden />
          </button>
          <DialogTitle className={home.title}>
            {edit ? 'Change your vote' : 'Cast your vote'}
          </DialogTitle>
          <p className={styles.name}>{project.name}</p>

          {/* The key says which side it is on chain, so it is stored as it always was. */}
          <div role="group" aria-label="Your vote" className={styles.choices}>
            {CHOICES.map(({ key, label, mark }) => (
              <button
                key={key}
                type="button"
                aria-pressed={picked === key}
                className={styles.choice}
                onClick={() => setChoice({ [key]: 100 })}
              >
                <span className={`${styles.dot} ${mark}`} aria-hidden />
                {label}
                {picked === key && <CheckIcon aria-hidden />}
              </button>
            ))}
          </div>

          <p className={styles.power}>
            Your voting power{' '}
            <b>{totalVMOONEY === undefined ? '…' : formatNumberUSStyle(vp, true)}</b>
          </p>

          <div aria-live="polite">
            {isWrongNetwork && (
              <p className={styles.notice}>
                Your wallet is on another network. Switch to{' '}
                {DEFAULT_CHAIN_V5.name ?? 'Arbitrum One'} to vote.
              </p>
            )}
            {!isWrongNetwork && address && !account?.address && (
              <p className={styles.notice}>
                Your wallet isn&apos;t fully connected. Disconnect it in the menu, connect it again,
                then come back to vote.
              </p>
            )}
            {!isWrongNetwork &&
              account?.address &&
              address &&
              account.address.toLowerCase() !== address.toLowerCase() && (
                <p className={styles.notice}>
                  You&apos;d be signing with {short(account.address)}, but {short(address)} is the
                  wallet picked in the menu. Pick the same wallet in both to vote.
                </p>
              )}
            {totalVMOONEY !== undefined && vp <= 0 && (
              <p className={styles.notice}>
                Voting power comes from locked MOONEY. <Link href="/lock">Lock MOONEY</Link>
              </p>
            )}
          </div>

          {renderVoteButton()}
        </DialogPanel>
      </div>
    </Dialog>
  )
}

const short = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`

/** The side with the most weight, so an old split vote shows its main one. */
function voteChoiceKey(vote: Record<string, number> | undefined): string | null {
  const choice = voteChoice(vote)
  return choice ? { For: '1', Against: '2', Abstained: '3' }[choice] : null
}
