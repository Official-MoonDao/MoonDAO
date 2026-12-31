import { OnrampDetails } from '../onramp/OnrampLayout'
import { ExchangeFundingSteps } from './ExchangeFundingSteps'

export const LARGE_ONRAMP_FIAT_THRESHOLD_USD = 5000

type LargeAmountExchangeOnrampNoticeProps = {
  walletAddress: string
  networkName?: string
}

export function LargeAmountExchangeOnrampNotice({
  walletAddress,
  networkName,
}: LargeAmountExchangeOnrampNoticeProps) {
  return (
    <OnrampDetails
      testId="large-onramp-notice"
      title="Large amount? A bank transfer can work better"
    >
      <ExchangeFundingSteps
        walletAddress={walletAddress}
        networkName={networkName}
        addressTestId="large-onramp-wallet-address"
        copyTestId="large-onramp-copy-wallet"
      />
    </OnrampDetails>
  )
}
