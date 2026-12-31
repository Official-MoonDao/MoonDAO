import { useState } from 'react'
import toast from 'react-hot-toast'
import { useCitizenNameByAddress } from '@/lib/citizen/useCitizenNameByAddress'
import { useSafeBalances } from '@/lib/nance/SafeHooks'
import { PROJECT_PENDING } from '@/lib/nance/types'
import { useENS } from '@/lib/utils/hooks/useENS'
import { useActiveAccount } from '@/lib/wallet/hooks'
import SafeBalances from '../safe/SafeBalances'
import SafeModal from '../safe/SafeModal'
import SafeReceiveModal from '../safe/SafeReceiveModal'
import SafeSendModal from '../safe/SafeSendModal'
import SafeTransactions from '../safe/SafeTransactions'
import styles from './TeamTreasury.module.css'

type TeamTreasuryProps = {
  isSigner: boolean
  safeData: any
  multisigAddress: string
  safeOwners: string[]
  projectActive?: number
  /** Leaves out the "Treasury" title where the page already has one. */
  hideHeader?: boolean
}

const short = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`

function SignerAddress({ address }: { address: string }) {
  const { data: ens } = useENS(address)
  const citizenName = useCitizenNameByAddress(address)
  return (
    <a href={`https://etherscan.io/address/${address}`} target="_blank" rel="noopener noreferrer">
      <span>{citizenName || ens?.name || short(address)}</span>
    </a>
  )
}

export default function TeamTreasury({
  isSigner,
  safeData,
  multisigAddress,
  safeOwners,
  projectActive,
  hideHeader = false,
}: TeamTreasuryProps) {
  const account = useActiveAccount()
  const address = account?.address
  const safePrefix = process.env.NEXT_PUBLIC_CHAIN === 'mainnet' ? 'arb1' : 'sep'
  const [safeModalEnabled, setSafeModalEnabled] = useState(false)
  const [safeSendModalEnabled, setSafeSendModalEnabled] = useState(false)
  const [safeReceiveModalEnabled, setSafeReceiveModalEnabled] = useState(false)

  const { data: safeBalances, isLoading: isLoadingBalances } = useSafeBalances(
    multisigAddress,
    !!multisigAddress,
    process.env.NEXT_PUBLIC_CHAIN === 'mainnet' ? 'arbitrum' : 'sepolia',
    5000
  )

  return (
    <>
      {safeModalEnabled && isSigner && (
        <SafeModal
          safeData={safeData}
          safeAddress={multisigAddress}
          isEnabled={safeModalEnabled}
          setEnabled={setSafeModalEnabled}
        />
      )}
      {safeReceiveModalEnabled && isSigner && (
        <SafeReceiveModal safeAddress={multisigAddress} setEnabled={setSafeReceiveModalEnabled} />
      )}
      {safeSendModalEnabled && isSigner && (
        <SafeSendModal
          safeData={safeData}
          safeAddress={multisigAddress}
          setEnabled={setSafeSendModalEnabled}
        />
      )}
      <div className={styles.treasury}>
        {safeOwners.length > 0 && safeOwners.length < 5 && projectActive === PROJECT_PENDING && (
          <p className={styles.notice}>
            Add more signers. A project needs 5 signers, 3 of whom approve each payment, before the
            members can vote on it. This one has {safeOwners.length}.
          </p>
        )}
        <div className={styles.head}>
          {!hideHeader && <h2 className={styles.title}>Treasury</h2>}
          {multisigAddress && (
            <div className={styles.address}>
              <a
                href={`https://app.safe.global/home?safe=${safePrefix}:${multisigAddress}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {short(multisigAddress)} on Safe
              </a>
              <button
                type="button"
                onClick={() =>
                  navigator.clipboard
                    .writeText(multisigAddress)
                    .then(() => toast.success('Address copied.'))
                    .catch(() => toast.error("The address couldn't be copied."))
                }
              >
                Copy address
              </button>
            </div>
          )}
          {safeData && isSigner && (
            <div className={styles.actions}>
              <button type="button" onClick={() => setSafeSendModalEnabled(true)}>
                Send
              </button>
              <button type="button" onClick={() => setSafeReceiveModalEnabled(true)}>
                Receive
              </button>
              <button type="button" onClick={() => setSafeModalEnabled(true)}>
                Manage
              </button>
            </div>
          )}
        </div>
        <SafeBalances safeBalances={safeBalances} isLoading={isLoadingBalances} />

        {safeOwners.length > 0 && (
          <>
            <h3 className={styles.subtitle}>
              {safeOwners.length === 1 ? '1 signer' : `${safeOwners.length} signers`}
            </h3>
            <ul className={styles.signers}>
              {safeOwners.map((owner) => (
                <li key={owner}>
                  <SignerAddress address={owner} />
                </li>
              ))}
            </ul>
          </>
        )}

        {isSigner && safeData && (
          <div className={styles.queue}>
            <SafeTransactions address={address} safeData={safeData} tokenBalances={safeBalances} />
          </div>
        )}
      </div>
    </>
  )
}
