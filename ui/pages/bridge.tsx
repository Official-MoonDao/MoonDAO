import ArbitrumBridge from '@/components/bridge/ArbitrumBridge'
import WebsiteHead from '@/components/layout/Head'
import MooneyToolPage from '@/components/mooney/MooneyToolPage'

export default function Bridge() {
  return (
    <>
      <WebsiteHead
        title="Bridge to Arbitrum - MoonDAO"
        description="Bridge ETH, MOONEY, and USDC from Ethereum to Arbitrum. USDC arrives as native USDC for marketplace purchases."
      />
      <MooneyToolPage
        title="Bridge to Arbitrum"
        intro="Move ETH, MOONEY or USDC from Ethereum to Arbitrum."
      >
        <ArbitrumBridge />
      </MooneyToolPage>
    </>
  )
}
