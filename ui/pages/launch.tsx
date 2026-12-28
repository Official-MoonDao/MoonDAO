import { usePrivy } from '@privy-io/react-auth'
import HatsABI from 'const/abis/Hats.json'
import JBV5Controller from 'const/abis/JBV5Controller.json'
import MissionCreator from 'const/abis/MissionCreator.json'
import TeamABI from 'const/abis/Team.json'
import {
  DEFAULT_CHAIN_V5,
  HATS_ADDRESS,
  JBV5_CONTROLLER_ADDRESS,
  MISSION_CREATOR_ADDRESSES,
  MISSION_TABLE_ADDRESSES,
  TEAM_ADDRESSES,
} from 'const/config'
import { GetStaticProps, GetStaticPropsResult } from 'next'
import { useContext, useMemo } from 'react'
import { useActiveAccount } from 'thirdweb/react'
import { useTeamWearer } from '@/lib/hats/useTeamWearer'
import { fetchFeaturedMissionData } from '@/lib/launchpad/fetchFeaturedMission'
import { fetchMissions } from '@/lib/launchpad/fetchMissions'
import { FeaturedMissionData, Mission } from '@/lib/launchpad/types'
import { useLaunchStatus } from '@/lib/launchpad/useLaunchStatus'
import { useLaunchpadAccess } from '@/lib/launchpad/useLaunchpadAccess'
import { useTeamManagerCheck } from '@/lib/launchpad/useTeamManagerCheck'
import { getLinkedEvmAddresses } from '@/lib/privy/linkedEvmAddresses'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import useContract from '@/lib/thirdweb/hooks/useContract'
import DirectoryShell from '@/components/directory/DirectoryShell'
import FeaturedMissionSection from '@/components/home/FeaturedMissionSection'
import home from '@/components/home/citizen/CitizenHome.module.css'
import LaunchCta from '@/components/launchpad/LaunchCta'
import styles from '@/components/launchpad/Launchpad.module.css'
import LaunchpadFAQ from '@/components/launchpad/LaunchpadFAQ'
import LaunchpadMissions from '@/components/launchpad/LaunchpadMissions'
import LaunchpadHowItWorks from '@/components/launchpad/howItWorks/LaunchpadHowItWorks'
import Head from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import CreateMission from '@/components/mission/CreateMission'

type LaunchProps = {
  missions: Mission[]
  featuredMissionData: FeaturedMissionData | null
}

export default function Launch({ missions, featuredMissionData }: LaunchProps) {
  const account = useActiveAccount()
  const address = account?.address
  const { user } = usePrivy()
  const wearerAddresses = useMemo(
    () => getLinkedEvmAddresses(user, account?.address),
    [user, account?.address]
  )
  const { selectedChain } = useContext(ChainContextV5)
  const chainSlug = getChainSlug(selectedChain)

  const teamContract = useContract({
    address: TEAM_ADDRESSES[chainSlug],
    chain: selectedChain,
    abi: TeamABI as any,
  })

  const missionCreatorContract = useContract({
    address: MISSION_CREATOR_ADDRESSES[chainSlug],
    chain: selectedChain,
    abi: MissionCreator.abi as any,
  })

  const hatsContract = useContract({
    address: HATS_ADDRESS,
    chain: selectedChain,
    abi: HatsABI as any,
  })

  const { userTeams, isLoading: userTeamsLoading } = useTeamWearer(
    teamContract,
    selectedChain,
    wearerAddresses
  )

  const { userTeamsAsManager, isLoading: userTeamsAsManagerLoading } = useTeamManagerCheck(
    teamContract,
    userTeams,
    userTeamsLoading
  )

  const { hasAccess: citizenHasAccess } = useLaunchpadAccess(
    userTeamsAsManager,
    userTeamsAsManagerLoading
  )

  const { status, setStatus, handleCreateMission } = useLaunchStatus(userTeamsAsManager)

  if (status === 'create' && citizenHasAccess) {
    return (
      <CreateMission
        selectedChain={selectedChain}
        missionCreatorContract={missionCreatorContract}
        teamContract={teamContract}
        hatsContract={hatsContract}
        setStatus={setStatus}
        userTeams={userTeams}
        userTeamsAsManager={userTeamsAsManager}
        userTeamsAsManagerLoading={userTeamsLoading || userTeamsAsManagerLoading}
      />
    )
  }

  const launchCta = (
    <LaunchCta citizenHasAccess={citizenHasAccess} onLaunchClick={handleCreateMission} />
  )

  return (
    <>
      <Head
        title="Launchpad"
        description="Crowdfund a space mission. Set a goal and a deadline, take contributions by card or digital wallet, and choose whether to enable refunds."
      />
      <DirectoryShell
        title="Launchpad"
        intro="Crowdfund a space mission, in the open."
        artwork="/assets/home-print/launch-land.webp"
        focus="50% 88%"
        details={<div className={styles.cta}>{launchCta}</div>}
      >
        <div className={styles.content}>
          <FeaturedMissionSection missions={missions} featuredMissionData={featuredMissionData} />
          <LaunchpadMissions missions={missions} />
          <LaunchpadHowItWorks />
          <LaunchpadFAQ />
          <section aria-labelledby="launch-yours">
            <h2 id="launch-yours" className={`${home.title} ${styles.sectionTitle}`}>
              Have a mission in mind?
            </h2>
            <p className={`${styles.note} mb-6`}>
              Teams in the Space Acceleration Network can launch a mission today.
            </p>
            {launchCta}
          </section>
        </div>
      </DirectoryShell>
      <NoticeFooter isFullwidth />
    </>
  )
}

export const getStaticProps: GetStaticProps = async (): Promise<
  GetStaticPropsResult<LaunchProps>
> => {
  try {
    const chain = DEFAULT_CHAIN_V5
    const chainSlug = getChainSlug(chain)

    const missions = await fetchMissions(
      chain,
      chainSlug,
      MISSION_TABLE_ADDRESSES[chainSlug],
      JBV5_CONTROLLER_ADDRESS
    )

    const featuredMissionData = await fetchFeaturedMissionData(
      missions,
      chain,
      chainSlug,
      JBV5_CONTROLLER_ADDRESS,
      JBV5Controller.abi as any
    )

    return {
      props: {
        missions,
        featuredMissionData,
      },
      revalidate: 60,
    }
  } catch (error) {
    console.error('Error in getStaticProps:', error)

    return {
      props: {
        missions: [],
        featuredMissionData: null,
      },
      revalidate: 10,
    }
  }
}
