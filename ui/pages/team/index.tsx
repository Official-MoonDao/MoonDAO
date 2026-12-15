import { useRouter } from 'next/router'
import { useCallback, useContext } from 'react'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import Head from '@/components/layout/Head'
import CreateTeam from '@/components/onboarding/CreateTeam'

export default function TeamJoin() {
  const { selectedChain } = useContext(ChainContextV5)
  const router = useRouter()

  // Ensure default chain settings
  useChainDefault()

  const handleExitFlow = useCallback(
    (tier?: 'team' | 'citizen' | null) => {
      if (!tier) {
        router.push('/')
      }
    },
    [router]
  )

  return (
    <>
      <Head
        title={'Create a Team'}
        description={
          'Create a Team within the Space Acceleration Network to connect your organization with funding, talent, and tools.'
        }
        image="https://ipfs.io/ipfs/QmX7FHDoRhsQ4Ube179qjCnvcVQqwJhVRRASUGLEeqwdh2"
      />
      <CreateTeam selectedChain={selectedChain} setSelectedTier={handleExitFlow} />
    </>
  )
}
