import { ethers } from 'ethers'
import { summarizeTransaction, transactionParameters } from '@/lib/safe/transactionSummary'
import { PendingTransaction } from '@/lib/safe/useSafe'
import form from '../layout/Form.module.css'
import styles from './Safe.module.css'

type SafeTransactionDataProps = {
  transaction: PendingTransaction
  expanded: boolean
  onToggle: () => void
}

/** The call as it is stored, for signers who check it against another source. */
export default function SafeTransactionData({
  transaction,
  expanded,
  onToggle,
}: SafeTransactionDataProps) {
  const { data, dataDecoded, operation, safeTxHash, to, value } = transaction
  const hasCall = !!data && data !== '0x'
  const facts = [
    ...(hasCall
      ? [
          {
            label:
              summarizeTransaction(transaction).kind === 'send' ? 'Token contract' : 'Contract',
            value: to,
          },
          { label: 'Kind of call', value: Number(operation) === 1 ? 'Delegate call' : 'Call' },
          { label: 'Function', value: dataDecoded?.method || 'Unknown' },
          ...transactionParameters(transaction),
        ]
      : [{ label: 'To', value: to }]),
    { label: 'ETH sent', value: ethers.utils.formatEther(value ?? '0') },
    ...(hasCall && !dataDecoded ? [{ label: 'Data', value: data }] : []),
    { label: 'Safe transaction hash', value: safeTxHash },
  ]

  return (
    <div className={styles.details} data-open={expanded}>
      <button
        type="button"
        onClick={onToggle}
        className={form.quiet}
        aria-expanded={expanded}
        data-testid={`toggle-data-${safeTxHash}`}
      >
        {expanded ? 'Hide technical details' : 'Show technical details'}
      </button>
      {expanded && (
        <dl className={styles.facts} data-testid={`transaction-data-${safeTxHash}`}>
          {facts.map((fact, i) => (
            <div key={`${fact.label}-${i}`}>
              <dt>{fact.label}</dt>
              <dd className={styles.full}>{fact.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}
