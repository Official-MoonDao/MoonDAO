import { OnrampDetails } from '../onramp/OnrampLayout'
import { ExchangeFundingSteps } from './ExchangeFundingSteps'

type CoinbaseQuoteUnavailableGuideProps = {
  walletAddress: string
  networkName?: string
}

export function CoinbaseQuoteUnavailableGuide({
  walletAddress,
  networkName,
}: CoinbaseQuoteUnavailableGuideProps) {
  return (
    <OnrampDetails
      testId="cbonramp-exchange-funding-guide"
      title="Buy on an exchange and send it here"
    >
      <ExchangeFundingSteps
        walletAddress={walletAddress}
        networkName={networkName}
        addressTestId="cbonramp-exchange-guide-wallet-address"
        copyTestId="cbonramp-exchange-guide-copy-wallet"
      />
    </OnrampDetails>
  )
}
