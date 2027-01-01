import { useState } from 'react'
import toast from 'react-hot-toast'
import { SafeActionFailedError } from '@/lib/safe/executionResult'
import { TokenBalanceHint } from '@/lib/safe/safeTransactionActions'
import { safeErrorText } from '@/lib/safe/transactionSummary'
import { SafeData } from '@/lib/safe/useSafe'
import ConditionCheckbox from '../layout/ConditionCheckbox'
import SiteDialog from '../layout/SiteDialog'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import SafeTransactionData from './SafeTransactionData'
import SafeTransactionSummary from './SafeTransactionSummary'
import styles from './Safe.module.css'

type SafeExecutionDisclaimerProps = {
  safeData: SafeData
  setEnabled: (enabled: boolean) => void
  safeTxHash?: string
  onExecute?: (safeTxHash: string) => Promise<void>
  tokenBalances?: TokenBalanceHint[] | null
}

export default function SafeExecutionDisclaimer({
  safeData,
  setEnabled,
  safeTxHash,
  onExecute,
  tokenBalances,
}: SafeExecutionDisclaimerProps) {
  const [agreedToDisclaimer, setAgreedToDisclaimer] = useState(false)
  const [expandedTx, setExpandedTx] = useState(false)

  const transaction = safeData.pendingTransactions.find((tx) => tx.safeTxHash === safeTxHash)

  const handleExecute = async () => {
    if (!safeTxHash || !onExecute) return

    try {
      await onExecute(safeTxHash)
      setEnabled(false)
      toast.success('Transaction executed.')
    } catch (error) {
      console.error('Error executing transaction:', error)
      if (error instanceof SafeActionFailedError) {
        // It ran, so it can't be executed again from here.
        setEnabled(false)
        toast.error(error.message, { duration: 12000 })
        return
      }
      // It can also stop after the wallet sent it, so don't say that it failed.
      toast.error(
        safeErrorText(error) ??
          "We couldn't confirm that it went through. If it leaves the list, it worked."
      )
    }
  }

  if (!transaction) return null

  return (
    <SiteDialog
      id="safe-modal"
      title="Execute this transaction"
      onClose={() => setEnabled(false)}
      footer={
        <>
          <ConditionCheckbox
            label="I understand and agree to execute this transaction."
            agreedToCondition={agreedToDisclaimer}
            setAgreedToCondition={setAgreedToDisclaimer}
          />
          <PrivyWeb3Button
            label="Execute transaction"
            className={styles.wide}
            action={handleExecute}
            isDisabled={!agreedToDisclaimer}
            loadingLabel="Executing. This can take a minute."
          />
        </>
      }
    >
      <div data-testid="safe-modal-content">
        <SafeTransactionSummary
          transaction={transaction}
          requiredConfirmations={transaction.confirmationsRequired || safeData.threshold}
          tokenBalances={tokenBalances}
        />
        <SafeTransactionData
          transaction={transaction}
          expanded={expandedTx}
          onToggle={() => setExpandedTx(!expandedTx)}
        />
        <p className={styles.message}>
          Take care with this step. It can&rsquo;t be undone, and your wallet pays the network fee.
          By continuing, you confirm that you understand what this transaction does and have checked
          all of its details.
        </p>
      </div>
    </SiteDialog>
  )
}
