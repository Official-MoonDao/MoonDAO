import { useAddFunds, useWallets } from '@privy-io/react-auth'
import { useContext } from 'react'
import { destinationAssetFor, OnrampAsset } from '@/lib/onramp/assets'
import {
  defaultFiatCurrencyForCountry,
  isStripeCryptoOnrampRegion,
} from '@/lib/onramp/fiatCurrency'
import PrivyWalletContext from '../privy-wallet-context'

export interface CardDepositParams {
  fiatAmount?: number
  chainId?: number
  address?: string
  asset?: OnrampAsset
  country?: string | null
  preferCard?: boolean
}

/**
 * Opens Privy's unified funding flow (`useAddFunds`), which surfaces Privy's
 * built-in Stripe Crypto Onramp (US ex-NY & EU, USDC) alongside Meld Global
 * (100+ countries, 50+ currencies) and MoonPay/Coinbase quotes in one modal.
 */
export function useCardDeposit() {
  const { addFunds } = useAddFunds()
  const { wallets } = useWallets()
  const { selectedWallet } = useContext(PrivyWalletContext)

  async function depositCard({
    fiatAmount,
    chainId,
    address,
    asset = 'USDC',
    country,
    preferCard = true,
  }: CardDepositParams) {
    const destinationAddress = address || wallets[selectedWallet]?.address
    if (!destinationAddress) {
      throw new Error('No wallet selected to fund')
    }
    if (!chainId) {
      throw new Error('Destination chain ID is required')
    }

    // fiatAmount is computed in USD. Sending that number with a local
    // defaultAsset quotes the wrong purchase size, so a prefilled amount
    // stays in USD. Local currency is only the default when the visitor
    // enters the amount themselves.
    const defaultFiat =
      fiatAmount && fiatAmount > 0 ? 'usd' : defaultFiatCurrencyForCountry(country)
    // Prefer Stripe in US/EU when delivering USDC; Privy ignores the hint and
    // falls back to Meld/MoonPay automatically if Stripe is unavailable (e.g. NY).
    const preferredProvider =
      asset === 'USDC' && isStripeCryptoOnrampRegion(country) ? ('stripe' as const) : undefined

    return addFunds({
      destination: {
        address: destinationAddress,
        chain: `eip155:${chainId}`,
        asset: destinationAssetFor(chainId, asset),
      },
      fiat: {
        source: {
          defaultAsset: defaultFiat as any,
        },
        environment: 'production',
        ...(fiatAmount && fiatAmount > 0 ? { defaultAmount: String(Math.ceil(fiatAmount)) } : {}),
        ...(preferCard ? { preferredPaymentMethod: 'CREDIT_DEBIT_CARD' as const } : {}),
        ...(preferredProvider ? { preferredProvider } : {}),
      },
    })
  }

  return depositCard
}
