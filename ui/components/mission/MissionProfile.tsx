import CitizenABI from 'const/abis/Citizen.json'
import HatsABI from 'const/abis/Hats.json'
import JBV5Controller from 'const/abis/JBV5Controller.json'
import JBV5Directory from 'const/abis/JBV5Directory.json'
import JBV5MultiTerminal from 'const/abis/JBV5MultiTerminal.json'
import JBV5Tokens from 'const/abis/JBV5Tokens.json'
import MissionCreator from 'const/abis/MissionCreator.json'
import MissionTableABI from 'const/abis/MissionTable.json'
import TeamABI from 'const/abis/Team.json'
import {
  CITIZEN_ADDRESSES,
  DEFAULT_CHAIN_V5,
  HATS_ADDRESS,
  JBV5_CONTROLLER_ADDRESS,
  JBV5_DIRECTORY_ADDRESS,
  JBV5_TERMINAL_ADDRESS,
  JBV5_TOKENS_ADDRESS,
  MISSION_CREATOR_ADDRESSES,
  MISSION_TABLE_ADDRESSES,
  OVERVIEW_FLIGHT_RAISE_CLOSED,
  TEAM_ADDRESSES,
  ZERO_ADDRESS,
} from 'const/config'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'
import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { getContract } from 'thirdweb'
import useJBProjectTimeline from '@/lib/juicebox/useJBProjectTimeline'
import useTotalFunding from '@/lib/juicebox/useTotalFunding'
import {
  fetchNativeBalanceWei,
  pickChainWithMaxNativeBalance,
} from '@/lib/mission/contributeModalDefaultChain'
import { defaultContributionUsd } from '@/lib/mission/contributionAmount'
import type { MissionFundingStats } from '@/lib/mission/fetchMissionFundingStats'
import { useDeadlineTracking } from '@/lib/mission/useDeadlineTracking'
import { useManagerActions } from '@/lib/mission/useManagerActions'
import useMissionData from '@/lib/mission/useMissionData'
import { useMissionDefaultFundingChain } from '@/lib/mission/useMissionDefaultFundingChain'
import useMissionFundingStage from '@/lib/mission/useMissionFundingStage'
import { useOnrampFlow } from '@/lib/mission/useOnrampFlow'
import type { LeaderboardEntry } from '@/lib/overview-delegate/leaderboard'
import { type Chain, arbitrum, ethereum, optimismSepolia, sepolia } from '@/lib/rpc/chains'
import { loadOwnerNft } from '@/lib/tableland/tableNft'
import { useTeamData } from '@/lib/team/useTeamData'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { serverClient } from '@/lib/thirdweb/serverClient'
import { useElementVisibility } from '@/lib/utils/hooks/useElementVisibility'
import { getAttribute } from '@/lib/utils/nft'
import { useActiveAccount } from '@/lib/wallet/hooks'
import home from '@/components/home/citizen/CitizenHome.module.css'
import Modal from '@/components/layout/Modal'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import styles from '@/components/mission/Mission.module.css'
import { Mission } from '@/components/mission/MissionCard'
import MissionInfo from '@/components/mission/MissionInfo'
import MissionJuiceboxFooter from '@/components/mission/MissionJuiceboxFooter'
import MissionMobileContributeButton from '@/components/mission/MissionMobileContributeButton'
import MissionPayRedeem from '@/components/mission/MissionPayRedeem'
import MissionProfileHeader from '@/components/mission/MissionProfileHeader'
import MissionTeamSection from '@/components/mission/MissionTeamSection'

// Loaded after the page itself. The contribute dialog brings every way to pay with it.
// It is always mounted, so it loads right away and is ready for a click or a return from
// a card payment. The other two are for the mission's own team.
const MissionContributeModal = dynamic(
  () => import('@/components/mission/MissionContributeModal'),
  { ssr: false }
)
const MissionDeployTokenModal = dynamic(
  () => import('@/components/mission/MissionDeployTokenModal'),
  { ssr: false }
)
const MissionMetadataModal = dynamic(() => import('@/components/mission/MissionMetadataModal'), {
  ssr: false,
})

const CHAIN = DEFAULT_CHAIN_V5
const CHAIN_SLUG = getChainSlug(CHAIN)

const missionCreatorContract = getContract({
  client: serverClient,
  address: MISSION_CREATOR_ADDRESSES[CHAIN_SLUG],
  abi: MissionCreator.abi as any,
  chain: CHAIN,
})

const jbControllerContract = getContract({
  client: serverClient,
  address: JBV5_CONTROLLER_ADDRESS,
  abi: JBV5Controller.abi as any,
  chain: CHAIN,
})

/** How much of the contribution form has to be on screen to hide the phone's bottom bar. */
const FORM_IN_VIEW = {
  visibilityThreshold: 0.4,
  threshold: [0, 0.2, 0.4, 0.6, 0.8, 1],
  rootMargin: '0px',
}

type MissionProfileProps = {
  mission: Mission
  _stage: number
  _deadline: number | null | undefined
  _refundPeriod: number | null | undefined
  _primaryTerminalAddress: string
  _token?: any
  _teamNFT?: any
  _teamHats?: any[]
  _fundingGoal: number
  _ruleset: any[]
  /** Pre-fetched top entries of the $OVERVIEW leaderboard. Only provided
   *  for the Overview Flight mission (id 4); undefined for other missions. */
  _overviewLeaderboard?: LeaderboardEntry[]
  /** $OVERVIEW total backing the candidate currently sitting at rank 25 on
   *  the leaderboard. `null` when fewer than 25 candidates exist. Only
   *  provided for the Overview Flight mission. Powers the "minimum to enter
   *  the top 25" callout in the Fly with Frank explainer card. */
  _overviewTop25Threshold?: number | null
  /** Total ranked candidates on the $OVERVIEW leaderboard. Used by the Fly
   *  with Frank explainer to show honest empty-state copy when the top 25
   *  isn't filled yet (vs. just claiming "fewer than 25"). */
  _overviewRankedCount?: number
  /** Aggregated funding stats (count, unique backers, median contribution)
   *  for the wrapped-up Overview Flight raise. Powers the success-metrics
   *  panel + 30-day "seat procurement" countdown that replaced the live
   *  progress bar / milestones / goal on the mission 4 header. */
  _overviewStats?: MissionFundingStats | null
}

export default function MissionProfile({
  mission,
  _stage,
  _deadline,
  _refundPeriod,
  _primaryTerminalAddress,
  _token,
  _teamNFT,
  _teamHats,
  _fundingGoal,
  _ruleset,
  _overviewLeaderboard,
  _overviewTop25Threshold,
  _overviewRankedCount,
  _overviewStats,
}: MissionProfileProps) {
  const account = useActiveAccount()
  const router = useRouter()
  const { selectedChain, setSelectedChain } = useContext(ChainContextV5)

  const walletAddress = account?.address

  const payRedeemContainerRef = useRef<HTMLDivElement>(null)

  const [payChainGate, setPayChainGate] = useState<{
    target: Chain
    nextUsd?: string
  } | null>(null)
  /** Signals MissionContributeModal to keep pay chain on current app network (user declined richest-chain switch). */
  const stayOnSelectedAppChainForContributeRef = useRef(false)
  const [teamNFT, setTeamNFT] = useState<any>(_teamNFT)
  const [missionMetadataModalEnabled, setMissionMetadataModalEnabled] = useState(false)
  const [deployTokenModalEnabled, setDeployTokenModalEnabled] = useState(false)

  const isTestnet = process.env.NEXT_PUBLIC_CHAIN !== 'mainnet'
  // Keep this list in sync with MissionContributeModal. Arbitrum (default,
  // same-chain) + Ethereum (cross-chain, for holders of mainnet ETH). Base
  // was removed (users without ETH on Base were bouncing).
  const chains = useMemo(
    () => (isTestnet ? [sepolia, optimismSepolia] : [arbitrum, ethereum]),
    [isTestnet]
  )
  const chainSlugs = chains.map((chain) => getChainSlug(chain))

  /** Props-based so this hook can run before useMissionData / useContract (stable hook order). */
  const fundingChainCompareEnabled =
    !!walletAddress && mission?.projectId != null && Number(_stage) !== 4

  const { fundingPickReady, recommendedChain, fundingChainBalances } =
    useMissionDefaultFundingChain({
      enabled: fundingChainCompareEnabled,
      address: walletAddress,
      chains,
    })

  const chainSlug = getChainSlug(selectedChain)

  // Use custom hooks for extracted logic
  const { usdInput, setUsdInput, contributeModalEnabled, setContributeModalEnabled } =
    useOnrampFlow(router, chainSlugs, defaultContributionUsd(mission?.id))

  /**
   * Contribute: re-fetch balances at click time, pick richest chain. If app network ≠ that chain,
   * show a gate first (no contribute modal) until the user confirms switching the app network.
   */
  const handleOpenContributeModal = useCallback(
    async (nextUsdInput?: string) => {
      if (process.env.NEXT_PUBLIC_TEST_ENV !== 'true') {
        const canResolveRichest =
          !!walletAddress && mission?.projectId != null && Number(_stage) !== 4
        if (canResolveRichest && walletAddress) {
          const entries = await Promise.all(
            chains.map(async (chain) => ({
              chain,
              wei: await fetchNativeBalanceWei(chain, walletAddress),
            }))
          )
          const richest = pickChainWithMaxNativeBalance(entries, chains)
          const target = chains.find((c) => c.id === richest.id) ?? richest
          const skipAlignmentGate = target.id === ethereum.id
          if (target.id !== selectedChain.id && !skipAlignmentGate) {
            setPayChainGate({ target, nextUsd: nextUsdInput })
            return
          }
        }
      }

      if (nextUsdInput !== undefined) {
        setUsdInput(nextUsdInput)
      }
      setContributeModalEnabled(true)
    },
    [
      walletAddress,
      mission?.projectId,
      _stage,
      chains,
      selectedChain.id,
      setUsdInput,
      setContributeModalEnabled,
    ]
  )

  // Take people to the amount field. When the form isn't on screen, as on the
  // leaderboard tab, the pop-up has a field of its own.
  const askForAmount = useCallback(() => {
    const field = document.getElementById('usd-contribution-input')
    if (!field?.offsetParent) {
      void handleOpenContributeModal()
      return
    }
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    field.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' })
    field.focus({ preventScroll: true })
  }, [handleOpenContributeModal])

  const { isVisible: isPayRedeemContainerVisible } = useElementVisibility(
    payRedeemContainerRef,
    FORM_IN_VIEW
  )

  const {
    totalFunding,
    balanceWei,
    refetch: refreshTotalFunding,
    isLoading: isLoadingTotalFunding,
  } = useTotalFunding(mission?.projectId)

  const hatsContract = useContract({
    address: HATS_ADDRESS,
    abi: HatsABI,
    chain: CHAIN,
  })

  const teamContract = useContract({
    address: TEAM_ADDRESSES[CHAIN_SLUG],
    abi: TeamABI as any,
    chain: CHAIN,
  })

  const citizenContract = useContract({
    address: CITIZEN_ADDRESSES[CHAIN_SLUG],
    abi: CitizenABI as any,
    chain: CHAIN,
  })

  const jbTerminalContract = useContract({
    address: JBV5_TERMINAL_ADDRESS,
    abi: JBV5MultiTerminal.abi as any,
    chain: selectedChain,
  })

  const jbTokensContract = useContract({
    address: JBV5_TOKENS_ADDRESS,
    abi: JBV5Tokens.abi as any,
    chain: selectedChain,
  })

  const jbDirectoryContract = useContract({
    address: JBV5_DIRECTORY_ADDRESS,
    abi: JBV5Directory.abi as any,
    chain: selectedChain,
  })

  const missionTableContract = useContract({
    address: MISSION_TABLE_ADDRESSES[chainSlug],
    abi: MissionTableABI as any,
    chain: selectedChain,
  })

  const {
    ruleset,
    token,
    subgraphData,
    fundingGoal,
    primaryTerminalAddress,
    stage,
    deadline,
    refundPeriod,
    refreshStage,
    poolDeployerAddress,
  } = useMissionData({
    mission,
    missionTableContract,
    missionCreatorContract,
    jbControllerContract,
    jbDirectoryContract,
    jbTokensContract,
    _stage,
    _deadline,
    _refundPeriod,
    _primaryTerminalAddress,
    _token,
    _fundingGoal,
    _ruleset,
  })

  // Re-open-aware live stage. `useMissionData` derives `stage` from
  // `MissionCreator.stage()` (the original PayHook), which stays at 3
  // after a re-open even while a fresh fundraising ruleset is live.
  // Mirror the same fallback pattern used inside `MissionPayRedeem` so
  // the header, funding-banner gate, and contribute-button guard all
  // reflect the active hook's stage on re-opened missions.
  const currentStage = useMissionFundingStage(
    mission?.id,
    mission?.projectId,
    primaryTerminalAddress
  )
  const effectiveStage = currentStage ?? stage

  // Without an address to pay into there is nothing to contribute to or refund from.
  const hasTerminal = !!primaryTerminalAddress && primaryTerminalAddress !== ZERO_ADDRESS

  const missionDefaultFundingChainEnabled = hasTerminal && Number(effectiveStage) !== 4

  const fundingBannerEnabled = fundingChainCompareEnabled || missionDefaultFundingChainEnabled

  // Use deadline tracking hook
  const { duration, deadlinePassed, refundPeriodPassed } = useDeadlineTracking(
    deadline,
    refundPeriod,
    refreshStage
  )

  const raiseIsOpen =
    !deadlinePassed && Number(effectiveStage) !== 3 && Number(effectiveStage) !== 4
  const canContribute = raiseIsOpen && hasTerminal
  const isOverview = String(mission?.id) === '4'

  const { isManager } = useTeamData(teamContract, hatsContract, teamNFT)

  const teamHats = _teamHats || []

  const {
    points,
    isLoading: isLoadingPoints,
    failed: pointsFailed,
    range,
    setRange,
  } = useJBProjectTimeline(
    selectedChain,
    subgraphData?.createdAt,
    subgraphData?.suckerGroupId,
    mission?.projectId
  )

  const {
    availableTokens,
    availablePayouts,
    sendReservedTokens,
    sendPayouts,
    deployLiquidityPool,
  } = useManagerActions(mission, selectedChain, poolDeployerAddress)

  const teamSocials = useMemo(() => {
    return {
      communications: getAttribute(teamNFT?.metadata?.attributes, 'communications')?.value,
      twitter: getAttribute(teamNFT?.metadata?.attributes, 'twitter')?.value,
      website: getAttribute(teamNFT?.metadata?.attributes, 'website')?.value,
      discord: getAttribute(teamNFT?.metadata?.attributes, 'discord')?.value,
    }
  }, [teamNFT?.metadata?.attributes])

  useEffect(() => {
    if (_teamNFT || mission?.teamId === undefined || mission?.teamId === null) return
    let cancelled = false
    loadOwnerNft(selectedChain, mission.teamId).then((nft) => {
      if (!cancelled && nft) setTeamNFT(nft)
    })
    return () => {
      cancelled = true
    }
  }, [selectedChain, mission?.teamId, _teamNFT])

  const payRedeemProps = {
    mission,
    teamNFT,
    token,
    stage: effectiveStage,
    deadline: deadline || 0,
    primaryTerminalAddress,
    jbControllerContract,
    jbTokensContract,
    refreshTotalFunding,
    ruleset: ruleset as any,
    onOpenModal: handleOpenContributeModal,
    usdInput: usdInput || '',
    setUsdInput,
    fundingCompareEnabled: fundingChainCompareEnabled,
    fundingPickReady,
    fundingChainBalances,
    recommendedFundingChain: recommendedChain,
    onNeedAmount: askForAmount,
  }

  const hasTeamDetails =
    !!teamHats[0]?.id || Object.values(teamSocials).some(Boolean) || !!teamNFT?.metadata?.name

  const closePayChainGate = () => setPayChainGate(null)
  const chainName = (chain: { name?: string }) => (chain.name ?? 'network').replace(' One', '')

  return (
    <div className={`${home.root} ${styles.page}`}>
      {missionMetadataModalEnabled && (
        <MissionMetadataModal
          mission={mission}
          teamNFT={teamNFT}
          selectedChain={selectedChain}
          setEnabled={setMissionMetadataModalEnabled}
          jbControllerContract={jbControllerContract}
        />
      )}

      {deployTokenModalEnabled && (
        <MissionDeployTokenModal
          setEnabled={setDeployTokenModalEnabled}
          isTeamSigner={isManager}
          queueSafeTx={() => {}}
          mission={mission}
          chainSlug={chainSlug}
          teamMutlisigAddress=""
          lastSafeTxExecuted={false}
        />
      )}

      <MissionProfileHeader
        mission={mission}
        teamNFT={teamNFT}
        ruleset={ruleset}
        fundingGoal={fundingGoal}
        paymentsCount={subgraphData?.paymentsCount}
        launchedAt={subgraphData?.createdAt}
        deadline={deadline}
        duration={duration}
        deadlinePassed={deadlinePassed}
        refundPeriodPassed={refundPeriodPassed}
        refundPeriod={refundPeriod}
        stage={effectiveStage}
        poolDeployerAddress={poolDeployerAddress}
        isManager={isManager}
        availableTokens={availableTokens}
        availablePayouts={availablePayouts}
        sendReservedTokens={sendReservedTokens}
        sendPayouts={sendPayouts}
        deployLiquidityPool={deployLiquidityPool}
        totalFunding={totalFunding}
        balanceWei={balanceWei}
        subgraphVolume={subgraphData?.volume}
        isLoadingTotalFunding={isLoadingTotalFunding}
        setMissionMetadataModalEnabled={setMissionMetadataModalEnabled}
        setDeployTokenModalEnabled={setDeployTokenModalEnabled}
        token={token}
        overviewStats={isOverview ? _overviewStats ?? null : undefined}
        overviewRaiseClosed={isOverview && OVERVIEW_FLIGHT_RAISE_CLOSED}
        contributeButton={
          canContribute && (
            <div className={styles.heroCta}>
              <MissionPayRedeem {...payRedeemProps} onlyButton />
            </div>
          )
        }
      />

      <div className={`${home.wrap} ${styles.content}`}>
        <MissionInfo
          selectedChain={selectedChain}
          mission={mission}
          payRedeemProps={payRedeemProps}
          panelRef={payRedeemContainerRef}
          panelNotice={
            !hasTerminal && (raiseIsOpen || Number(effectiveStage) === 3) ? (
              <p className={styles.notice} role="status">
                {raiseIsOpen ? 'Contributions' : 'Refunds'} can’t be loaded right now. Refresh the
                page to try again.
              </p>
            ) : undefined
          }
          canContribute={canContribute}
          points={points}
          isLoadingPoints={isLoadingPoints}
          pointsFailed={pointsFailed}
          range={range}
          setRange={setRange}
          subgraphData={subgraphData}
          token={token}
          // Only the Overview Flight has a leaderboard, so only it gets that tab.
          _overviewLeaderboard={isOverview ? _overviewLeaderboard ?? [] : undefined}
          _overviewTop25Threshold={isOverview ? _overviewTop25Threshold ?? null : undefined}
          _overviewRankedCount={isOverview ? _overviewRankedCount : undefined}
        />

        {hasTeamDetails && (
          <MissionTeamSection
            teamNFT={teamNFT}
            teamSocials={teamSocials}
            teamHats={teamHats}
            hatsContract={hatsContract}
            citizenContract={citizenContract}
          />
        )}

        {mission?.projectId != null && (
          <MissionJuiceboxFooter projectId={mission.projectId} isManager={isManager} />
        )}
      </div>

      <NoticeFooter isFullwidth />

      {canContribute && (
        <>
          <div className={styles.barSpace} aria-hidden />
          <MissionMobileContributeButton
            {...payRedeemProps}
            isPayRedeemContainerVisible={isPayRedeemContainerVisible}
            deadlinePassed={deadlinePassed}
          />
        </>
      )}

      {payChainGate != null && (
        <Modal
          id="mission-pay-chain-alignment-gate"
          setEnabled={(open) => {
            if (!open) closePayChainGate()
          }}
          title="Switch app network"
          size="sm"
        >
          <div className={`${home.root} ${styles.sheet}`}>
            <p>
              Most of your ETH is on <strong>{chainName(payChainGate.target)}</strong>, but the app
              is set to <strong>{chainName(selectedChain)}</strong>. Switch to pay from{' '}
              {chainName(payChainGate.target)}, or stay and pay from {chainName(selectedChain)}.
            </p>
            <button
              type="button"
              className={`${home.button} ${styles.full}`}
              onClick={() => {
                const g = payChainGate
                if (!g) return
                flushSync(() => {
                  setSelectedChain(g.target)
                })
                // Mark this as an explicit user choice so the contribute
                // modal pins the pay network to the chain we just switched
                // to (the richest / best-balance chain). Without this, the
                // modal's `syncContextToRecommendedFunding` can silently
                // override the user's selection with a stale/different
                // async `recommendedFundingChain`, dropping them onto the
                // wrong pay network.
                stayOnSelectedAppChainForContributeRef.current = true
                if (g.nextUsd !== undefined) {
                  setUsdInput(g.nextUsd)
                }
                setPayChainGate(null)
                setContributeModalEnabled(true)
              }}
            >
              {`Switch to ${chainName(payChainGate.target)} and continue`}
            </button>
            <button
              type="button"
              className={`${home.ghost} ${styles.full}`}
              onClick={() => {
                const g = payChainGate
                if (!g) return
                stayOnSelectedAppChainForContributeRef.current = true
                if (g.nextUsd !== undefined) {
                  setUsdInput(g.nextUsd)
                }
                setPayChainGate(null)
                setContributeModalEnabled(true)
              }}
            >
              {`Stay on ${chainName(selectedChain)} and continue`}
            </button>
          </div>
        </Modal>
      )}

      {/* Single modal instance for all contribute buttons */}
      <MissionContributeModal
        mission={mission}
        refundPeriod={refundPeriod}
        token={token}
        modalEnabled={contributeModalEnabled}
        setModalEnabled={setContributeModalEnabled}
        primaryTerminalAddress={primaryTerminalAddress}
        jbControllerContract={jbControllerContract}
        refreshTotalFunding={refreshTotalFunding}
        ruleset={ruleset}
        usdInput={usdInput || ''}
        setUsdInput={setUsdInput}
        fundingChainCompareEnabled={fundingChainCompareEnabled}
        fundingBannerEnabled={fundingBannerEnabled}
        fundingPickReady={fundingPickReady}
        recommendedFundingChain={recommendedChain}
        fundingChainBalances={fundingChainBalances}
        stayOnSelectedAppChainRef={stayOnSelectedAppChainForContributeRef}
      />
    </div>
  )
}
