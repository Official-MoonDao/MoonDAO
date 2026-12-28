import styles from './Mission.module.css'

interface MissionContributeStatusNoticesProps {
  onrampSuccess: boolean
  transactionRejected: boolean
  hasEnoughBalance: boolean
  ethDeficit: number
}

/**
 * What happened last: the ETH arrived, some is still missing, or the payment didn't finish.
 * That last one also covers a payment that was sent but not confirmed in time, so it
 * must never say that nothing left the wallet.
 */
export function MissionContributeStatusNotices({
  onrampSuccess,
  transactionRejected,
  hasEnoughBalance,
  ethDeficit,
}: MissionContributeStatusNoticesProps) {
  const [title, text] = transactionRejected
    ? ['Your contribution didn’t finish.', 'Check your wallet activity before you try again.']
    : onrampSuccess && hasEnoughBalance
    ? ['Your ETH arrived.', 'You can contribute now.']
    : onrampSuccess && ethDeficit > 0
    ? ['You need a little more ETH.', `Buy another ${ethDeficit.toFixed(6)} ETH below to finish.`]
    : []

  if (!title) return null

  return (
    <p className={styles.notice} role="status">
      <strong>{title}</strong> {text}
    </p>
  )
}
