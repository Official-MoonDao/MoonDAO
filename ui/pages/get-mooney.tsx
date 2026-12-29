import { useContext } from 'react'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import WebsiteHead from '@/components/layout/Head'
import MooneyToolPage from '@/components/mooney/MooneyToolPage'
import NativeToMooney from '@/components/uniswap/NativeToMooney'

export default function GetMooney() {
  const { selectedChain } = useContext(ChainContextV5)

  return (
    <>
      <WebsiteHead
        title="Get $MOONEY - MoonDAO"
        description="Buy MOONEY tokens to participate in MoonDAO governance. Swap from various cryptocurrencies across multiple networks."
      />
      <MooneyToolPage title="Get MOONEY" intro="Swap for MoonDAO's governance token.">
        <NativeToMooney selectedChain={selectedChain} />
      </MooneyToolPage>
    </>
  )
}
