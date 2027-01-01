import { DEFAULT_CHAIN_V5 } from 'const/config'
import toast from 'react-hot-toast'
import SiteDialog from '../layout/SiteDialog'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './Safe.module.css'

type SafeReceiveModalProps = {
  safeAddress: string
  setEnabled: (enabled: boolean) => void
}

export default function SafeReceiveModal({ safeAddress, setEnabled }: SafeReceiveModalProps) {
  const copy = () =>
    navigator.clipboard
      .writeText(safeAddress)
      .then(() => toast.success('Address copied.'))
      .catch(() => toast.error("The address couldn't be copied. Select it and copy it by hand."))

  return (
    <SiteDialog
      id="safe-modal"
      title="Receive funds"
      intro={`Send to this address on ${DEFAULT_CHAIN_V5.name}. The treasury can't receive funds on any other network.`}
      onClose={() => setEnabled(false)}
      footer={
        <button type="button" className={`${home.button} ${styles.wide}`} onClick={copy}>
          Copy address
        </button>
      }
    >
      <h3 className={styles.sectionTitle}>Treasury address</h3>
      <p className={styles.full}>{safeAddress}</p>
    </SiteDialog>
  )
}
