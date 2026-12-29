import JBV5Controller from 'const/abis/JBV5Controller.json'
import JBV5Directory from 'const/abis/JBV5Directory.json'
import JBV5Tokens from 'const/abis/JBV5Tokens.json'
import MissionCreator from 'const/abis/MissionCreator.json'
import MissionTableABI from 'const/abis/MissionTable.json'
import { DEFAULT_CHAIN_V5, FEATURED_MISSION } from 'const/config'
import {
  JBV5_CONTROLLER_ADDRESS,
  JBV5_DIRECTORY_ADDRESS,
  JBV5_TOKENS_ADDRESS,
  MISSION_CREATOR_ADDRESSES,
  MISSION_TABLE_ADDRESSES,
} from 'const/config'
import {
  getMissionMinimumUsdGoal,
  getMissionTagline,
  MISSION_MINIMUM_GOAL_TOOLTIP,
} from 'const/missionMilestones'
import JuiceProviders from '@/lib/juicebox/JuiceProviders'
import useMissionData from '@/lib/mission/useMissionData'
import useMissionRaisedProgress from '@/lib/mission/useMissionRaisedProgress'
import { getChainSlug } from '@/lib/thirdweb/chain'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { truncateTokenValue } from '@/lib/utils/numbers'
import DirectoryImage from '@/components/directory/DirectoryImage'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import styles from '@/components/launchpad/Launchpad.module.css'
import Tooltip from '@/components/layout/Tooltip'
import MissionFundingBreakdown from '@/components/mission/MissionFundingBreakdown'

function FeaturedMissionSectionInner({ missions, featuredMissionData }: any) {
  const selectedChain = DEFAULT_CHAIN_V5
  const chainSlug = getChainSlug(selectedChain)

  const missionTableContract = useContract({
    address: MISSION_TABLE_ADDRESSES[chainSlug],
    abi: MissionTableABI,
    chain: selectedChain,
  })

  const missionCreatorContract = useContract({
    address: MISSION_CREATOR_ADDRESSES[chainSlug],
    abi: MissionCreator.abi,
    chain: selectedChain,
  })

  const jbControllerContract = useContract({
    address: JBV5_CONTROLLER_ADDRESS,
    abi: JBV5Controller.abi,
    chain: selectedChain,
  })

  const jbDirectoryContract = useContract({
    address: JBV5_DIRECTORY_ADDRESS,
    abi: JBV5Directory.abi,
    chain: selectedChain,
  })

  const jbTokensContract = useContract({
    address: JBV5_TOKENS_ADDRESS,
    abi: JBV5Tokens.abi,
    chain: selectedChain,
  })

  const featuredMission =
    featuredMissionData?.mission ||
    (FEATURED_MISSION ? missions?.find((m: any) => String(m.id) === FEATURED_MISSION!.id) : null) ||
    missions?.[0] ||
    null

  const { subgraphData: featuredMissionSubgraphData, fundingGoal: featuredMissionFundingGoal } =
    useMissionData({
      mission: featuredMission,
      missionTableContract,
      missionCreatorContract,
      jbControllerContract,
      jbDirectoryContract,
      jbTokensContract,
      projectMetadata: featuredMissionData?.projectMetadata,
      _stage: featuredMissionData?._stage,
      _deadline: featuredMissionData?._deadline,
      _refundPeriod: featuredMissionData?._refundPeriod,
      _primaryTerminalAddress: featuredMissionData?._primaryTerminalAddress,
      _token: featuredMissionData?._token,
      _fundingGoal: featuredMissionData?._fundingGoal,
      _ruleset: featuredMissionData?._ruleset,
    })

  const {
    raisedUsd,
    milestoneFunding,
    milestoneProgressPercent,
    milestoneCaption,
    isLoading: isLoadingRaised,
  } = useMissionRaisedProgress({
    projectId: featuredMission?.projectId,
    missionId: featuredMission?.id,
    subgraphVolume: featuredMissionSubgraphData?.volume,
  })

  if (!featuredMission) {
    return null
  }

  const minUsdGoal = getMissionMinimumUsdGoal(featuredMission?.id)
  const tagline = getMissionTagline(featuredMission.id, featuredMission.metadata?.tagline)

  const name = featuredMission.metadata?.name || 'Featured mission'
  const team = featuredMission.team?.metadata?.name
  const progress = milestoneProgressPercent != null ? Math.floor(milestoneProgressPercent) : null

  return (
    <JuiceProviders projectId={featuredMission.projectId || 0} selectedChain={selectedChain}>
      <section id="featured-mission" className={styles.section} aria-labelledby="featured-title">
        <div className={styles.featured}>
          <div className={styles.picture}>
            <DirectoryImage
              src={featuredMission.metadata?.logoUri}
              name={name}
              sizes="(max-width: 899px) 100vw, 45vw"
            />
          </div>
          <div className={styles.featuredText}>
            <div>
              <p className={styles.note}>Featured mission{team ? ` by ${team}` : ''}</p>
              <h2 id="featured-title" className={home.title} data-testid="mission-featured-title">
                {name}
              </h2>
              {tagline && <p className={`${styles.note} mt-3`}>{tagline}</p>}
            </div>

            {milestoneFunding && <MissionFundingBreakdown funding={milestoneFunding} />}

            <dl className={styles.stats}>
              {!milestoneFunding && (
                <div>
                  <dt>Raised</dt>
                  <dd>
                    {isLoadingRaised || raisedUsd == null
                      ? '–'
                      : `$${Math.round(raisedUsd).toLocaleString('en-US')}`}
                  </dd>
                </div>
              )}
              {(minUsdGoal != null || featuredMissionFundingGoal > 0) && (
                <div>
                  <dt className="flex items-center gap-2">
                    {minUsdGoal != null ? 'Milestone' : 'Goal'}
                    {minUsdGoal != null && (
                      <Tooltip compact text={MISSION_MINIMUM_GOAL_TOOLTIP}>
                        ?
                      </Tooltip>
                    )}
                  </dt>
                  <dd>
                    {minUsdGoal != null
                      ? `$${minUsdGoal.toLocaleString('en-US')}`
                      : `${truncateTokenValue(featuredMissionFundingGoal / 1e18, 'ETH')} ETH`}
                  </dd>
                </div>
              )}
              {featuredMissionSubgraphData?.paymentsCount != null && (
                <div>
                  <dt>Contributions</dt>
                  <dd>
                    {Number(featuredMissionSubgraphData.paymentsCount).toLocaleString('en-US')}
                  </dd>
                </div>
              )}
            </dl>

            {progress != null && (
              <div>
                <p className={styles.trackHead}>
                  <span>{milestoneFunding ? 'Combined progress' : 'Progress'}</span>
                  <span>{progress}%</span>
                </p>
                <div className={styles.track} aria-hidden>
                  <div style={{ width: `${Math.min(100, progress)}%` }} />
                </div>
                {milestoneCaption && <p className={`${styles.note} mt-2`}>{milestoneCaption}</p>}
              </div>
            )}

            <div>
              <CitizenButton href={`/mission/${featuredMission.id}`}>See the mission</CitizenButton>
            </div>
          </div>
        </div>
      </section>
    </JuiceProviders>
  )
}

export default function FeaturedMissionSection(props: any) {
  if (!FEATURED_MISSION) return null
  return <FeaturedMissionSectionInner {...props} />
}
