import { useContext } from 'react'
import toast from 'react-hot-toast'
import PrivyWalletContext from '@/lib/privy/privy-wallet-context'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import { useWallets } from '@/lib/wallet/hooks'
import form from '../layout/Form.module.css'
import styles from './Safe.module.css'

export default function SafeNetworkMismatch() {
  const { wallets } = useWallets()
  const { selectedWallet } = useContext(PrivyWalletContext)
  const { selectedChain } = useContext(ChainContextV5)

  const switchNetwork = async () => {
    const wallet = wallets?.[selectedWallet]
    if (!wallet) return toast.error('Connect your wallet first.')
    try {
      await wallet.switchChain(selectedChain.id)
    } catch (error) {
      console.error('Error switching network:', error)
      toast.error(`The network didn't change. Switch to ${selectedChain.name} in your wallet.`)
    }
  }

  return (
    <div className={form.notice} data-tone="warn">
      <p>Your wallet is on another network. Switch to {selectedChain.name} to use this treasury.</p>
      <div className={styles.actions}>
        <button type="button" className={styles.secondary} onClick={switchNetwork}>
          Switch to {selectedChain.name}
        </button>
      </div>
    </div>
  )
}
