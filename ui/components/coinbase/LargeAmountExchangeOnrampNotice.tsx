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
    <details data-testid="large-onramp-notice" className="rounded-xl border border-white/10 px-4">
      <summary className="flex min-h-[48px] cursor-pointer list-none items-center rounded text-sm font-medium text-neutral-200 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400 [&::-webkit-details-marker]:hidden">
        Large amount? A bank transfer can work better
      </summary>
      <div className="pb-4">
        <ExchangeFundingSteps
          walletAddress={walletAddress}
          networkName={networkName}
          addressTestId="large-onramp-wallet-address"
          copyTestId="large-onramp-copy-wallet"
        />
      </div>
    </details>
  )
}
