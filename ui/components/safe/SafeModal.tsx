import { ethers } from 'ethers'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { createdText, safeErrorText } from '@/lib/safe/transactionSummary'
import { SafeData } from '@/lib/safe/useSafe'
import useNetworkMismatch from '@/lib/thirdweb/hooks/useNetworkMismatch'
import { useENS } from '@/lib/utils/hooks/useENS'
import SiteDialog from '../layout/SiteDialog'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import SafeAddress from './SafeAddress'
import SafeNetworkMismatch from './SafeNetworkMismatch'
import SignerName from './SignerName'
import form from '../layout/Form.module.css'
import styles from './Safe.module.css'

type SafeModalProps = {
  safeData: SafeData
  safeAddress: string
  isEnabled: boolean
  setEnabled: (enabled: boolean) => void
}

export default function SafeModal({ safeData, safeAddress, setEnabled }: SafeModalProps) {
  const [newSignerAddressOrENS, setNewSignerAddressOrENS] = useState('')
  // Until someone types, it follows the treasury, which can load after this opens.
  const [typedThreshold, setTypedThreshold] = useState<number | null>(null)
  const [isAddingSigner, setIsAddingSigner] = useState(false)
  const [removing, setRemoving] = useState<string | null>(null)
  const [isChangingThreshold, setIsChangingThreshold] = useState(false)
  const isNetworkMismatch = useNetworkMismatch()

  const ens = useENS(newSignerAddressOrENS)
  const newSignerAddress = ens?.data?.address || newSignerAddressOrENS

  const { owners, threshold, addSigner, removeSigner, changeThreshold, fetchPendingTransactions } =
    safeData
  const newThreshold = typedThreshold ?? threshold

  const validateAddress = (address: string) => {
    return ethers.utils.isAddress(address)
  }

  const signerProblem =
    !newSignerAddressOrENS || validateAddress(newSignerAddress) || ens.isLoading
      ? null
      : newSignerAddressOrENS.endsWith('.eth')
      ? 'No wallet was found for that name.'
      : 'Enter a full wallet address or a name ending in .eth.'

  const handleAddSigner = async () => {
    if (!validateAddress(newSignerAddress)) {
      toast.error("That isn't a wallet address.")
      return
    }

    if (owners.includes(newSignerAddress)) {
      toast.error('That wallet is already a signer.')
      return
    }

    try {
      setIsAddingSigner(true)
      await addSigner(newSignerAddress)
      setNewSignerAddressOrENS('')
      toast.success(createdText(threshold))
      setEnabled(false)
    } catch (error) {
      console.error('Error adding signer:', error)
      toast.error(safeErrorText(error) ?? "The request wasn't created. Try again.")
    } finally {
      setIsAddingSigner(false)
    }
  }

  const handleRemoveSigner = async (signerAddress: string) => {
    try {
      setRemoving(signerAddress)
      await removeSigner(signerAddress)
      toast.success(createdText(threshold))
      await new Promise((resolve) => setTimeout(resolve, 2000))
      await fetchPendingTransactions()
      setEnabled(false)
    } catch (error) {
      console.error('Error removing signer:', error)
      toast.error(safeErrorText(error) ?? "The request wasn't created. Try again.")
    } finally {
      setRemoving(null)
    }
  }

  const handleChangeThreshold = async () => {
    if (newThreshold < 1 || newThreshold > owners.length) {
      toast.error(`Enter a number from 1 to ${owners.length}.`)
      return
    }

    try {
      setIsChangingThreshold(true)
      await changeThreshold(newThreshold)
      toast.success(createdText(threshold))
      setEnabled(false)
    } catch (error) {
      console.error('Error changing threshold:', error)
      toast.error(safeErrorText(error) ?? "The request wasn't created. Try again.")
    } finally {
      setIsChangingThreshold(false)
    }
  }

  return (
    <SiteDialog
      id="safe-modal"
      title="Signers and approvals"
      intro="Every change here is a transaction the signers have to approve before it takes effect."
      onClose={() => setEnabled(false)}
    >
      <div data-testid="safe-modal-content">
        {isNetworkMismatch ? (
          <SafeNetworkMismatch />
        ) : (
          <>
            <SafeAddress safeAddress={safeAddress} />

            <section
              data-testid="signers-section"
              className={styles.section}
              aria-labelledby="signers-title"
            >
              <h3 id="signers-title" data-testid="signers-title" className={styles.sectionTitle}>
                Signers
              </h3>
              <p className={styles.sectionText}>
                Their wallets can approve and execute the treasury&rsquo;s transactions.
                {owners.length > 1 &&
                  threshold > 1 &&
                  ` Removing one also lowers the signatures needed from ${threshold} to ${
                    threshold - 1
                  }.`}
              </p>
              {owners.length === 0 ? (
                <p className={styles.message} role="status">
                  The signers haven&rsquo;t loaded yet.
                </p>
              ) : (
                <ul data-testid="signers-list" className={styles.signers}>
                  {owners.map((owner: string) => (
                    <li key={owner} data-testid={`signer-${owner}`}>
                      <SignerName address={owner} />
                      {owners.length > 1 && (
                        <button
                          type="button"
                          data-testid={`remove-signer-${owner}`}
                          aria-label={`Remove ${owner}`}
                          onClick={() => handleRemoveSigner(owner)}
                          disabled={removing !== null}
                          className={form.quiet}
                        >
                          {removing === owner ? 'Removing…' : 'Remove'}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              <div data-testid="add-signer-section" className={styles.line}>
                <div className={styles.grow}>
                  <label className={form.label} htmlFor="new-signer">
                    Add a signer
                  </label>
                  <input
                    id="new-signer"
                    data-testid="new-signer-input"
                    type="text"
                    className={form.field}
                    value={newSignerAddressOrENS}
                    onChange={(e) => setNewSignerAddressOrENS(e.target.value.trim())}
                    placeholder="0x… or name.eth"
                    autoComplete="off"
                    spellCheck={false}
                    aria-invalid={!!signerProblem}
                    aria-describedby="new-signer-note"
                  />
                </div>
                <PrivyWeb3Button
                  dataTestId="add-signer-button"
                  label="Add signer"
                  action={handleAddSigner}
                  isDisabled={!validateAddress(newSignerAddress) || isAddingSigner}
                />
              </div>
              <div id="new-signer-note" aria-live="polite">
                {signerProblem ? (
                  <p className={form.error}>{signerProblem}</p>
                ) : (
                  newSignerAddress !== newSignerAddressOrENS &&
                  newSignerAddressOrENS.endsWith('.eth') && (
                    <p className={form.hint}>
                      {newSignerAddressOrENS} is {newSignerAddress}
                    </p>
                  )
                )}
              </div>
            </section>

            <section
              data-testid="threshold-section"
              className={styles.section}
              aria-labelledby="threshold-title"
            >
              <h3
                id="threshold-title"
                data-testid="threshold-title"
                className={styles.sectionTitle}
              >
                Signatures needed
              </h3>
              <p className={styles.sectionText}>
                How many signers have to approve a transaction before it can be executed.
                {owners.length === 1 && ' With one signer, it is always one.'}
              </p>
              <div data-testid="threshold-controls" className={styles.line}>
                <div data-testid="threshold-input-group" className={styles.count}>
                  <input
                    data-testid="threshold-input"
                    type="number"
                    inputMode="numeric"
                    className={form.field}
                    aria-labelledby="threshold-title threshold-max"
                    value={newThreshold || ''}
                    onChange={(e) => setTypedThreshold(Number(e.target.value))}
                    min={1}
                    max={owners.length}
                    disabled={owners.length < 2 || isChangingThreshold}
                  />
                  <span id="threshold-max" data-testid="threshold-max">
                    of {owners.length}
                  </span>
                </div>
                <PrivyWeb3Button
                  dataTestId="update-threshold-button"
                  label="Change"
                  action={handleChangeThreshold}
                  isDisabled={
                    isChangingThreshold ||
                    owners.length < 2 ||
                    !newThreshold ||
                    newThreshold === 0 ||
                    newThreshold > owners.length ||
                    newThreshold === threshold
                  }
                />
              </div>
            </section>
          </>
        )}
      </div>
    </SiteDialog>
  )
}
