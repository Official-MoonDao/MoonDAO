import { getMissionMinimumUsdGoal } from 'const/missionMilestones'
import Link from 'next/link'
import { useEffect, useMemo, type ReactNode } from 'react'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import { getIPFSGateway } from '@/lib/ipfs/gateway'
import useTotalFunding from '@/lib/juicebox/useTotalFunding'
import { formatLongDate, formatTimeUntilDeadline } from '@/lib/utils/dates'
import { truncateTokenValue } from '@/lib/utils/numbers'
import { Mission } from './MissionCard'
import MissionDescription from './MissionDescription'
import MissionFundingProgressBar from './MissionFundingProgressBar'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './Launch.module.css'
import missionStyles from './Mission.module.css'

export type MissionWideCardProps = {
  mission: Mission
  token?: { tradeable?: boolean; name?: string; symbol?: string }
  subgraphData?: { volume?: number; paymentsCount?: number }
  /** In wei. */
  fundingGoal: number
  deadline?: number
  missionImage?: File | string
  /** Links to the mission page, where people contribute. */
  contribute?: boolean
  /** Also shows the mission's story. */
  showMore?: boolean
  /** Before a mission has launched there is nothing raised to show. */
  onlyGoalStat?: boolean
}

function Stat({ label, value, note }: { label: string; value: ReactNode; note?: string }) {
  return (
    <div id="mission-stat-container">
      <dt>
        <span id="mission-stat-label">{label}</span>
      </dt>
      <dd id="mission-stat-value">{value}</dd>
      {note && <dd>{note}</dd>}
    </div>
  )
}

/** A mission on one card: its picture, name, goal and deadline. */
export default function MissionWideCard({
  mission,
  token,
  subgraphData,
  fundingGoal,
  deadline,
  missionImage,
  contribute,
  showMore,
  onlyGoalStat,
}: MissionWideCardProps) {
  const { ethPrice } = useETHPrice(1)
  const { totalFunding } = useTotalFunding(mission?.projectId)
  const minUsdGoal = getMissionMinimumUsdGoal(mission?.id)
  const goalInETH = fundingGoal / 1e18
  const raisedInETH = Number(totalFunding || 0) / 1e18
  const inDollars = (eth: number) =>
    ethPrice ? `About $${Math.round(eth * ethPrice).toLocaleString('en-US')}` : undefined

  const image = useMemo(
    () =>
      missionImage instanceof File
        ? URL.createObjectURL(missionImage)
        : missionImage || getIPFSGateway(mission?.metadata?.logoUri),
    [missionImage, mission?.metadata?.logoUri]
  )
  useEffect(() => {
    if (missionImage instanceof File) return () => URL.revokeObjectURL(image)
  }, [missionImage, image])

  return (
    <article id="link-frame" className={styles.preview}>
      <div id="content" className={styles.previewHead}>
        {image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt="" className={styles.previewArt} />
        )}
        <div>
          <h2 className={home.title}>{mission?.metadata?.name}</h2>
          <div className={styles.previewTagline}>{mission?.metadata?.tagline}</div>
        </div>
      </div>

      {!onlyGoalStat && subgraphData?.volume !== undefined && (
        <MissionFundingProgressBar
          fundingGoal={fundingGoal || 0}
          volume={subgraphData.volume / 1e18}
        />
      )}

      <dl className={styles.stats}>
        {!onlyGoalStat && raisedInETH > 0 && (
          <Stat
            label="Raised"
            value={`${truncateTokenValue(raisedInETH, 'ETH')} ETH`}
            note={inDollars(raisedInETH)}
          />
        )}
        {minUsdGoal != null ? (
          <Stat label="Goal" value={`$${minUsdGoal.toLocaleString('en-US')}`} />
        ) : (
          <Stat
            label="Goal"
            value={fundingGoal ? `${truncateTokenValue(goalInETH, 'ETH')} ETH` : 'Not known yet'}
            note={fundingGoal ? inDollars(goalInETH) : undefined}
          />
        )}
        {!!deadline && (
          <Stat
            label="Deadline"
            value={formatLongDate(new Date(deadline))}
            note={
              deadline > Date.now()
                ? `${formatTimeUntilDeadline(new Date(deadline)).toLowerCase()} left`
                : 'This day has passed'
            }
          />
        )}
        {token?.tradeable && token.name && (
          <Stat label="Token" value={token.name} note={token.symbol} />
        )}
        {!onlyGoalStat && subgraphData?.paymentsCount !== undefined && (
          <Stat label="Contributions" value={subgraphData.paymentsCount.toLocaleString('en-US')} />
        )}
      </dl>

      {showMore && mission?.metadata?.description && (
        <div className={`${styles.story} ${missionStyles.story}`}>
          <MissionDescription className="prose prose-invert" html={mission.metadata.description} />
        </div>
      )}

      {contribute && mission?.projectId && (
        <div>
          <Link href={`/mission/${mission.id}`} className={home.button}>
            Contribute
          </Link>
        </div>
      )}
    </article>
  )
}
