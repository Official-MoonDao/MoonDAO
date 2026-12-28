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
    <details
      data-testid="cbonramp-exchange-funding-guide"
      className="rounded-xl border border-white/10 px-4"
    >
      <summary className="flex min-h-[48px] cursor-pointer list-none items-center rounded text-sm font-medium text-neutral-200 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400 [&::-webkit-details-marker]:hidden">
        Buy on an exchange and send it here
      </summary>
      <div className="pb-4">
        <ExchangeFundingSteps
          walletAddress={walletAddress}
          networkName={networkName}
          addressTestId="cbonramp-exchange-guide-wallet-address"
          copyTestId="cbonramp-exchange-guide-copy-wallet"
        />
      </div>
    </details>
  )
}
