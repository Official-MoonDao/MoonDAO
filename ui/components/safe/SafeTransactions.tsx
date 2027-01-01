import { useState } from 'react'
import { toast } from 'react-hot-toast'
import {
  deriveTransactionActions,
  groupHasRejection,
  groupTransactionsByNonce,
  TokenBalanceHint,
} from '@/lib/safe/safeTransactionActions'
import { safeErrorText, summarizeTransaction } from '@/lib/safe/transactionSummary'
import { SafeData } from '@/lib/safe/useSafe'
import useNetworkMismatch from '@/lib/thirdweb/hooks/useNetworkMismatch'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import SafeExecutionDisclaimer from './SafeExecutionDisclaimer'
import SafeNetworkMismatch from './SafeNetworkMismatch'
import SafeTransactionData from './SafeTransactionData'
import SafeTransactionSummary from './SafeTransactionSummary'
import form from '../layout/Form.module.css'
import styles from './Safe.module.css'

type SafeTransactionsProps = {
  address: string | undefined
  safeData: SafeData
  tokenBalances?: TokenBalanceHint[] | null
}

export default function SafeTransactions({
  address,
  safeData,
  tokenBalances,
}: SafeTransactionsProps) {
  const {
    signPendingTransaction,
    executeTransaction,
    rejectTransaction,
    fetchPendingTransactions,
    threshold,
    currentNonce,
    pendingTransactions,
    isLoadingTransactions,
    transactionsFailed,
  } = safeData
  const [expandedTx, setExpandedTx] = useState<string | null>(null)
  const [showDisclaimer, setShowDisclaimer] = useState(false)
  const [selectedTxHash, setSelectedTxHash] = useState<string | null>(null)

  const isNetworkMismatch = useNetworkMismatch()

  const handleSignTransaction = async (safeTxHash: string) => {
    try {
      await signPendingTransaction(safeTxHash)
      toast.success('Signed.')
    } catch (error) {
      console.error('Error signing transaction:', error)
      toast.error(safeErrorText(error) ?? "Your signature wasn't added. Try again.")
    }
  }

  const handleExecuteTransaction = async (safeTxHash: string) => {
    setSelectedTxHash(safeTxHash)
    setShowDisclaimer(true)
  }

  const handleRejectTransaction = async (safeTxHash: string) => {
    try {
      await rejectTransaction(safeTxHash)
      toast.success('Cancel transaction created and signed by you.')
    } catch (error) {
      console.error('Error rejecting transaction:', error)
      toast.error(safeErrorText(error) ?? "The transaction wasn't rejected. Try again.")
      return
    }
    await fetchPendingTransactions({ silent: true })
  }

  return (
    <div data-testid="transactions-section">
      <div className={styles.head}>
        <h3 className={styles.sectionTitle} data-testid="transactions-title">
          Pending transactions
        </h3>
        {isLoadingTransactions && pendingTransactions.length > 0 && (
          <span data-testid="transactions-loading-badge" role="status">
            Updating…
          </span>
        )}
      </div>

      {pendingTransactions.length > 0 && (
        <>
          <p className={styles.sectionText}>
            Signers approve each one, then it can be executed. To stop one, reject it. That creates
            a cancel transaction, which needs signatures too.
          </p>
          <div data-testid="transactions-list" className={styles.list}>
            {groupTransactionsByNonce(pendingTransactions).map(({ nonce, transactions }) => {
              const hasRejectionInGroup = groupHasRejection(transactions)

              return (
                <div
                  key={nonce}
                  data-testid={`transaction-group-${nonce}`}
                  className={styles.group}
                >
                  {transactions.length > 1 && (
                    <p
                      data-testid={`duplicate-nonce-warning-${nonce}`}
                      className={`${form.notice} ${styles.conflict}`}
                      data-tone="warn"
                    >
                      Only one of these can go through. Once one is executed, the{' '}
                      {transactions.length > 2 ? 'others are' : 'other is'} dropped.
                    </p>
                  )}

                  {transactions.map((tx) => {
                    const {
                      requiredConfirmations,
                      showSignButton,
                      showRejectButton,
                      showSignWithRejectionButton,
                      showSignedStatus,
                      showExecuteButton,
                      showRejectAfterSignButton,
                      showBlockedIndicator,
                    } = deriveTransactionActions(tx, {
                      threshold,
                      currentNonce,
                      address,
                      hasRejectionInGroup,
                    })
                    const summary = summarizeTransaction(tx)
                    const onlyCancels = summary.kind === 'cancel' && summary.facts.length === 0

                    return (
                      <div
                        key={tx.safeTxHash}
                        data-testid={`transaction-${tx.safeTxHash}`}
                        className={styles.transaction}
                      >
                        <SafeTransactionSummary
                          transaction={tx}
                          requiredConfirmations={requiredConfirmations}
                          tokenBalances={tokenBalances}
                        />
                        {onlyCancels && (
                          <p className={styles.next}>
                            It sends nothing.{' '}
                            {transactions.length > 2
                              ? 'Executing it drops the other transactions with this number.'
                              : transactions.length > 1
                              ? 'Executing it drops the other transaction with this number.'
                              : 'Executing it only uses up this number.'}
                          </p>
                        )}
                        {showBlockedIndicator && (
                          <p
                            data-testid={`blocked-by-nonce-${tx.safeTxHash}`}
                            className={styles.next}
                          >
                            Transactions are executed in order. Transaction {currentNonce} is next.
                          </p>
                        )}

                        <SafeTransactionData
                          transaction={tx}
                          expanded={expandedTx === tx.safeTxHash}
                          onToggle={() =>
                            setExpandedTx(expandedTx === tx.safeTxHash ? null : tx.safeTxHash)
                          }
                        />

                        <div
                          data-testid={`transaction-actions-${tx.safeTxHash}`}
                          className={styles.actions}
                        >
                          {showSignButton && (
                            <PrivyWeb3Button
                              dataTestId={`sign-transaction-${tx.safeTxHash}`}
                              className={styles.primary}
                              label="Sign"
                              action={() => handleSignTransaction(tx.safeTxHash)}
                            />
                          )}
                          {showRejectButton && (
                            <PrivyWeb3Button
                              dataTestId={`reject-transaction-${tx.safeTxHash}`}
                              className={styles.secondary}
                              noGradient
                              noPadding
                              label="Reject"
                              action={() => handleRejectTransaction(tx.safeTxHash)}
                            />
                          )}

                          {showSignWithRejectionButton && (
                            <PrivyWeb3Button
                              dataTestId={`sign-transaction-with-rejection-${tx.safeTxHash}`}
                              className={styles.primary}
                              label="Sign"
                              action={() => handleSignTransaction(tx.safeTxHash)}
                            />
                          )}

                          {showSignedStatus && (
                            <span
                              data-testid={`signed-status-${tx.safeTxHash}`}
                              className={styles.signed}
                            >
                              <svg
                                width="18"
                                height="18"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.6"
                                aria-hidden
                              >
                                <path d="m4 12.5 5.5 5.5L20 6.5" />
                              </svg>
                              You signed this
                            </span>
                          )}
                          {showExecuteButton && (
                            <PrivyWeb3Button
                              dataTestId={`execute-transaction-${tx.safeTxHash}`}
                              className={styles.primary}
                              label="Execute"
                              action={() => handleExecuteTransaction(tx.safeTxHash)}
                            />
                          )}
                          {showRejectAfterSignButton && (
                            <PrivyWeb3Button
                              dataTestId={`reject-after-sign-${tx.safeTxHash}`}
                              className={styles.secondary}
                              noGradient
                              noPadding
                              label="Reject"
                              action={() => handleRejectTransaction(tx.safeTxHash)}
                            />
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </>
      )}

      {isNetworkMismatch ? (
        <div className={styles.notice}>
          <SafeNetworkMismatch />
        </div>
      ) : (
        pendingTransactions.length === 0 &&
        (isLoadingTransactions ? (
          <p data-testid="transactions-loading" className={styles.sectionText} role="status">
            Loading the transactions…
          </p>
        ) : transactionsFailed ? (
          <div className={`${form.notice} ${styles.notice}`} data-tone="bad" role="alert">
            <p>The pending transactions didn&rsquo;t load, so there may be some to sign.</p>
            <button type="button" className={form.quiet} onClick={() => fetchPendingTransactions()}>
              Try again
            </button>
          </div>
        ) : (
          <p data-testid="no-transactions-message" className={styles.sectionText}>
            No pending transactions.
          </p>
        ))
      )}

      {showDisclaimer && selectedTxHash && (
        <SafeExecutionDisclaimer
          safeData={safeData}
          setEnabled={setShowDisclaimer}
          safeTxHash={selectedTxHash}
          onExecute={executeTransaction}
          tokenBalances={tokenBalances}
        />
      )}
    </div>
  )
}
