import type { GetStaticProps } from 'next'
import { useContext } from 'react'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import { usePublicYearEth } from '@/lib/subscription/citizenCheckout'
import { displayedYearUsd, FALLBACK_TEAM_YEAR_USD } from '@/lib/subscription/publicYearPrice'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import Head from '@/components/layout/Head'
import CreateTeam from '@/components/onboarding/CreateTeam'

type TeamPageProps = {
  teamYearUsd?: number
  teamYearEth?: number | null
}

export default function TeamJoin({
  teamYearUsd = FALLBACK_TEAM_YEAR_USD,
  teamYearEth = null,
}: TeamPageProps) {
  const { selectedChain } = useContext(ChainContextV5)
  const livePriceEth = usePublicYearEth('team')
  const { data: livePriceUsd } = useETHPrice(livePriceEth ?? 0, 'ETH_TO_USD')

  const displayedPriceEth = livePriceEth ?? teamYearEth ?? null
  const displayedPriceUsd = displayedYearUsd(livePriceUsd, teamYearUsd, FALLBACK_TEAM_YEAR_USD)

  useChainDefault()

  // Anyone can create a team, from any country, without applying.
  return (
    <>
      <Head
        title={'Create a team'}
        description={
          'Create a team in the MoonDAO network: a page, a shared treasury, and access to funding, talent and tools. Open to anyone, no application.'
        }
        image="https://ipfs.io/ipfs/QmX7FHDoRhsQ4Ube179qjCnvcVQqwJhVRRASUGLEeqwdh2"
      />
      <CreateTeam
        selectedChain={selectedChain}
        priceEth={displayedPriceEth}
        priceUsd={displayedPriceUsd}
      />
    </>
  )
}

export const getStaticProps: GetStaticProps<TeamPageProps> = async () => {
  const { readPublicYearlyUsd } = await import('@/lib/subscription/readPublicYearUsd')
  const yearly = await readPublicYearlyUsd()
  return {
    props: {
      teamYearUsd: yearly.teamYearUsd,
      teamYearEth: yearly.teamYearEth,
    },
    revalidate: 60,
  }
}
