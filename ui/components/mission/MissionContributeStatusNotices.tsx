import styles from './Mission.module.css'

interface MissionContributeStatusNoticesProps {
  onrampSuccess: boolean
  transactionRejected: boolean
  hasEnoughBalance: boolean
  ethDeficit: number
}

/** What happened last: the ETH arrived, some is still missing, or the wallet said no. */
export function MissionContributeStatusNotices({
  onrampSuccess,
  transactionRejected,
  hasEnoughBalance,
  ethDeficit,
}: MissionContributeStatusNoticesProps) {
  const [title, text] = transactionRejected
    ? ['You didn’t confirm the transaction.', 'Nothing was sent. Check the details and try again.']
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
