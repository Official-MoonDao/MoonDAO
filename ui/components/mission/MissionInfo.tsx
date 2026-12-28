import { OVERVIEW_TOKEN_ADDRESS } from 'const/config'
import { getMissionDescription, getMissionSocialLink } from 'const/missionMilestones'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'
import { ReactNode, RefObject } from 'react'
import type { LeaderboardEntry } from '@/lib/overview-delegate/leaderboard'
import { extractVideoId } from '@/lib/townhall/youtube'
import { useShallowQueryRoute } from '@/lib/utils/hooks'
import home from '@/components/home/citizen/CitizenHome.module.css'
import MissionActivityList from './MissionActivityList'
import MissionContributorTiersPanel from './MissionContributorTiersPanel'
import MissionFlyWithFrankExplainer from './MissionFlyWithFrankExplainer'
import MissionPayRedeem, { MissionPayRedeemProps } from './MissionPayRedeem'
import MissionSocialLinks from './MissionSocialLinks'
import MissionTokenInfo from './MissionTokenInfo'
import OverviewDelegateVote from './OverviewDelegateVote'
import styles from './Mission.module.css'

const MissionTimelineChart = dynamic(() => import('./MissionTimelineChart'), {
  ssr: false,
  loading: () => <div className="h-[400px]" />,
})

export type MissionInfoTabType = 'activity' | 'about' | 'tokenomics' | 'leaderboard'

const TAB_LABELS: Record<MissionInfoTabType, string> = {
  about: 'About',
  leaderboard: 'Fly with Frank',
  activity: 'Activity',
  tokenomics: 'Token',
}

type MissionInfoProps = {
  selectedChain: any
  mission: any
  subgraphData: any
  token: any
  points: any[]
  isLoadingPoints: boolean
  pointsFailed?: boolean
  range: number
  setRange: (range: any) => void
  /** Everything the contribution form needs. */
  payRedeemProps: MissionPayRedeemProps & { onNeedAmount: () => void }
  panelRef?: RefObject<HTMLDivElement>
  /** Stands in for the form when it can't be offered. */
  panelNotice?: ReactNode
  /** The raise is open and has somewhere to pay into. */
  canContribute: boolean
  /** Pre-fetched $OVERVIEW leaderboard, only for the Overview Flight (mission 4).
   *  Without it there is no "Fly with Frank" tab. */
  _overviewLeaderboard?: LeaderboardEntry[]
  /** Live $OVERVIEW backing needed to enter the top 25. */
  _overviewTop25Threshold?: number | null
  /** How many candidates are ranked. */
  _overviewRankedCount?: number
}

/** A mission's contribution form and its tabs. */
export default function MissionInfo({
  selectedChain,
  mission,
  subgraphData,
  token,
  points,
  isLoadingPoints,
  pointsFailed,
  range,
  setRange,
  payRedeemProps,
  panelRef,
  panelNotice,
  canContribute,
  _overviewLeaderboard,
  _overviewTop25Threshold,
  _overviewRankedCount,
}: MissionInfoProps) {
  const router = useRouter()
  const shallowQueryRoute = useShallowQueryRoute()

  const tabs: MissionInfoTabType[] = Array.isArray(_overviewLeaderboard)
    ? ['about', 'leaderboard', 'activity', 'tokenomics']
    : ['about', 'activity', 'tokenomics']

  // The address decides the tab, so links and the back button always agree with the page.
  const tab = tabs.find((t) => t === router.query.tab) ?? 'about'

  const selectTab = (next: MissionInfoTabType) => {
    if (next === tab) return
    // Drop empty leftovers from the address, keep everything else.
    const query = Object.fromEntries(
      Object.entries(router.query).filter(([, value]) => value && value !== 'undefined')
    )
    shallowQueryRoute({ ...query, tokenId: mission?.id, tab: next })
  }

  const videoId = extractVideoId(mission?.metadata?.youtubeLink ?? '')
  const hasProject = mission?.projectId != null && mission?.projectId !== ''

  return (
    <div className={`${styles.layout} ${tab === 'leaderboard' ? styles.wide : ''}`}>
      <div ref={panelRef} id="contribute" className={styles.side}>
        {panelNotice ?? <MissionPayRedeem {...payRedeemProps} />}
      </div>

      <div className={styles.tabs} role="group" aria-label="Mission details">
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            className={styles.tab}
            aria-pressed={t === tab}
            onClick={() => selectTab(t)}
          >
            {TAB_LABELS[t]}
          </button>
        ))}
      </div>

      <div id="mission-info-content" className={styles.main}>
        {tab === 'about' && (
          <section className={`${styles.section} ${styles.story}`} aria-label="About the mission">
            {videoId && (
              <div className={styles.video}>
                <iframe
                  src={`https://www.youtube.com/embed/${videoId}?rel=0`}
                  title={`Video: ${mission?.metadata?.name}`}
                  loading="lazy"
                  allowFullScreen
                />
              </div>
            )}
            <div
              className="prose prose-invert prose-lg max-w-none [&>p]:text-gray-300 [&>p]:leading-relaxed [&>h1]:text-white [&>h2]:text-white [&>h3]:text-white [&>ul]:text-gray-300 [&>ol]:text-gray-300 [&>a]:text-indigo-400"
              dangerouslySetInnerHTML={{
                __html: getMissionDescription(mission?.id, mission?.metadata?.description),
              }}
            />
            <MissionSocialLinks
              socials={{
                socialLink: getMissionSocialLink(mission?.id, mission?.metadata?.socialLink),
                infoUri: mission?.metadata?.infoUri,
              }}
            />
          </section>
        )}

        {tab === 'about' && (
          <MissionContributorTiersPanel
            missionId={mission?.id}
            onPick={
              canContribute
                ? (amount) => {
                    payRedeemProps.setUsdInput(amount.toLocaleString('en-US'))
                    payRedeemProps.onNeedAmount()
                  }
                : undefined
            }
          />
        )}

        {tab === 'about' && _overviewTop25Threshold !== undefined && (
          <MissionFlyWithFrankExplainer
            top25Threshold={_overviewTop25Threshold}
            rankedCount={_overviewRankedCount}
          />
        )}

        {tab === 'about' && hasProject && (
          <section className={styles.section}>
            <h2 className={`${home.title} ${styles.sectionTitle}`}>Recent contributions</h2>
            <MissionActivityList
              selectedChain={selectedChain}
              tokenSymbol={token?.tokenSymbol}
              projectId={mission?.projectId}
              limit={5}
            />
            <div className={styles.more}>
              <button type="button" className={home.ghost} onClick={() => selectTab('activity')}>
                All activity
              </button>
            </div>
          </section>
        )}

        {tab === 'leaderboard' && (
          <OverviewDelegateVote
            leaderboard={_overviewLeaderboard ?? []}
            tokenAddress={OVERVIEW_TOKEN_ADDRESS}
          />
        )}

        {tab === 'activity' && (
          <>
            <section className={styles.section}>
              <h2 className={`${home.title} ${styles.sectionTitle}`}>Raised over time</h2>
              <MissionTimelineChart
                points={points}
                isLoadingPoints={isLoadingPoints}
                failed={pointsFailed}
                height={360}
                createdAt={subgraphData?.createdAt}
                range={range}
                setRange={setRange}
              />
            </section>
            <section className={styles.section}>
              <h2 className={`${home.title} ${styles.sectionTitle}`}>Contributions</h2>
              <MissionActivityList
                selectedChain={selectedChain}
                tokenSymbol={token?.tokenSymbol}
                projectId={mission?.projectId}
              />
            </section>
          </>
        )}

        {tab === 'tokenomics' && <MissionTokenInfo mission={mission} token={token} />}
      </div>
    </div>
  )
}
