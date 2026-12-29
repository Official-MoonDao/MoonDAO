import toast from 'react-hot-toast'
import { useActiveAccount } from '@/lib/wallet/hooks'
import { revokeAllowance } from '../../lib/tokens/approve'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import styles from '../lock/Lock.module.css'

interface AllowanceWarningProps {
  tokenContract: any
  tokenAllowance: number | bigint | undefined
  spender: string
  /** Called once the permission is gone, to read the allowance again. */
  onRevoked?: () => void
}

/** A permission left over from an earlier lock, with a way to take it back. */
export const AllowanceWarning = ({
  tokenContract,
  tokenAllowance,
  spender,
  onRevoked,
}: AllowanceWarningProps) => {
  const account = useActiveAccount()

  if (!account || !tokenAllowance || Number(tokenAllowance) <= 0) return null

  return (
    <div className={styles.pad}>
      <p className={styles.note}>
        The lock contract may still move MOONEY out of your wallet, from an earlier approval.
      </p>
      <PrivyWeb3Button
        v5
        noGradient
        noPadding
        className={styles.quiet}
        label="Take back the permission"
        loadingLabel="Taking it back…"
        action={async () => {
          await revokeAllowance({ account, tokenContract, spender })
          toast.success('Permission taken back.')
          onRevoked?.()
        }}
        onError={() =>
          toast.error("The permission wasn't taken back. Check your wallet and try again.")
        }
      />
    </div>
  )
}
