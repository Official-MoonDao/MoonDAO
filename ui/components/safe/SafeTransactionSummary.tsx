import { TokenBalanceHint } from '@/lib/safe/safeTransactionActions'
import { signatureStatus, summarizeTransaction } from '@/lib/safe/transactionSummary'
import { PendingTransaction } from '@/lib/safe/useSafe'
import SafeTransactionAmount from './SafeTransactionAmount'
import SignerName from './SignerName'
import styles from './Safe.module.css'

type SafeTransactionSummaryProps = {
  transaction: PendingTransaction
  requiredConfirmations: number
  tokenBalances?: TokenBalanceHint[] | null
}

/** What a transaction does, to whom, how much, and who has signed it. */
export default function SafeTransactionSummary({
  transaction,
  requiredConfirmations,
  tokenBalances,
}: SafeTransactionSummaryProps) {
  const { safeTxHash, nonce } = transaction
  const confirmations = transaction.confirmations || []
  const { kind, title, facts } = summarizeTransaction(transaction)

  return (
    <>
      <div className={styles.transactionHead}>
        <h4 className={styles.transactionTitle} data-testid={`transaction-method-${safeTxHash}`}>
          {title}
          {kind === 'send' && (
            <>
              {' '}
              {/* From the call itself, like the rest of the summary. */}
              <SafeTransactionAmount
                transaction={{ ...transaction, dataDecoded: null }}
                tokenBalances={tokenBalances}
              />
            </>
          )}
        </h4>
        <span className={styles.number} data-testid={`transaction-nonce-${nonce}`}>
          Transaction {nonce}
        </span>
      </div>
      <dl className={styles.facts} data-roomy={kind === 'change' || undefined}>
        {facts.map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd
              className={styles.full}
              data-testid={label === 'To' ? `transaction-to-${safeTxHash}` : undefined}
            >
              {value}
            </dd>
          </div>
        ))}
        <div>
          <dt>Signatures</dt>
          <dd data-testid={`transaction-confirmations-${safeTxHash}`}>
            {signatureStatus(confirmations.length, requiredConfirmations)}
          </dd>
        </div>
        {confirmations.length > 0 && (
          <div>
            <dt>Signed by</dt>
            <dd>
              {confirmations.map(({ owner }, i) => (
                <span key={owner}>
                  {i > 0 && ', '}
                  <SignerName address={owner} />
                </span>
              ))}
            </dd>
          </div>
        )}
      </dl>
    </>
  )
}
