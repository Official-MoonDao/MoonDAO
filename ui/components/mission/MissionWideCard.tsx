import { getMissionMinimumUsdGoal, MISSION_MINIMUM_GOAL_TOOLTIP } from 'const/missionMilestones'
import Image from 'next/image'
import { useRouter } from 'next/router'
import { useEffect, useMemo, useState } from 'react'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import { getIPFSGateway } from '@/lib/ipfs/gateway'
import useTotalFunding from '@/lib/juicebox/useTotalFunding'
import { loadOwnerNft } from '@/lib/tableland/tableNft'
import { formatTimeUntilDeadline } from '@/lib/utils/dates'
import { truncateTokenValue } from '@/lib/utils/numbers'
import Card from '../layout/Card'
import StandardButton from '../layout/StandardButton'
import { Mission } from './MissionCard'
import MissionDescription from './MissionDescription'
import MissionFundingProgressBar from './MissionFundingProgressBar'
import MissionStat from './MissionStat'

export type MissionWideCardProps = {
  mission: Mission
  token: any
  subgraphData?: any
  fundingGoal: number
  contribute?: boolean
  stage?: number
  deadline?: number
  ruleset?: any
  missionImage?: File | string
  teamContract?: any
  selectedChain?: any
  jbDirectoryContract?: any
  editable?: boolean
  showMore?: boolean
  showMoreButton?: boolean
  learnMore?: boolean
  linkToMission?: boolean
  primaryTerminalAddress?: string
  compact?: boolean
  onClick?: () => void
  onlyGoalStat?: boolean
  youtubeVideo?: boolean
}

export default function MissionWideCard({
  mission,
  token,
  ruleset,
  stage,
  deadline,
  subgraphData,
  fundingGoal,
  missionImage,
  contribute,
  selectedChain,
  teamContract,
  showMore,
  showMoreButton = true,
  learnMore,
  linkToMission,
  primaryTerminalAddress,
  compact,
  onClick,
  onlyGoalStat,
  youtubeVideo,
}: MissionWideCardProps) {
  const router = useRouter()
  const [payModalEnabled, setPayModalEnabled] = useState(false)
  const [teamNFT, setTeamNFT] = useState<any>(null)

  const { data: ethPrice } = useETHPrice(1)
  const { totalFunding } = useTotalFunding(mission?.projectId)
  const minUsdGoal = getMissionMinimumUsdGoal(mission?.id)

  const duration = useMemo(() => {
    return deadline ? formatTimeUntilDeadline(new Date(deadline)) : undefined
  }, [deadline])

  useEffect(() => {
    const chain = teamContract?.chain
    if (!chain || mission?.teamId === undefined || mission?.teamId === null) return
    let cancelled = false
    loadOwnerNft(chain, mission.teamId)
      .then((nft) => {
        if (!cancelled) setTeamNFT(nft)
      })
      .catch((error) => {
        console.error('Error fetching team profile:', error)
        if (!cancelled) setTeamNFT(null)
      })
    return () => {
      cancelled = true
    }
  }, [teamContract, mission?.teamId])

  return (
    <>
      <Card
        variant="gradient"
        layout="wide"
        title={mission?.metadata?.name}
        subheader={mission?.metadata?.tagline}
        paragraph={
          <MissionDescription
            className="prose prose-invert max-w-none px-[32px] md:px-0"
            html={mission?.metadata?.description || ''}
          />
        }
        image={
          missionImage
            ? typeof missionImage === 'string'
              ? missionImage
              : URL.createObjectURL(missionImage)
            : getIPFSGateway(mission?.metadata?.logoUri)
        }
        secondaryImage={getIPFSGateway(teamNFT?.metadata?.image)}
        showMore={showMore}
        showMoreButton={showMoreButton}
        onClick={() => {
          if (onClick) onClick()
          else if (linkToMission) router.push(`/mission/${mission.id}`)
        }}
        fullParagraph={!compact}
      >
        <div className="w-full flex flex-col px-8 md:px-0 gap-6">
          <div className="w-full flex flex-col gap-4">
            {ethPrice && subgraphData?.volume > 0 && (
              <div className="bg-gradient-to-r from-[#51285C] to-[#6D3F79] text-white font-heading font-semibold py-2 px-4 md:px-6 rounded-full inline-flex items-start w-fit flex-col">
                <div className="flex items-center flex-wrap md:min-w-[200px]">
                  <Image
                    src="/assets/icon-raised-tokens.svg"
                    alt="Raised"
                    width={24}
                    height={24}
                    className="mr-2 flex-shrink-0"
                  />
                  <span className="mr-2 whitespace-nowrap">
                    {truncateTokenValue(Number(totalFunding || 0) / 1e18, 'ETH')}
                  </span>
                  <span className="text-sm md:text-base whitespace-nowrap">ETH RAISED</span>
                </div>
                <p className="font-[Lato] text-sm opacity-60 mt-1">{`($${Math.round(
                  (Number(totalFunding || 0) / 1e18) * ethPrice
                ).toLocaleString()} USD)`}</p>
              </div>
            )}
            {!onlyGoalStat && stage !== 3 && (
              <div className="w-full">
                <MissionFundingProgressBar
                  fundingGoal={fundingGoal || 0}
                  volume={subgraphData?.volume / 1e18 || 0}
                  compact={compact}
                />
              </div>
            )}
          </div>
          <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-6 items-start md:items-center">
            <div className="col-span-1">
              <MissionStat
                icon="/assets/target.png"
                label="Goal"
                value={
                  minUsdGoal != null
                    ? `$${minUsdGoal.toLocaleString('en-US')}`
                    : `${fundingGoal ? truncateTokenValue(fundingGoal / 1e18, 'ETH') : 0} ETH`
                }
                tooltip={
                  minUsdGoal != null
                    ? MISSION_MINIMUM_GOAL_TOOLTIP
                    : ethPrice
                    ? `~ $${Math.round((fundingGoal / 1e18) * ethPrice).toLocaleString()} USD`
                    : undefined
                }
              />
            </div>
            <div className="col-span-1">
              {duration && (
                <MissionStat
                  label={duration === 'PASSED' ? 'Status' : 'Deadline'}
                  value={
                    duration === 'PASSED' && stage === 3
                      ? 'Refunded'
                      : duration === 'PASSED'
                      ? 'Launched'
                      : duration
                  }
                  icon={
                    duration === 'PASSED'
                      ? '/assets/launchpad/status-icon.svg'
                      : '/assets/launchpad/clock.svg'
                  }
                />
              )}
            </div>
            {!onlyGoalStat && subgraphData?.paymentsCount !== undefined && (
              <div className="col-span-1">
                <MissionStat
                  label="Contributions"
                  value={subgraphData?.paymentsCount || 0}
                  icon="/assets/icon-contributions.svg"
                />
              </div>
            )}
            {learnMore && (
              <div className="col-span-1 md:col-span-1">
                <StandardButton
                  className={`gradient-2 rounded-full w-full md:w-auto ${
                    stage === 3 ? 'md:min-w-[225px]' : ''
                  }`}
                  hoverEffect={false}
                  onClick={(e: any) => {
                    e.preventDefault()
                    e.stopPropagation()
                    router.push(`/mission/${mission.id}`)
                  }}
                >
                  {stage === 3 ? 'Redemptions Available' : 'Learn More'}
                </StandardButton>
              </div>
            )}
          </div>
          {contribute && mission.projectId && (
            <StandardButton
              className="gradient-2 rounded-full w-full md:w-auto"
              hoverEffect={false}
              onClick={(e: any) => {
                e.preventDefault()
                e.stopPropagation()
                setPayModalEnabled(true)
              }}
            >
              Contribute
            </StandardButton>
          )}
        </div>
      </Card>
    </>
  )
}
