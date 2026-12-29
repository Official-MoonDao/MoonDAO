import { DEFAULT_CHAIN_V5 } from 'const/config'
import { useRouter } from 'next/router'
import { useActiveAccount } from '@/lib/wallet/hooks'
import home from '@/components/home/citizen/CitizenHome.module.css'
import { PrivyWeb3Button } from '@/components/privy/PrivyWeb3Button'
import styles from './ProjectVote.module.css'

type VotePanelProps = {
  /** How much of the vote has been shared out, in percent. */
  allocated: number
  /** Undefined until it is known. */
  votingPower: number | undefined
  powerFailed: boolean
  /** A vote is already stored for this round. */
  isEdit: boolean
  isSending?: boolean
  onSubmit: () => Promise<void>
}

/** The running total under a list of projects, with the button that sends the vote. */
export default function VotePanel({
  allocated,
  votingPower,
  powerFailed,
  isEdit,
  isSending = false,
  onSubmit,
}: VotePanelProps) {
  const router = useRouter()
  const address = useActiveAccount()?.address
  const total = Math.round(allocated * 100) / 100
  const left = Math.round((100 - allocated) * 100) / 100
  const checking = Boolean(address) && votingPower === undefined

  if (address && votingPower) {
    return (
      <div className={styles.panel}>
        <p>
          <b role="status">
            {total === 0
              ? 'Nothing shared out yet'
              : left === 0
              ? '100% shared out'
              : left > 0
              ? `${total}% shared out, ${left}% left`
              : `${total}% shared out, ${-left}% too much`}
          </b>
          Your voting power is {Math.round(votingPower).toLocaleString('en-US')}.
        </p>
        {isSending ? (
          <button type="button" disabled className={`${home.button} ${styles.submit}`}>
            Check your wallet…
          </button>
        ) : (
          <PrivyWeb3Button
            action={onSubmit}
            requiredChain={DEFAULT_CHAIN_V5}
            noGradient
            noPadding
            className={`${home.button} ${styles.submit}`}
            label={isEdit ? 'Change my vote' : 'Send my vote'}
            loadingLabel="Check your wallet…"
          />
        )}
      </div>
    )
  }

  return (
    <div className={styles.panel}>
      <p>
        <b>
          {checking ? 'One moment' : address ? 'You need voting power to vote' : 'Sign in to vote'}
        </b>
        {!checking
          ? 'You get voting power by locking MOONEY.'
          : powerFailed
          ? "Your voting power didn't load. Refresh the page to try again."
          : 'Checking your voting power…'}
      </p>
      {!checking && (
        <PrivyWeb3Button
          // Signing in runs this too. Someone who already has voting power stays here.
          action={() => address && router.push('/lock')}
          requiredChain={DEFAULT_CHAIN_V5}
          noGradient
          noPadding
          className={`${home.button} ${styles.submit}`}
          signInLabel="Sign in"
          label="Get voting power"
        />
      )}
    </div>
  )
}
