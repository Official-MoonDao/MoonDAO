import type { GetServerSideProps } from 'next'
import DePrizeRegistryABI from 'const/abis/DePrizeRegistry.json'
import LMSRWithTWAP from 'const/abis/LMSRWithTWAP.json'
import TeamABI from 'const/abis/Team.json'
import {
  DEPRIZE_MINT_ADDRESSES,
  DEPRIZE_REGISTRY_ADDRESSES,
  TEAM_ADDRESSES,
} from 'const/config'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getContract } from 'thirdweb'
import { eth_getBalance, getRpcClient } from 'thirdweb/rpc'
import {
  ROSTER_DISCLAIMER,
  deprizeChainLabel,
  deprizeChainSlugFromPrefix,
  deprizeIndexHref,
  deprizePrefixedHref,
  findDePrizeChainSlugs,
  findDePrizeIdForGoal,
  getDePrizeCompetition,
  getDePrizeRaceBinding,
  isKnownDePrizeCompetition,
  isRaceBindingComplete,
  resolveLiveDePrizeId,
  unprefixedDePrizeRedirect,
} from '@/lib/deprize/competitions'
import {
  resolveDePrizePageProps,
  type DePrizePageProps,
} from '@/lib/deprize/pageEligibility'
import { SEED_ATLAS, orgById, projectById, sharedGoalById } from '@/lib/lunar-atlas'
import { forecastSharePickFromQuery } from '@/lib/forecasts/forecastShare'
import ForecastShareMeta from '@/components/deprize/ForecastShareMeta'
import GoalDePrizeDetail from '@/components/deprize/GoalDePrizeDetail'
import FirstTracksTeaser, { FIRST_TRACKS_RACE_GOAL_ID } from '@/components/first-tracks/FirstTracksTeaser'
import TouchdownTeaser, { TOUCHDOWN_RACE_GOAL_ID } from '@/components/touchdown/TouchdownTeaser'
import { goalIndexCategory } from '@/lib/lunar-atlas/display'
import {
  DePrizeState,
  MarketStage,
  positionRedeemValue,
  shouldSurfaceResolution,
  UNIT,
  deprizeOgDescription,
} from '@/lib/deprize/constants'
import { outcomeColors as colorsForOutcomes } from '@/lib/deprize/outcomeColors'
import { BASE_ARTWORK, prizeArtwork, type PrizeArtwork } from '@/lib/deprize/presentation'
import { spendableFromBalanceEth } from '@/lib/deprize/gas-reserve'
import { marketAcceptsBets } from '@/lib/deprize/marketGates'
import { parseOnrampReturn } from '@/lib/deprize/onrampReturn'
import { DEPRIZE_MAX_BET_WEI } from '@/lib/deprize/positionCap'
import { useDePrizeOnrampReturn } from '@/lib/deprize/useDePrizeOnrampReturn'
import { buildAmounts } from '@/lib/deprize/quote'
import { rankOutcomes } from '@/lib/deprize/rank-outcomes'
import { deprizeReadChain, deprizeReadClient, rpcRead } from '@/lib/deprize/read'
import { isMintConfigured, pausedMarketNotice,
  reconcileBettingStatus } from '@/lib/deprize/status'
import { useDePrize } from '@/lib/deprize/useDePrize'
import { useDePrizeActivity } from '@/lib/deprize/useDePrizeActivity'
import { useDePrizeMarket } from '@/lib/deprize/useDePrizeMarket'
import { useOddsHistory } from '@/lib/deprize/useOddsHistory'
import { DePrizeRestrictedProvider } from '@/lib/deprize/deprizeRestrictedContext'
import useETHPrice from '@/lib/etherscan/useETHPrice'
import { useDePrizePrizePool } from '@/lib/deprize/useDePrizePrizePool'
import { getChainSlug, v4SlugToV5Chain } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import client from '@/lib/thirdweb/client'
import { useActiveAccount } from '@/lib/wallet/hooks'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import Head from '@/components/layout/Head'
import BetModal from '@/components/deprize/BetModal'
import DePrizeQuestionCard from '@/components/deprize/DePrizeQuestionCard'
import ClaimPanel from '@/components/deprize/ClaimPanel'
import AdminSection from '@/components/deprize/detail/AdminSection'
import ForecastSlot from '@/components/deprize/detail/ForecastSlot'
import OddsSection from '@/components/deprize/detail/OddsSection'
import PositionSection from '@/components/deprize/detail/PositionSection'
import PrizeHeader from '@/components/deprize/detail/PrizeHeader'
import PrizePoolSlot from '@/components/deprize/detail/PrizePoolSlot'
import StickyRail from '@/components/deprize/detail/StickyRail'
import TradeTicket from '@/components/deprize/detail/TradeTicket'
import ProvenanceFooter from '@/components/deprize/detail/ProvenanceFooter'
import { NoticeStack, type NoticeItem } from '@/components/deprize/detail/primitives'
import {
  useDePrizeTeamName,
  useDePrizeTeamNames,
} from '@/components/deprize/DePrizeTeamLink'
import ExitPositionModal from '@/components/deprize/ExitPositionModal'
import p from '@/components/deprize/Prize.module.css'
import PrizeAvailable from '@/components/deprize/PrizeAvailable'
import PrizeShell from '@/components/deprize/PrizeShell'

const EXPLORER_TX: Record<string, string> = {
  sepolia: 'https://sepolia.etherscan.io/tx/',
  arbitrum: 'https://arbiscan.io/tx/',
  'arbitrum-sepolia': 'https://sepolia.arbiscan.io/tx/',
}

function prizeQuestion(tagline: string): string {
  // Taglines carry a trailing call to action after the question mark.
  const q = tagline.indexOf('?')
  return (q >= 0 ? tagline.slice(0, q + 1) : tagline).trim()
}

function outcomeDisplayName(
  index: number,
  raceBinding: ReturnType<typeof getDePrizeRaceBinding>
): string {
  const binding = raceBinding?.outcomes[index]
  if (binding?.field) return 'Other'
  if (binding?.vehicleLabel) return binding.vehicleLabel
  if (binding?.projectId) {
    const project = projectById(SEED_ATLAS, binding.projectId)
    const org = project ? orgById(SEED_ATLAS, project.orgId) : undefined
    return org?.name || project?.name || `Team #${index + 1}`
  }
  return `Team #${index + 1}`
}

type DePrizeDetailProps = DePrizePageProps & {
  /** Atlas race and competitor ids from a shared forecast link, already validated. */
  shareRaceId: string | null
  sharePickId: string | null
}

export default function DePrizeDetailPage({
  restricted,
  shareRaceId,
  sharePickId,
}: DePrizeDetailProps) {
  const share = forecastSharePickFromQuery(shareRaceId, sharePickId ?? undefined)
  return (
    <DePrizeRestrictedProvider restricted={restricted}>
      <DePrizeDetailContent restricted={restricted} />
      {share ? <ForecastShareMeta share={share} /> : null}
    </DePrizeRestrictedProvider>
  )
}

/** Moon Base Zero race a prize URL settles, from its slug or its chain-prefixed id. */
function raceIdForPrizeUrl(resolvedUrl: string, id: string | undefined): string | null {
  if (!id) return null
  if (!/^\d+$/.test(id)) return sharedGoalById(SEED_ATLAS, id)?.id ?? null
  const prefix = resolvedUrl.match(/^\/deprize\/([a-z]+)\/\d+/)?.[1]
  const slug = deprizeChainSlugFromPrefix(prefix)
  return slug ? (getDePrizeRaceBinding(slug, Number(id))?.sharedGoalId ?? null) : null
}

export const getServerSideProps: GetServerSideProps<DePrizeDetailProps> = async ({
  req,
  res,
  resolvedUrl,
  params,
  query,
}) => {
  const destination = unprefixedDePrizeRedirect(resolvedUrl)
  if (destination) return { redirect: { destination, permanent: false } }
  const id = typeof params?.id === 'string' ? params.id : undefined
  if (id && !/^\d+$/.test(id) && !sharedGoalById(SEED_ATLAS, id)) res.statusCode = 404
  const share = forecastSharePickFromQuery(raceIdForPrizeUrl(resolvedUrl, id), query.pick)
  const { props } = resolveDePrizePageProps(req, res)
  return {
    props: {
      ...props,
      shareRaceId: share?.raceId ?? null,
      sharePickId: share?.projectId ?? null,
    },
  }
}

function DePrizeDetailContent({ restricted }: DePrizePageProps) {
  const router = useRouter()
  // `/deprize/sep/2` and `/deprize/arb/1` name the registry in the path. The app
  // shell also selects that network on load so a refresh does not fall back to
  // the build default. Prize reads still use the path if the header is changed.
  const forcedSlug =
    router.pathname === '/deprize/sep/[id]'
      ? 'sepolia'
      : router.pathname === '/deprize/arb/[id]'
        ? 'arbitrum'
        : undefined
  const forcedChain = forcedSlug ? v4SlugToV5Chain(forcedSlug) : undefined
  const rawId = router.query.id
  const numericId =
    typeof rawId === 'string' && /^\d+$/.test(rawId) ? Number(rawId) : undefined
  const goalFromSlug =
    typeof rawId === 'string' && !/^\d+$/.test(rawId)
      ? sharedGoalById(SEED_ATLAS, rawId)
      : undefined
  const { selectedChain } = useContext(ChainContextV5)
  const chain = forcedChain ?? selectedChain
  const chainSlug = getChainSlug(chain)
  const boundFromSlug = goalFromSlug
    ? findDePrizeIdForGoal(chainSlug, goalFromSlug.id)
    : undefined
  const deprizeId = numericId ?? boundFromSlug

  // Prefixed routes pin the registry. Otherwise follow the wallet / header chain.
  const competition = getDePrizeCompetition(chainSlug, deprizeId)
  const raceBinding = useMemo(
    () => getDePrizeRaceBinding(chainSlug, deprizeId),
    [chainSlug, deprizeId]
  )
  const raceGoal = raceBinding ? sharedGoalById(SEED_ATLAS, raceBinding.sharedGoalId) : undefined
  const knownCompetition = isKnownDePrizeCompetition(chainSlug, deprizeId)
  const account = useActiveAccount()
  const userAddress = account?.address

  const {
    deprize,
    error,
    registryConfigured,
    refresh: refreshRegistry,
  } = useDePrize(deprizeId, chain)
  const numOutcomes = deprize?.teamIds.length ?? 0
  const [withdrawnByTeamId, setWithdrawnByTeamId] = useState<Record<string, boolean>>({})

  const market = useDePrizeMarket({
    deprizeId,
    conditionId: deprize?.conditionId,
    numOutcomes,
    chain,
    userAddress,
    registryState: deprize?.state,
  })

  const [refreshNonce, setRefreshNonce] = useState(0)
  const activity = useDePrizeActivity({
    deprizeId,
    marketAddress: market.marketAddress,
    chain,
    refreshNonce,
  })
  const odds = useOddsHistory({ market, activity })

  // Read Juicebox on the same chain as the DePrize registry. A batched
  // useTotalFunding read comes back empty and was shown as 0 ETH.
  const jbProjectId = deprize && deprize.jbProjectId > 0n ? Number(deprize.jbProjectId) : undefined
  const prizePool = useDePrizePrizePool(jbProjectId, chain.id, refreshNonce)
  const poolEth =
    prizePool.balanceWei == null ? null : Number(prizePool.balanceWei) / Number(UNIT)
  const { ethPrice } = useETHPrice(1)
  const poolUsd = useMemo(() => {
    if (poolEth == null || ethPrice == null) return null
    return poolEth * ethPrice
  }, [poolEth, ethPrice])
  const poolAsOf = useMemo(() => {
    if (ethPrice == null) return null
    return new Date().toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' UTC')
  }, [ethPrice])

  const mintAddress = DEPRIZE_MINT_ADDRESSES[chainSlug] ?? ''

  const [nativeBalance, setNativeBalance] = useState<number | undefined>()
  const [sellQuotes, setSellQuotes] = useState<Map<number, number>>(new Map())
  const [betIndex, setBetIndex] = useState<number | null>(null)
  const [exitIndex, setExitIndex] = useState<number | null>(null)

  const readChain = useMemo(() => deprizeReadChain(chain.id), [chain.id])

  // Disclosure flags: withdrawn competitors stay tradable but are badged.
  useEffect(() => {
    const address = DEPRIZE_REGISTRY_ADDRESSES[chainSlug] ?? ''
    if (!deprize?.teamIds.length || !address || deprizeId === undefined) {
      setWithdrawnByTeamId({})
      return
    }
    let cancelled = false
    const registry = getContract({
      client: deprizeReadClient,
      chain: readChain,
      address,
      abi: DePrizeRegistryABI as any,
    })
    ;(async () => {
      const entries = await Promise.all(
        deprize.teamIds.map(async (teamId) => {
          try {
            const w = await rpcRead<boolean>({
              contract: registry,
              method: 'withdrawn' as string,
              params: [BigInt(deprizeId), teamId],
            })
            return [teamId.toString(), !!w] as const
          } catch {
            return [teamId.toString(), false] as const
          }
        }),
      )
      if (!cancelled) setWithdrawnByTeamId(Object.fromEntries(entries))
    })()
    return () => {
      cancelled = true
    }
  }, [deprize?.teamIds, deprizeId, chainSlug, readChain, refreshNonce])

  const teamContract = useMemo(
    () =>
      TEAM_ADDRESSES[chainSlug]
        ? getContract({
            client,
            chain,
            address: TEAM_ADDRESSES[chainSlug],
            abi: TeamABI as any,
          })
        : undefined,
    [chain, chainSlug],
  )

  const lmsrRead = useMemo(
    () =>
      market.marketAddress
        ? getContract({
            client: deprizeReadClient,
            chain: readChain,
            address: market.marketAddress,
            abi: LMSRWithTWAP.abi as any,
          })
        : undefined,
    [market.marketAddress, readChain],
  )

  // Native ETH balance (spendable for bets).
  useEffect(() => {
    if (!userAddress) {
      setNativeBalance(undefined)
      return
    }
    let cancelled = false
    ;(async () => {
      try {
        const b = await eth_getBalance(
          getRpcClient({ client: deprizeReadClient, chain: readChain }),
          { address: userAddress },
        )
        if (!cancelled) setNativeBalance(Number(b) / Number(UNIT))
      } catch {
        if (!cancelled) setNativeBalance(undefined)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [userAddress, readChain, refreshNonce])

  // After a tx, events land a block or two later: refresh now, soon, and later.
  const refreshAll = useCallback(() => {
    const tick = () => {
      market.refresh()
      refreshRegistry()
      setRefreshNonce((n) => n + 1)
    }
    tick()
    setTimeout(tick, 2500)
    setTimeout(tick, 8000)
  }, [market, refreshRegistry])

  // Live sell quotes for held outcomes while the market is trading.
  useEffect(() => {
    if (!lmsrRead || market.stage !== MarketStage.Running) {
      setSellQuotes(new Map())
      return
    }
    const held = market.outcomes.filter((o) => Number.isFinite(o.balance) && o.balance > 0)
    if (!held.length) {
      setSellQuotes(new Map())
      return
    }
    let cancelled = false
    ;(async () => {
      const entries = await Promise.all(
        held.map(async (o) => {
          try {
            const balWei = o.balanceWei ?? 0n
            const amounts = buildAmounts(o.index, -balWei, numOutcomes)
            const net = await rpcRead<bigint>({
              contract: lmsrRead,
              method: 'calcNetCost' as string,
              params: [amounts],
            })
            // Net cost excludes the market-maker fee; realized sells record
            // proceeds as -netCost - fees, so quote the same here. If the fee
            // read fails, fall back to the net-only quote rather than no quote.
            let fee = 0n
            try {
              // calcMarketFee is uint256(|net|); a signed sell net is out of range.
              const absNet = net < 0n ? -net : net
              fee = await rpcRead<bigint>({
                contract: lmsrRead,
                method: 'calcMarketFee' as string,
                params: [absNet],
              })
            } catch {
              fee = 0n
            }
            return [o.index, Number(-net - fee) / Number(UNIT)] as [number, number]
          } catch {
            return null
          }
        }),
      )
      if (cancelled) return
      setSellQuotes(new Map(entries.filter((e): e is [number, number] => e !== null)))
    })()
    return () => {
      cancelled = true
    }
  }, [lmsrRead, market.outcomes, market.stage, numOutcomes])

  const spendable = spendableFromBalanceEth(nativeBalance, chain.id)
  const tradingHalted = market.stage !== undefined && market.stage !== MarketStage.Running
  const mintConfigured = isMintConfigured(mintAddress)
  const marketBound =
    !!market.marketAddress && !/^0x0+$/.test(market.marketAddress)
      ? true
      : market.loading
        ? undefined
        : false
  const acceptsBets = marketAcceptsBets({
    bettingOpen: !!deprize?.bettingOpen,
    mintBound: market.mintBound,
    mintConfigured,
    tradingHalted,
    stage: market.stage,
  })
  // Default-deny when country is unknown: the SSR `restricted` prop is true
  // when the country header is missing (getDePrizePageEligibility).
  // Onramp return bypasses only the restricted term; market terms stay.
  const bettingAllowed = acceptsBets && !restricted
  // ETH form only when this visitor can stake. Otherwise the window stays a prediction.
  const canPlaceBet = bettingAllowed && !tradingHalted

  // Say nothing until the market has answered, or an open one reads as closed.
  const marketAnswered = market.stage !== undefined || marketBound === false
  const betUnavailableReason = tradingHalted
    ? 'Trading is paused on this market'
    : !acceptsBets && marketAnswered
    ? 'This market is not taking bets right now'
    : undefined
  const onrampReturn = useDePrizeOnrampReturn({
    userAddress,
    numOutcomes,
    marketLoading: market.loading,
    acceptsBets,
    spendableEthNow: spendable,
    capEth: Number(DEPRIZE_MAX_BET_WEI) / Number(UNIT),
  })
  const onrampQueryActive = parseOnrampReturn(router.query).active

  // Predict opens the explanation. Add ETH inside that window switches to the
  // ETH form. Deep links that already chose a stake open the form directly.
  const [windowMode, setWindowMode] = useState<'bet' | 'predict'>('predict')
  const openPredict = useCallback((index: number) => {
    setWindowMode('predict')
    setBetIndex(index)
  }, [])
  const openBet = useCallback((index: number) => {
    setWindowMode('bet')
    setBetIndex(index)
  }, [])
  const [ticketAmountEth, setTicketAmountEth] = useState('')

  // Moon Base Zero "Back this team" deep-links here with ?outcome=N. Wait for
  // the market + chart to settle so the layout above the card stops shifting.
  const [deepLinkHandled, setDeepLinkHandled] = useState(false)
  useEffect(() => {
    if (onrampReturn.betIndex == null) return
    // Ask for a bet. The modal falls back to a prediction when this visitor cannot bet.
    setWindowMode('bet')
    setBetIndex(onrampReturn.betIndex)
  }, [onrampReturn.betIndex])

  useEffect(() => {
    if (deepLinkHandled || !router.isReady || numOutcomes <= 0) return
    if (onrampQueryActive) return
    if (market.loading || odds.loading) return
    const raw = router.query.outcome
    if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return
    const idx = Number(raw)
    if (idx < 0 || idx >= numOutcomes) return
    setDeepLinkHandled(true)
    const el = document.getElementById(`deprize-outcome-${idx}`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    // Ask for a bet. The modal falls back to a prediction when this visitor cannot bet.
    setWindowMode('bet')
    setBetIndex(idx)
  }, [
    deepLinkHandled,
    router.isReady,
    router.query.outcome,
    numOutcomes,
    market.loading,
    odds.loading,
    onrampQueryActive,
  ])

  const [forecastHashHandled, setForecastHashHandled] = useState(false)
  useEffect(() => {
    if (forecastHashHandled || !router.isReady) return
    if (typeof window === 'undefined') return
    if (window.location.hash !== '#deprize-forecast') return
    const el = document.getElementById('deprize-forecast')
    if (!el) return
    setForecastHashHandled(true)
    el.focus({ preventScroll: true })
    el.scrollIntoView({ block: 'start' })
  }, [forecastHashHandled, router.isReady, deprize, numOutcomes])

  // CTF may already have a payout vector on a still-OPEN/paused test market —
  // only show Refund/WON/claim when the registry lifecycle (or a Closed market)
  // says resolution should surface.
  const showResolved =
    !!deprize &&
    shouldSurfaceResolution({
      ctfResolved: market.resolved,
      registryState: deprize.state,
      marketClosed: market.stage === MarketStage.Closed,
    })
  const showRefundVector = showResolved && market.isRefundVector

  const { bettingBlockedReason, statusLabelOverride } = deprize
    ? reconcileBettingStatus({
        bettingOpen: deprize.bettingOpen,
        marketStage: market.stage,
        mintConfigured: mintConfigured && market.mintBound,
        registryState: deprize.state,
        marketBound,
      })
    : { bettingBlockedReason: undefined, statusLabelOverride: undefined }

  // Prefer the registry's winning team id (NFT id); fall back to the CTF
  // payout slot → teamIds mapping once resolution is surfaced.
  const winningTeamId =
    deprize && deprize.winningTeamId > 0n
      ? deprize.winningTeamId
      : showResolved && market.winningIndex >= 0 && deprize?.teamIds[market.winningIndex]
        ? deprize.teamIds[market.winningIndex]
        : 0n
  const winningTeamName = useDePrizeTeamName(
    winningTeamId > 0n ? winningTeamId : undefined,
    teamContract,
  )
  const rosterNames = useDePrizeTeamNames(deprize?.teamIds, teamContract)
  // Kept stable between renders: the competitor list reloads the predictions
  // whenever its labels change.
  const outcomeCount = market.outcomes.length
  const predictionLabels = useMemo(
    () =>
      Array.from({ length: outcomeCount }, (_, i) => {
        const bound = outcomeDisplayName(i, raceBinding)
        if (!bound.startsWith('Team #')) return bound
        return rosterNames[i] || bound
      }),
    [outcomeCount, raceBinding, rosterNames]
  )

  const outcomeColors = useMemo(
    () => colorsForOutcomes(numOutcomes, raceBinding),
    [numOutcomes, raceBinding]
  )

  // The winner, named the way the rest of the page names it. A race bound to
  // the atlas knows its teams by lander, not by the id of their Team NFT.
  const winner = useMemo(() => {
    if (winningTeamId <= 0n) return undefined
    const index = deprize?.teamIds.findIndex((id) => id === winningTeamId) ?? -1
    const bound = index >= 0 ? raceBinding?.outcomes[index] : undefined
    const label = index >= 0 ? predictionLabels[index] : undefined
    return {
      name: (bound && label) || winningTeamName || label || `Team #${winningTeamId}`,
      href: bound?.field
        ? undefined
        : bound?.projectId
        ? `/moonbase/${bound.projectId}`
        : `/team/${winningTeamId}`,
    }
  }, [deprize?.teamIds, predictionLabels, raceBinding, winningTeamId, winningTeamName])

  // Display order only — `market.outcomes` stays contract-index aligned.
  const rankedOutcomes = useMemo(
    () =>
      rankOutcomes(market.outcomes, {
        isField: (i) => !!raceBinding?.outcomes[i]?.field,
        winningIndex: showResolved && market.winningIndex >= 0 ? market.winningIndex : undefined,
      }),
    [market.outcomes, raceBinding, showResolved, market.winningIndex],
  )

  // Everyone who put ETH behind an outcome. They belong on the callers list
  // next to the Citizens who wrote a prediction.
  const bettorAddresses = useMemo(
    () => [
      ...new Set(
        [...activity.priorBets, ...activity.bets].map((bet) => bet.bettor.toLowerCase()),
      ),
    ],
    [activity.bets, activity.priorBets],
  )
  const positionBets = useMemo(
    () => [...activity.priorBets, ...activity.bets],
    [activity.bets, activity.priorBets],
  )

  const stakedEthByOutcome = useMemo(() => {
    const totals = Array.from({ length: numOutcomes }, () => 0)
    for (const bet of activity.bets) {
      if (bet.outcomeIndex >= 0 && bet.outcomeIndex < totals.length) {
        totals[bet.outcomeIndex] += bet.costEth
      }
    }
    return totals
  }, [activity.bets, numOutcomes])

  const resolvedVector = useMemo(() => {
    if (!market.payoutDen || market.payoutDen <= 0n) return null
    const den = Number(market.payoutDen)
    if (!Number.isFinite(den) || den <= 0) return null
    return market.outcomes.map((outcome) => {
      const num = Number(market.payoutNums[outcome.index] ?? 0n)
      return Number.isFinite(num) ? num / den : 0
    })
  }, [market.payoutDen, market.payoutNums, market.outcomes])

  const redeemValues = useMemo(() => {
    const m = new Map<number, number>()
    if (!showResolved) return m
    for (const o of market.outcomes) {
      if (o.balanceWei === undefined) continue
      m.set(
        o.index,
        Number(
          positionRedeemValue(
            o.balanceWei,
            market.payoutNums[o.index] ?? 0n,
            market.payoutDen ?? 0n,
          ),
        ) / Number(UNIT),
      )
    }
    return m
  }, [showResolved, market.outcomes, market.payoutNums, market.payoutDen])

  const pageNotices = useMemo<NoticeItem[]>(() => {
    const items: NoticeItem[] = []
    if (market.error) {
      items.push({
        id: 'market-error',
        tone: 'red',
        priority: 0,
        body: 'The market did not load. Refresh the page to try again.',
      })
    }
    const paused = pausedMarketNotice({
      bettingOpen: !!deprize?.bettingOpen,
      marketStage: market.stage,
      reason: competition.pausedNotice,
    })
    // Ahead of every other amber notice, since only one of those is shown.
    if (paused) items.push({ id: 'market-paused', tone: 'amber', priority: 0, body: paused })
    const notice = onrampReturn.notice
    if (notice?.kind === 'wrong-wallet') {
      items.push({
        id: 'onramp-wrong-wallet',
        tone: 'amber',
        priority: 1,
        body: `Connect the wallet you funded (${notice.fundedAddress}) to continue. The ETH is in that wallet.`,
      })
    } else if (notice?.kind === 'connect-wallet') {
      items.push({
        id: 'onramp-connect',
        tone: 'amber',
        priority: 2,
        body: 'Connect the wallet you funded to continue.',
      })
    } else if (notice?.kind === 'market-closed') {
      items.push({
        id: 'onramp-closed',
        tone: 'amber',
        priority: 3,
        body: notice.message,
      })
    }
    const prior = activity.priorBets
    if (prior.length > 0) {
      const eth = prior.reduce((s, b) => s + b.costEth, 0)
      const since = market.marketStartMs
        ? ` on ${new Date(market.marketStartMs).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`
        : ''
      items.push({
        id: 'prior-market-bets',
        tone: 'amber',
        priority: 10,
        body: `${prior.length === 1 ? '1 bet' : `${prior.length} bets`} (${eth.toFixed(4)} ETH) went into this prize's previous market, before it was upgraded${since}. Those positions still pay out if their team wins, but they don't count toward the current odds.`,
      })
    }
    return items
  }, [
    market.error,
    market.stage,
    deprize?.bettingOpen,
    competition.pausedNotice,
    onrampReturn.notice,
    activity.priorBets,
    market.marketStartMs,
  ])

  const heading = knownCompetition ? competition.title : `DePrize #${deprizeId}`
  const category = raceGoal ? goalIndexCategory(raceGoal) : undefined
  const frame = {
    title: knownCompetition ? `${competition.title} DePrize` : heading,
    description: competition.metaDescription,
    artwork: prizeArtwork(raceGoal?.id, category),
  }
  const headerProps = {
    title: heading,
    question: knownCompetition ? prizeQuestion(competition.tagline) : undefined,
    raceGoal,
    chainSlug,
    articleHref: competition.articleHref,
  }

  // --- Render states ---
  if (goalFromSlug && boundFromSlug === undefined) {
    return <GoalDePrizeDetail goal={goalFromSlug} chainSlug={chainSlug} />
  }
  // Prize numbers start at 1, so 0 can never load.
  if (router.isReady && !deprizeId) {
    return (
      <PrizeMessage heading="We can’t find that prize" chainSlug={chainSlug}>
        It may have moved, or the link may be wrong.
      </PrizeMessage>
    )
  }
  if (router.isReady && !registryConfigured) {
    return (
      <PrizeMessage heading="No prizes here yet" chainSlug={chainSlug}>
        DePrize isn’t set up on {deprizeChainLabel(chainSlug)} yet.
      </PrizeMessage>
    )
  }
  // One failed refresh must not take away a page that already loaded.
  if (error && !deprize) {
    return (
      <PrizeMessage heading="This prize did not load" chainSlug={chainSlug}>
        Refresh the page to try again.
      </PrizeMessage>
    )
  }
  if (deprizeId === undefined || !deprize || deprize.deprizeId !== deprizeId) {
    return (
      <PrizeFrame {...frame} header={<PrizeHeader {...headerProps} />}>
        <div className={p.chartEmpty} style={{ minHeight: '24rem' }} role="status">
          Loading the prize…
        </div>
      </PrizeFrame>
    )
  }
  if (deprize.state === DePrizeState.NONE) {
    // The Sepolia rehearsal is internal; never offer it as an alternative.
    const elsewhere = findDePrizeChainSlugs(deprizeId).filter(
      (slug) => slug !== chainSlug && slug !== 'sepolia'
    )
    return (
      <PrizeMessage heading="We can’t find that prize" chainSlug={chainSlug}>
        {elsewhere.length === 0 ? (
          <>There is no DePrize #{deprizeId}.</>
        ) : (
          <>
            DePrize #{deprizeId} is on{' '}
            {elsewhere.map((slug, i) => (
              <span key={slug}>
                {i > 0 ? ' and ' : ''}
                <Link href={deprizePrefixedHref(slug, deprizeId)} className={p.inline}>
                  {deprizeChainLabel(slug)}
                </Link>
              </span>
            ))}
            .
          </>
        )}
      </PrizeMessage>
    )
  }

  // "Open" next to a live market says nothing; badge only when something is off.
  const abnormalStatus = !!bettingBlockedReason && !bettingBlockedReason.startsWith('Loading')
  const showBadge = abnormalStatus || deprize.state !== DePrizeState.OPEN
  const explorerTxBase = EXPLORER_TX[chainSlug] ?? 'https://etherscan.io/tx/'
  const hasLineage = deprize.state === DePrizeState.SUPERSEDED
  const liveTipId = resolveLiveDePrizeId(chainSlug, deprizeId)
  const reported = !!market.payoutDen && market.payoutDen > 0n
  const showFreePrediction =
    numOutcomes > 0 && !showResolved && !reported && !hasLineage && liveTipId === deprizeId

  return (
    <PrizeFrame
      {...frame}
      header={
        <PrizeHeader
          {...headerProps}
          showBadge={showBadge}
          state={deprize.state}
          statusLabelOverride={statusLabelOverride}
          badgeTitle={abnormalStatus ? bettingBlockedReason : undefined}
          abnormalStatus={abnormalStatus}
          winner={winner}
          showResolved={showResolved}
        >
          {jbProjectId !== undefined && (
            <PrizeAvailable eth={poolEth} loading={prizePool.loading} />
          )}
          {showFreePrediction && (
            <a href="#deprize-forecast" className={`${home.button} ${p.cta}`}>
              Predict for free
            </a>
          )}
        </PrizeHeader>
      }
    >
      <div className={p.layout}>
        <div className={p.main}>
        <ProvenanceFooter
          hasLineage={hasLineage}
          chainSlug={chainSlug}
          state={deprize.state}
          supersededBy={competition.supersededBy}
        />
        {showResolved && (
          <ClaimPanel
            deprizeId={deprizeId}
            chain={chain}
            account={account}
            resolved={showResolved}
            isRefundVector={showRefundVector}
            winningTeamName={winner?.name}
            jbProjectId={deprize.jbProjectId}
            refreshNonce={refreshNonce}
            onDone={refreshAll}
          />
        )}
        <NoticeStack items={pageNotices} />
        {betUnavailableReason && !showResolved && (
          <p className={`${p.note} ${p.noTicket}`}>{betUnavailableReason}.</p>
        )}
        <OddsSection
          numOutcomes={numOutcomes}
          activityLoading={activity.loading}
          activityError={activity.error}
          betsLength={activity.bets.length}
          history={odds.history}
          labels={predictionLabels}
          colors={outcomeColors}
          domainStartMs={market.marketStartMs}
          markers={odds.markers}
          oddsLoading={odds.loading}
        />
        <PositionSection
          userAddress={userAddress}
          numOutcomes={numOutcomes}
          outcomes={market.outcomes}
          labels={predictionLabels}
          colors={outcomeColors}
          bets={positionBets}
          sells={activity.sells}
          sellQuotes={sellQuotes}
          redeemValues={redeemValues}
          showResolved={showResolved}
          isRefundVector={showRefundVector}
          winningIndex={market.winningIndex}
          tradingHalted={tradingHalted}
          explorerTxBase={explorerTxBase}
          onCashOut={(i) => setExitIndex(i)}
          loading={activity.loading}
        />
        <ForecastSlot
          chainSlug={chainSlug}
          deprizeId={deprizeId as number}
          labels={predictionLabels}
          marketPercents={market.outcomes.map((o) => o.probability)}
          liveTipId={liveTipId}
          reported={reported}
          resolvedVector={resolvedVector}
          numOutcomes={numOutcomes}
          rankedOutcomes={rankedOutcomes}
          teamIds={deprize.teamIds}
          raceBinding={raceBinding}
          teamContract={teamContract}
          outcomeColors={outcomeColors}
          // `loading` flips on wallet connect and the post-bet refresh, after the
          // payout read has already settled. Lock only until that denominator
          // is known, or Predict no-ops and the citizen forecast is never saved.
          marketLoading={market.marketConfigured && !market.payoutSettled}
          showResolved={showResolved}
          isRefundVector={showRefundVector}
          winningIndex={market.winningIndex}
          bettingOpen={bettingAllowed}
          tradingHalted={tradingHalted}
          userAddress={userAddress}
          withdrawnByTeamId={withdrawnByTeamId}
          onBet={openPredict}
          stakedEthByOutcome={stakedEthByOutcome}
          stakedState={
            activity.bets.length > 0
              ? undefined
              : activity.error
              ? 'failed'
              : activity.loading
              ? 'loading'
              : undefined
          }
          mode={windowMode === 'bet' && canPlaceBet ? 'bet' : 'predict'}
          onModeChange={setWindowMode}
          modalIndex={betIndex}
          onModalClose={() => setBetIndex(null)}
          renderBet={
            account && market.marketAddress
              ? ({ index, onClose, onPlaced }) => (
                  <BetModal
                    embedded
                    deprizeId={deprizeId}
                    outcomeIndex={index}
                    teamName={
                      predictionLabels[index] || outcomeDisplayName(index, raceBinding)
                    }
                    probability={market.outcomes[index]?.probability ?? NaN}
                    numOutcomes={numOutcomes}
                    mintAddress={mintAddress}
                    marketAddress={market.marketAddress!}
                    jbProjectId={deprize.jbProjectId}
                    chain={chain}
                    account={account}
                    spendableEth={spendable}
                    initialAmountEth={onrampReturn.prefillEth ?? (ticketAmountEth || undefined)}
                    fundsArrived={onrampReturn.fundsArrived}
                    onClose={onClose}
                    onDone={refreshAll}
                    onPlaced={onPlaced}
                  />
                )
              : undefined
          }
        />
        <DePrizeQuestionCard
          description={raceGoal?.description}
          criteria={raceGoal?.criteria}
        />
        {raceBinding?.sharedGoalId === TOUCHDOWN_RACE_GOAL_ID && <TouchdownTeaser variant="prize" />}
        {raceBinding?.sharedGoalId === FIRST_TRACKS_RACE_GOAL_ID && <FirstTracksTeaser variant="prize" />}
        {isRaceBindingComplete(raceBinding?.outcomes) && (
          <p className={p.note}>{ROSTER_DISCLAIMER}</p>
        )}
        </div>
        <StickyRail>
        <div className={p.stack}>
        <TradeTicket
          labels={predictionLabels}
          colors={outcomeColors}
          probabilities={market.outcomes.map((o) => o.probability)}
          order={rankedOutcomes.map((o) => o.index)}
          resolved={showResolved}
          showFreePrediction={showFreePrediction}
          bettingAllowed={canPlaceBet}
          betUnavailableReason={betUnavailableReason}
          amountEth={ticketAmountEth}
          onAmountChange={setTicketAmountEth}
          onPredict={openPredict}
        />
        <PrizePoolSlot
          poolUsd={poolUsd}
          asOf={poolAsOf}
          poolEth={poolEth}
          poolLoading={prizePool.loading}
          volumeEth={
            activity.error || (activity.loading && activity.bets.length === 0)
              ? null
              : activity.totalStakedEth
          }
          volumeLoading={activity.loading && activity.bets.length === 0}
          deprizeId={deprizeId}
          jbProjectId={jbProjectId}
          prizeTitle={competition.title}
          chain={chain}
          account={account}
          refreshNonce={refreshNonce}
          onFunded={refreshAll}
          labels={predictionLabels}
          bettorAddresses={bettorAddresses}
        />
        </div>
        </StickyRail>
        <div className={p.after}>
        <AdminSection
          deprizeId={deprizeId as number}
          chain={chain}
          account={account}
          state={deprize.state}
          teamIds={deprize.teamIds}
          cancellationPending={deprize.cancellationPending}
          marketAddress={market.marketAddress}
          numOutcomes={numOutcomes}
          stage={market.stage}
          resolved={market.resolved}
          marketFeesWei={market.marketFeesWei}
          jbProjectId={deprize.jbProjectId}
          onDone={refreshAll}
        />
        </div>
      </div>

      {/* Exit modal */}
      {exitIndex !== null && market.marketAddress && account && (
        <ExitPositionModal
          deprizeId={deprizeId}
          outcomeIndex={exitIndex}
          teamName={predictionLabels[exitIndex] || outcomeDisplayName(exitIndex, raceBinding)}
          balanceWei={market.outcomes[exitIndex]?.balanceWei ?? 0n}
          positionId={market.outcomes[exitIndex]?.positionId ?? 0n}
          numOutcomes={numOutcomes}
          marketAddress={market.marketAddress}
          chain={chain}
          account={account}
          onClose={() => setExitIndex(null)}
          onDone={refreshAll}
        />
      )}
    </PrizeFrame>
  )
}

function PrizeFrame({
  title,
  description,
  artwork,
  header,
  children,
}: {
  title: string
  description?: string
  artwork: PrizeArtwork
  header: ReactNode
  children?: ReactNode
}) {
  return (
    <>
      <Head title={title} description={deprizeOgDescription(description)} />
      <PrizeShell artwork={artwork} header={header}>
        {children}
      </PrizeShell>
    </>
  )
}

/** Nothing to show: say why, and lead back to the prizes there are. */
function PrizeMessage({
  heading,
  chainSlug,
  children,
}: {
  heading: string
  chainSlug: string
  children: ReactNode
}) {
  return (
    <PrizeFrame
      title={heading}
      artwork={BASE_ARTWORK}
      header={
        <>
          <h1 className={`${home.display} ${p.name}`}>{heading}</h1>
          <p className={p.question}>{children}</p>
          <div className={p.headActions}>
            <CitizenButton href={deprizeIndexHref(chainSlug)}>See all prizes</CitizenButton>
          </div>
        </>
      }
    />
  )
}
