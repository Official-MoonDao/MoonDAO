import type { ReactNode } from 'react'
import styles from './Wallet.module.css'

type WalletActionProps = {
  id: string
  label: string
  icon: ReactNode
  onClick: () => void
}

/** One of the big buttons under the balances: add funds, send, swap. */
export default function WalletAction({ id, label, icon, onClick }: WalletActionProps) {
  return (
    <div id={id} className={styles.action}>
      <button type="button" onClick={onClick}>
        <span aria-hidden>{icon}</span>
        <span>{label}</span>
      </button>
    </div>
  )
}
