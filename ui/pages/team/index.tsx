import type { GetStaticProps } from 'next'
import { useRouter } from 'next/router'
import { useCallback, useContext } from 'react'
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
  const router = useRouter()
  const livePriceEth = usePublicYearEth('team')
  const { data: livePriceUsd } = useETHPrice(livePriceEth ?? 0, 'ETH_TO_USD')

  const displayedPriceEth = livePriceEth ?? teamYearEth ?? null
  const displayedPriceUsd = displayedYearUsd(livePriceUsd, teamYearUsd, FALLBACK_TEAM_YEAR_USD)

  useChainDefault()

  // Anyone can create a Team without applying. Open the Team creation wizard
  // directly rather than gating behind an intro card or application modal.
  const handleExitFlow = useCallback(
    (tier?: 'team' | 'citizen' | null) => {
      if (!tier) {
        router.push('/join')
      }
    },
    [router]
  )

  return (
    <>
      <Head
        title={'Create a Team'}
        description={
          'Create a Team within the Space Acceleration Network to connect your organization with funding, talent, and tools. Open to any team with no application required.'
        }
        image="https://ipfs.io/ipfs/QmX7FHDoRhsQ4Ube179qjCnvcVQqwJhVRRASUGLEeqwdh2"
      />
      <CreateTeam
        selectedChain={selectedChain}
        setSelectedTier={handleExitFlow}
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
