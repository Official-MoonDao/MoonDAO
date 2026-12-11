import { useContext, useState } from 'react'
import { useTeamMintOpen } from '@/lib/subscription/citizenCheckout'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import Container from '@/components/layout/Container'
import ContentLayout from '@/components/layout/ContentLayout'
import Head from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import ApplyModal from '@/components/onboarding/ApplyModal'
import CreateTeam from '@/components/onboarding/CreateTeam'
import TeamTier from '@/components/onboarding/TeamTier'

export default function TeamJoin() {
  const { selectedChain } = useContext(ChainContextV5)

  const [selectedTier, setSelectedTier] = useState<'team' | 'citizen'>()
  const [applyModalEnabled, setApplyModalEnabled] = useState(false)
  // When team creation is open to everyone there is nothing to gate, so skip
  // the intro card and open the flow directly. Whitelist-only mode keeps it.
  const teamMintOpen = useTeamMintOpen()
  const [flowDismissed, setFlowDismissed] = useState(false)

  // Ensure default chain settings
  useChainDefault()

  const head = (
    <Head
      title={'Create a Team'}
      description={
        'Create a Team within the Space Acceleration Network to connect your organization with funding, talent, and tools.'
      }
      image="https://ipfs.io/ipfs/QmX7FHDoRhsQ4Ube179qjCnvcVQqwJhVRRASUGLEeqwdh2"
    />
  )

  if (selectedTier === 'team' || (teamMintOpen && !flowDismissed)) {
    return (
      <CreateTeam
        selectedChain={selectedChain}
        setSelectedTier={(tier: 'team' | 'citizen' | undefined) => {
          setSelectedTier(tier)
          if (!tier) setFlowDismissed(true)
        }}
      />
    )
  }

  return (
    <div className="animate-fadeIn flex flex-col items-center">
      {head}
      <Container>
        <ContentLayout
          header="Create a Team"
          mainPadding
          mode="compact"
          popOverEffect={false}
          isProfile
          preFooter={
            <>
              <NoticeFooter
                defaultTitle="Need Help?"
                defaultDescription="Submit a ticket in the support channel on MoonDAO's Discord!"
                defaultButtonText="Submit a Ticket"
                defaultButtonLink="https://moondao.com/discord"
              />
            </>
          }
        >
          {/* Apply Modal for teams */}
          {applyModalEnabled && <ApplyModal type="team" setEnabled={setApplyModalEnabled} />}

          {/* Use the TeamTier component to display team tier */}
          <div className="flex flex-col">
            <div className="mb-10 z-50 flex flex-col">
              <TeamTier setSelectedTier={setSelectedTier} />
            </div>
          </div>
        </ContentLayout>
      </Container>
    </div>
  )
}
