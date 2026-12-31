import { useContext } from 'react'
import { useWallets } from '@/lib/wallet/hooks'
import PrivyWalletContext from '../privy/privy-wallet-context'

export default function useAccount() {
  const { wallets, ready } = useWallets()
  const { selectedWallet } = useContext(PrivyWalletContext)
  return {
    isConnected: ready,
    isLinked: wallets[selectedWallet]?.linked,
    address: wallets[selectedWallet]?.address,
    wallet: wallets[selectedWallet],
  }
}
