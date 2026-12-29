import { useState } from 'react'
import toast from 'react-hot-toast'
import { useActiveAccount } from '@/lib/wallet/hooks'
import { revokeAllowance } from '../../lib/tokens/approve'
import styles from '../lock/Lock.module.css'

interface AllowanceWarningProps {
  tokenContract: any
  tokenAllowance: number | bigint | undefined
  spender: string
}

/** A permission left over from an earlier lock, with a way to take it back. */
export const AllowanceWarning = ({
  tokenContract,
  tokenAllowance,
  spender,
}: AllowanceWarningProps) => {
  const account = useActiveAccount()
  const [revoking, setRevoking] = useState(false)

  if (!account || !tokenAllowance || Number(tokenAllowance) <= 0) return null

  return (
    <div className={styles.pad}>
      <p className={styles.note}>
        The lock contract may still move MOONEY out of your wallet, from an earlier approval.
      </p>
      <button
        type="button"
        className={styles.quiet}
        disabled={revoking}
        onClick={async () => {
          setRevoking(true)
          try {
            if (!account) throw new Error('No account found')
            const receipt = await revokeAllowance({
              account,
              tokenContract,
              spender,
            })
            if (receipt) toast.success('Permission taken back.')
          } catch (err) {
            console.log(err)
            toast.error("The permission wasn't taken back. Check your wallet and try again.")
          }
          setRevoking(false)
        }}
      >
        {revoking ? 'Taking it back…' : 'Take back the permission'}
      </button>
    </div>
  )
}
