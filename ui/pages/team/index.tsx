import type { GetStaticProps } from 'next'
import { useContext } from 'react'
import { yearQuote, type YearQuote } from '@/lib/subscription/publicYearPrice'
import useYearQuote from '@/lib/subscription/useYearQuote'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import Head from '@/components/layout/Head'
import CreateTeam from '@/components/onboarding/CreateTeam'

type TeamPageProps = {
  serverQuote?: YearQuote
}

export default function TeamJoin({ serverQuote }: TeamPageProps) {
  const { selectedChain } = useContext(ChainContextV5)
  const quote = useYearQuote('team', serverQuote)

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
        priceEth={quote.yearEth}
        priceUsd={quote.yearUsd}
        pricePending={quote.pending}
      />
    </>
  )
}

export const getStaticProps: GetStaticProps<TeamPageProps> = async () => {
  const { readPublicYearlyUsd } = await import('@/lib/subscription/readPublicYearUsd')
  const yearly = await readPublicYearlyUsd()
  return {
    props: {
      serverQuote: yearQuote(yearly.teamYearEth, yearly.ethUsd),
    },
    revalidate: 60,
  }
}
