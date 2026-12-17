import { useFiatOnramp, useWallets } from '@privy-io/react-auth'
import { useContext } from 'react'
import { destinationAssetFor, OnrampAsset } from '@/lib/onramp/assets'
import { defaultFiatCurrencyForCountry } from '@/lib/onramp/fiatCurrency'
import PrivyWalletContext from '../privy-wallet-context'

/**
 * Chain IDs where Privy's in-app fiat onramp can deliver funds. ETH (native)
 * is available on all of these; USDC is delivered via the chain's native USDC
 * contract address when requested.
 */
export const SUPPORTED_MOONPAY_CHAIN_IDS = new Set([
  1, // Ethereum Mainnet
  11155111, // Sepolia
  42161, // Arbitrum One
  421614, // Arbitrum Sepolia
  8453, // Base
  84532, // Base Sepolia
])

export function useMoonPay() {
  const { fund } = useFiatOnramp()
  const { wallets } = useWallets()
  const { selectedWallet } = useContext(PrivyWalletContext)

  /**
   * Opens Privy's in-app fiat onramp modal to buy ETH (native) or USDC.
   * Defaults the fiat currency picker to the visitor's regional currency.
   */
  async function fundWallet(
    fiatAmount?: number,
    chainId?: number,
    address?: string,
    asset: OnrampAsset = 'ETH',
    country?: string | null
  ) {
    const destinationAddress = address || wallets[selectedWallet]?.address
    if (!destinationAddress) {
      throw new Error('No wallet selected to fund')
    }
    if (!chainId) {
      throw new Error('Destination chain ID is required')
    }

    // fiatAmount is computed in USD. A prefilled amount stays in USD so it is
    // not quoted as the visitor's local currency. Local currency is the
    // default only when the visitor enters the amount themselves.
    const defaultFiat =
      fiatAmount && fiatAmount > 0 ? 'usd' : defaultFiatCurrencyForCountry(country)

    return fund({
      source: { defaultAsset: defaultFiat as any },
      destination: {
        asset: destinationAssetFor(chainId, asset),
        chain: `eip155:${chainId}`,
        address: destinationAddress,
      },
      environment: 'production',
      ...(fiatAmount && fiatAmount > 0 ? { defaultAmount: String(Math.ceil(fiatAmount)) } : {}),
    })
  }

  return fundWallet
}
