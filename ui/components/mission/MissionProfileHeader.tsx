import { DEFAULT_CHAIN_V5, OVERVIEW_FLIGHT_TERMS_AND_CONDITIONS_DOCS_URL } from 'const/config'
import { getMissionMinimumUsdGoal, getMissionTagline } from 'const/missionMilestones'
import Link from 'next/link'
import React, { ReactNode, useEffect, useMemo, useState } from 'react'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import type { MissionFundingStats } from '@/lib/mission/fetchMissionFundingStats'
import { formatUsdCompact, getMissionMilestoneFunding } from '@/lib/mission/milestoneProgress'
import {
  jbSubgraphVolumeToBigIntWei,
  weiBigintToEthNumber,
} from '@/lib/mission/useMissionRaisedProgress'
import { generatePrettyLink } from '@/lib/subscription/pretty-links'
import { truncateTokenValue } from '@/lib/utils/numbers'
import { useActiveAccount } from '@/lib/wallet/hooks'
import home from '@/components/home/citizen/CitizenHome.module.css'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import MissionDeadlineCountdown from './MissionDeadlineCountdown'
import MissionHero from './MissionHero'
import MissionRefundNotice from './MissionRefundNotice'
import styles from './Mission.module.css'

const usd = (amount: number) => `$${Math.round(amount).toLocaleString('en-US')}`

const shortDate = (ms: number) =>
  new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

const closingTime = (ms: number) =>
  new Date(ms).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'UTC',
    timeZoneName: 'short',
  })

function Fact({
  label,
  note,
  testId,
  children,
}: {
  label: string
  note?: ReactNode
  testId?: string
  children: ReactNode
}) {
  return (
    <div data-testid={testId}>
      <dt>{label}</dt>
      <dd>
        {children}
        {note && <span className={styles.factNote}>{note}</span>}
      </dd>
    </div>
  )
}

interface MissionProfileHeaderProps {
  mission: any
  teamNFT: any
  ruleset: any
  fundingGoal: number
  /** Undefined until the count is known, so an unread count never shows as zero. */
  paymentsCount?: number
  /** When the project was created, in unix seconds. */
  launchedAt?: number
  deadline: number | undefined
  duration: any
  deadlinePassed: boolean
  refundPeriodPassed: boolean
  refundPeriod: number | undefined
  stage: number
  token: any
  poolDeployerAddress: string | undefined
  isManager: boolean
  availableTokens: number
  availablePayouts: number
  sendReservedTokens: () => void
  sendPayouts: () => void
  deployLiquidityPool: () => void
  totalFunding: bigint
  balanceWei?: bigint | null
  /** Subgraph cumulative native volume (wei); terminal balance alone can read 0 after payouts. */
  subgraphVolume?: unknown
  isLoadingTotalFunding: boolean
  setMissionMetadataModalEnabled?: (enabled: boolean) => void
  setDeployTokenModalEnabled?: (enabled: boolean) => void
  contributeButton: React.ReactNode
  /** SSR-aggregated funding stats, only for the Overview Flight (mission 4). */
  overviewStats?: MissionFundingStats | null
  /** True only while the Overview Flight raise is wrapped up: the live bar, goal and
   *  deadline make way for the final counts and the seat procurement countdown. */
  overviewRaiseClosed?: boolean
}

/** The seat procurement countdown is separate from the on-chain refund window. */
const SEAT_PROCUREMENT_DAYS = 30
const SEAT_PROCUREMENT_MS = SEAT_PROCUREMENT_DAYS * 24 * 60 * 60 * 1000

const MissionProfileHeader = React.memo(
  ({
    mission,
    teamNFT,
    fundingGoal,
    paymentsCount,
    launchedAt,
    deadline,
    duration,
    deadlinePassed,
    refundPeriodPassed,
    refundPeriod,
    stage,
    token,
    poolDeployerAddress,
    isManager,
    availableTokens,
    availablePayouts,
    sendReservedTokens,
    sendPayouts,
    deployLiquidityPool,
    totalFunding,
    balanceWei,
    subgraphVolume,
    isLoadingTotalFunding,
    setMissionMetadataModalEnabled,
    setDeployTokenModalEnabled,
    contributeButton,
    overviewStats,
    overviewRaiseClosed,
  }: MissionProfileHeaderProps) => {
    const account = useActiveAccount()
    const { ethPrice } = useETHPrice(1, 'ETH_TO_USD')
    const hasPrice = !!ethPrice && ethPrice > 0

    const tagline = getMissionTagline(mission?.id, mission?.metadata?.tagline)
    const minUsdGoal = getMissionMinimumUsdGoal(mission?.id)
    const milestone = getMissionMilestoneFunding(mission?.id, balanceWei, ethPrice)
    const terminalWei = totalFunding ?? BigInt(0)
    const subgraphWei = jbSubgraphVolumeToBigIntWei(subgraphVolume)
    const onChainRaisedWei = terminalWei >= subgraphWei ? terminalWei : subgraphWei
    const onChainEthRaised = weiBigintToEthNumber(onChainRaisedWei)
    /** Neither the terminal nor the subgraph answered, so there is no amount to show. */
    const raisedUnknown = balanceWei === null && onChainRaisedWei === BigInt(0)

    const isOverviewMission = String(mission?.id) === '4'
    const isOverviewRaiseClosed = isOverviewMission && !!overviewRaiseClosed

    const stageNumber = Number(stage)
    const isOpen = !deadlinePassed && stageNumber !== 3 && stageNumber !== 4
    const hasDeadline = deadline != null && deadline > 0

    /** Set after mount, so the server's clock never ends up in the page. */
    const [now, setNow] = useState<number | null>(null)
    useEffect(() => {
      if (!isOverviewRaiseClosed || deadline == null || deadline <= 0) return
      setNow(Date.now())
      const id = window.setInterval(() => setNow(Date.now()), 60_000)
      return () => window.clearInterval(id)
    }, [isOverviewRaiseClosed, deadline])

    const seatProcurement = useMemo(() => {
      if (!isOverviewRaiseClosed || deadline == null || deadline <= 0) return null
      const endMs = deadline + SEAT_PROCUREMENT_MS
      const endLabel = new Date(endMs).toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
      const periodElapsed = now != null && now >= endMs
      let countdownLabel: string | null = null
      if (now != null && !periodElapsed) {
        const totalMinutes = Math.floor(Math.max(0, endMs - now) / 60_000)
        const days = Math.floor(totalMinutes / (60 * 24))
        const hours = Math.floor((totalMinutes % (60 * 24)) / 60)
        const minutes = totalMinutes % 60
        countdownLabel =
          days >= 1 ? `${days}d ${hours}h` : hours >= 1 ? `${hours}h ${minutes}m` : `${minutes}m`
      }
      return { endLabel, periodElapsed, countdownLabel }
    }, [isOverviewRaiseClosed, deadline, now])

    /** The median pay-in at today's ETH price, like the other USD figures here. */
    const overviewMedianUsd = useMemo(() => {
      if (!overviewStats || !ethPrice || ethPrice <= 0) return null
      try {
        return weiBigintToEthNumber(BigInt(overviewStats.medianAmountWei || '0')) * ethPrice
      } catch {
        return 0
      }
    }, [overviewStats, ethPrice])

    const contributions =
      isOverviewRaiseClosed && overviewStats?.totalContributions != null
        ? overviewStats.totalContributions
        : paymentsCount

    const goalEth = fundingGoal / 1e18
    const rawProgress = milestone
      ? milestone.segment?.progressPercent
      : raisedUnknown || !fundingGoal
      ? undefined
      : (onChainEthRaised / goalEth) * 100
    const progress =
      rawProgress != null && Number.isFinite(rawProgress)
        ? Math.min(100, Math.max(0, rawProgress))
        : null
    const progressLabel =
      progress == null
        ? null
        : `${progress > 0 && progress < 1 ? progress.toFixed(2) : Math.floor(progress)}%`

    const teamName = teamNFT?.metadata?.name
    const headline = isLoadingTotalFunding ? (
      <span className={styles.skeleton} role="status" aria-label="Loading the amount raised" />
    ) : milestone ? (
      <>
        <strong>
          {milestone.combinedUsd == null
            ? 'Estimate unavailable'
            : `≈${usd(milestone.combinedUsd)}`}
        </strong>
        {minUsdGoal != null && !isOverviewRaiseClosed ? (
          <span>toward the {usd(minUsdGoal)} milestone</span>
        ) : (
          <span>raised and committed</span>
        )}
      </>
    ) : raisedUnknown ? (
      <span>The amount raised is unavailable right now.</span>
    ) : (
      <>
        <strong>
          {hasPrice
            ? usd(onChainEthRaised * ethPrice)
            : `${truncateTokenValue(onChainEthRaised, 'ETH')} ETH`}
        </strong>
        <span>
          raised
          {hasPrice && ` (${truncateTokenValue(onChainEthRaised, 'ETH')} ETH)`}
        </span>
      </>
    )

    const managerButton = `${home.ghost} !text-white !text-base !min-h-[2.75rem]`

    return (
      <MissionHero
        name={mission?.metadata?.name}
        tagline={tagline}
        image={mission?.metadata?.logoUri}
        meta={
          teamName || isManager ? (
            <>
              {teamName && (
                <p>
                  {launchedAt ? `Launched ${shortDate(launchedAt * 1000)} by ` : 'By '}
                  <Link
                    href={`/team/${generatePrettyLink(teamName)}`}
                    className={styles.inlineLink}
                  >
                    {teamName}
                  </Link>
                </p>
              )}
              {isManager && setMissionMetadataModalEnabled && (
                <button
                  type="button"
                  className={styles.small}
                  onClick={() => setMissionMetadataModalEnabled(true)}
                >
                  Edit mission
                </button>
              )}
            </>
          ) : undefined
        }
      >
        <div>
          <p className={styles.raised}>{headline}</p>
          {!isOverviewRaiseClosed && progress != null && (
            <div className="mt-3">
              <div
                className={styles.bar}
                role="progressbar"
                aria-label={
                  milestone ? 'Progress toward the milestone' : 'Progress toward the goal'
                }
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.floor(progress)}
              >
                <div className={styles.barFill} style={{ width: `${progress}%` }} />
              </div>
              <p className={styles.barNote}>
                <strong>{progressLabel}</strong>
                {milestone?.caption && <span>{milestone.caption}</span>}
              </p>
            </div>
          )}
          {!isOverviewRaiseClosed && milestone && (
            <ul className={styles.steps} aria-label="Milestones">
              {[...milestone.steps]
                .sort((a, b) => a.usd - b.usd)
                .map((step) => (
                  <li key={`${step.usd}-${step.label}`}>
                    <strong>{formatUsdCompact(step.usd)}</strong>
                    {milestone.combinedUsd != null && milestone.combinedUsd >= step.usd
                      ? ' reached: '
                      : ': '}
                    {step.label}
                  </li>
                ))}
            </ul>
          )}
        </div>

        {isOverviewRaiseClosed && (
          <div data-testid="overview-contributions-closed-banner" className={styles.notice}>
            <p>
              <strong>Contributions are now closed.</strong> The Overview Flight raise has wrapped
              up, so no further contributions are being accepted.
            </p>
          </div>
        )}

        {isOverviewRaiseClosed && seatProcurement && (
          <div data-testid="overview-seat-procurement-panel" className={styles.notice}>
            <dl className={`${styles.facts} mb-3`}>
              <Fact label="Seat Procurement Period">
                {seatProcurement.periodElapsed
                  ? 'Period Closed'
                  : `Ends ${seatProcurement.endLabel}`}
              </Fact>
              {!seatProcurement.periodElapsed && (
                <Fact label="Time remaining">
                  <span data-testid="overview-seat-procurement-countdown">
                    {seatProcurement.countdownLabel ?? '\u2014'}
                  </span>
                </Fact>
              )}
            </dl>
            <p>
              {seatProcurement.periodElapsed
                ? `The ${SEAT_PROCUREMENT_DAYS}-day seat procurement period has ended.`
                : `Frank's team has ${SEAT_PROCUREMENT_DAYS} days from the close of the raise to secure a confirmed seat to space.`}{' '}
              This period is separate from any refund window. If a seat cannot be secured, check the{' '}
              <Link
                href={OVERVIEW_FLIGHT_TERMS_AND_CONDITIONS_DOCS_URL}
                className={styles.inlineLink}
              >
                Overview Flight Terms and Conditions
              </Link>{' '}
              for refund eligibility and timing.
            </p>
          </div>
        )}

        <dl
          className={styles.facts}
          data-testid={isOverviewRaiseClosed ? 'overview-stats-row' : undefined}
        >
          {milestone && (
            <>
              <Fact label="Held on-chain">
                {milestone.heldEth == null
                  ? 'Balance unavailable'
                  : `${milestone.heldEth.toLocaleString('en-US', {
                      maximumSignificantDigits: 6,
                    })} ETH${milestone.heldUsd == null ? '' : ` (≈${usd(milestone.heldUsd)})`}`}
              </Fact>
              <Fact label="Off-chain commitments">{usd(milestone.committedUsd)}</Fact>
            </>
          )}

          {!isOverviewRaiseClosed && !milestone && !!fundingGoal && (
            <Fact label="Goal" note={hasPrice ? `≈${usd(goalEth * ethPrice)}` : undefined}>
              {+goalEth.toFixed(3)} ETH
            </Fact>
          )}

          {!isOverviewRaiseClosed &&
            (stageNumber === 3 ? (
              <Fact
                label="Status"
                note={
                  deadlinePassed && hasDeadline ? `Raise closed ${shortDate(deadline)}` : undefined
                }
              >
                Refunds open
              </Fact>
            ) : refundPeriodPassed || stageNumber === 4 ? (
              <Fact label="Status" note={hasDeadline ? shortDate(deadline) : undefined}>
                Closed
              </Fact>
            ) : deadlinePassed ? (
              <Fact label="Closed">{hasDeadline ? shortDate(deadline) : '\u2014'}</Fact>
            ) : isOverviewMission ? (
              // This raise runs without a meaningful closing date, so a countdown would mislead.
              <Fact label="Deadline">Open</Fact>
            ) : hasDeadline ? (
              <Fact label="Deadline" note={closingTime(deadline)}>
                <MissionDeadlineCountdown deadline={deadline} />
              </Fact>
            ) : (
              <Fact label="Deadline">{duration || 'None set'}</Fact>
            ))}

          <Fact label="Contributions">
            {contributions == null ? (
              <span aria-label="Not available yet">{'\u2014'}</span>
            ) : (
              contributions.toLocaleString('en-US')
            )}
          </Fact>

          {isOverviewRaiseClosed && (
            <Fact label="Unique Backers" testId="overview-unique-backers">
              {overviewStats?.uniqueBackers != null
                ? overviewStats.uniqueBackers.toLocaleString('en-US')
                : '\u2014'}
            </Fact>
          )}

          {isOverviewRaiseClosed && (
            <Fact label="Median Contribution" testId="overview-median-contribution">
              {overviewMedianUsd == null
                ? '\u2014'
                : overviewMedianUsd > 0 && overviewMedianUsd < 1
                ? `$${overviewMedianUsd.toFixed(2)}`
                : usd(overviewMedianUsd)}
            </Fact>
          )}
        </dl>

        {(contributeButton || (account && isManager)) && (
          <div className={styles.heroActions}>
            {contributeButton}
            {account && isManager && (
              <>
                {deadlinePassed && stageNumber !== 3 && (
                  <>
                    <PrivyWeb3Button
                      requiredChain={DEFAULT_CHAIN_V5}
                      noGradient
                      noPadding
                      className={managerButton}
                      label="Send reserved tokens"
                      action={sendReservedTokens}
                      isDisabled={!availableTokens}
                    />
                    <PrivyWeb3Button
                      requiredChain={DEFAULT_CHAIN_V5}
                      noGradient
                      noPadding
                      className={managerButton}
                      label="Send payouts"
                      action={sendPayouts}
                      isDisabled={!availablePayouts}
                    />
                    {stage === 2 && (
                      <PrivyWeb3Button
                        requiredChain={DEFAULT_CHAIN_V5}
                        noGradient
                        noPadding
                        className={managerButton}
                        label="Deploy liquidity"
                        action={deployLiquidityPool}
                        isDisabled={!poolDeployerAddress}
                      />
                    )}
                  </>
                )}
                {setDeployTokenModalEnabled && !token?.tokenAddress && (
                  <button
                    type="button"
                    id="deploy-token-button"
                    className={managerButton}
                    onClick={() => setDeployTokenModalEnabled(true)}
                  >
                    Deploy token
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {!isOverviewRaiseClosed && isOpen && (
          <div className={styles.terms}>
            <MissionRefundNotice
              refundPeriod={refundPeriod}
              isOverviewMission={isOverviewMission}
            />
            {isOverviewMission && (
              <Link
                href={OVERVIEW_FLIGHT_TERMS_AND_CONDITIONS_DOCS_URL}
                className={`${styles.inlineLink} inline-flex min-h-[2.75rem] items-center`}
              >
                Overview Flight Terms and Conditions
              </Link>
            )}
          </div>
        )}
      </MissionHero>
    )
  }
)

MissionProfileHeader.displayName = 'MissionProfileHeader'

export default MissionProfileHeader
