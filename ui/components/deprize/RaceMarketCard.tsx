// One capability race on the /deprize index: name, prize and free prediction,
// then a ranked list of competitors with their chance. A race with no market
// yet shows who is trying and when. Sources every race straight from
// the Moon Base Zero atlas (`SEED_ATLAS.sharedGoals`) so the index always
// matches what's on the globe, instead of raw on-chain registry ids that may
// include unrelated fixtures.
//
// A race bets for real once `competitions.ts` binds it to a deployed DePrize
// market (only one does today). Every other race still renders fully —
// odds, a pool figure, and a working Buy flow — backed by the local demo
// ledger in `lib/deprize/mockMarket.ts` so the whole product can be tested
// before every race has a contract.
import { useDemoMarketsEnabled } from 'const/flags'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import type { Chain } from 'thirdweb'
import {
  deprizePrefixedHref,
  findDePrizeIdForGoal,
  getDePrizeCompetition,
  getDePrizeRaceBinding,
  isCompetitiveRace,
  isDePrizeGoalMarketBound,
} from '@/lib/deprize/competitions'
import { MarketStage, OUTCOME_COLORS, UNIT } from '@/lib/deprize/constants'
import { fmt } from '@/lib/deprize/format'
import { exitMockPosition, useMockMarket } from '@/lib/deprize/mockMarket'
import { outcomeColors } from '@/lib/deprize/outcomeColors'
import { targetYears } from '@/lib/deprize/presentation'
import { raceCardHeading } from '@/lib/deprize/raceCardHeading'
import { isMintConfigured } from '@/lib/deprize/status'
import { useDePrizeGoalOdds } from '@/lib/deprize/useDePrizeGoalOdds'
import useTotalFunding from '@/lib/juicebox/useTotalFunding'
import { goalIndexCategory, PROJECT_TYPE_LABEL } from '@/lib/lunar-atlas/display'
import type { Organization, Project, SharedGoal } from '@/lib/lunar-atlas/types'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import BetModal from '@/components/deprize/BetModal'
import CategoryIcon from '@/components/deprize/CategoryIcon'
import ClaimPanel from '@/components/deprize/ClaimPanel'
import DemoBetModal from '@/components/deprize/DemoBetModal'
import ExitPositionModal from '@/components/deprize/ExitPositionModal'
import HeroOddsChart from '@/components/deprize/HeroOddsChart'
import MarketHero from '@/components/deprize/MarketHero'
import MarketOutcomeRow from '@/components/deprize/MarketOutcomeRow'
import PredictLink from '@/components/deprize/PredictLink'
import PrizeAvailable from '@/components/deprize/PrizeAvailable'
import { TOUCH } from '@/components/deprize/detail/primitives'
import home from '@/components/home/citizen/CitizenHome.module.css'
import p from './Prize.module.css'

export type IndexTab = 'all' | 'positions'

type Competitor = { project: Project; organization?: Organization }

type OutcomeRowVM = {
  projectId: string
  name: string
  color: string
  probability: number
  heldQty: number | undefined
  // Real-market only
  outcomeIndex: number | undefined
  positionId: bigint | undefined
  balanceWei: bigint | undefined
}

function MoonbaseLink({ goalId }: { goalId: string }) {
  return (
    <a href={`/moonbase?race=${goalId}`} className={`${p.link} ${TOUCH}`}>
      See in Moonbase
    </a>
  )
}

function ArticleLink({ href }: { href: string }) {
  return (
    <Link href={href} className={`${p.link} ${TOUCH}`}>
      Read the guide
    </Link>
  )
}

export type RaceCardVariant = 'grid' | 'featured'

export default function RaceMarketCard({
  goal,
  competitors,
  chain,
  chainSlug,
  account,
  userAddress,
  spendableEth,
  refreshNonce,
  activeTab,
  bettingBlockedReason,
  onConnectWallet,
  onHasPosition,
  onDone,
  variant = 'grid',
  active = true,
}: {
  goal: SharedGoal
  competitors: Competitor[]
  chain: Chain
  chainSlug: string
  account: any
  userAddress: string | undefined
  spendableEth: number
  refreshNonce: number
  activeTab: IndexTab
  /** Set when region/geo rules block *real* (on-chain) betting. Demo markets ignore it. Not shown as copy. */
  bettingBlockedReason: boolean | undefined
  onConnectWallet: () => void
  onHasPosition: (sharedGoalId: string, has: boolean) => void
  onDone: () => void
  /** 'grid' (default, one of several side by side) · 'featured' (full width). */
  variant?: RaceCardVariant
  /** Featured only: false while the carousel slide is off-screen, which skips its chart. */
  active?: boolean
}) {
  const bound = isDePrizeGoalMarketBound(chainSlug, goal.id)
  const deprizeId = bound ? findDePrizeIdForGoal(chainSlug, goal.id) : undefined
  const binding = deprizeId !== undefined ? getDePrizeRaceBinding(chainSlug, deprizeId) : undefined
  const articleHref =
    deprizeId !== undefined ? getDePrizeCompetition(chainSlug, deprizeId).articleHref : undefined

  // Real on-chain bridge — cheap no-op RPC-wise when the race isn't bound
  // (deprizeId stays undefined, so useDePrize/useDePrizeMarket short-circuit).
  const live = useDePrizeGoalOdds(chain, goal.id, userAddress)

  const { totalFunding, isLoading: isLoadingFunding } = useTotalFunding(live.jbProjectId, chain)
  const realPoolEth =
    live.jbProjectId !== undefined && !isLoadingFunding
      ? Number(totalFunding) / Number(UNIT)
      : undefined

  const projectIds = useMemo(() => competitors.map((c) => c.project.id), [competitors])
  const impliedOdds = goal.market?.impliedOdds
  const demo = useMockMarket(goal.id, projectIds, impliedOdds, userAddress)
  const demoEnabled = useDemoMarketsEnabled()

  const boundColors = useMemo(
    () => outcomeColors(binding?.outcomes.length ?? 0, binding),
    [binding]
  )
  const outcomes: OutcomeRowVM[] = useMemo(
    () =>
      competitors.map((c, i) => {
        const color = OUTCOME_COLORS[i % OUTCOME_COLORS.length]
        if (bound) {
          const outcomeIndex = binding?.outcomes.findIndex(
            (o) => !o.field && o.projectId === c.project.id
          )
          const idx = outcomeIndex !== undefined && outcomeIndex >= 0 ? outcomeIndex : undefined
          const marketOutcome = idx !== undefined ? live.outcomes[idx] : undefined
          const probability = (live.oddsByProjectId?.[c.project.id] ?? 0) * 100
          return {
            projectId: c.project.id,
            // Atlas names can be family labels; the race's vehicle label
            // matches the Competitors table on the prize page.
            name:
              (idx !== undefined ? binding?.outcomes[idx]?.vehicleLabel : undefined) ??
              c.project.name,
            color: (idx !== undefined ? boundColors[idx] : undefined) ?? color,
            probability,
            heldQty:
              marketOutcome && Number.isFinite(marketOutcome.balance) && marketOutcome.balance > 0
                ? marketOutcome.balance
                : undefined,
            outcomeIndex: idx,
            positionId: marketOutcome?.positionId,
            balanceWei: marketOutcome?.balanceWei,
          }
        }
        const pos = demo.positions[c.project.id]
        return {
          projectId: c.project.id,
          name: c.project.name,
          color,
          probability: demo.odds[c.project.id] ?? 0,
          heldQty: demoEnabled && pos && pos.qty > 0 ? pos.qty : undefined,
          outcomeIndex: undefined,
          positionId: undefined,
          balanceWei: undefined,
        }
      }),
    [
      competitors,
      bound,
      binding,
      boundColors,
      live.outcomes,
      live.oddsByProjectId,
      demo.odds,
      demo.positions,
      demoEnabled,
    ]
  )

  // The chart plots market outcomes in on-chain order, including the open field.
  const chartSeries = useMemo(() => {
    const byProject = new Map(outcomes.map((o) => [o.projectId, o]))
    const rows = (binding?.outcomes ?? []).map((o, i) => {
      const row = o.field ? undefined : byProject.get(o.projectId)
      return { label: row?.name ?? 'Open field', color: boundColors[i] }
    })
    return { labels: rows.map((r) => r.label), colors: rows.map((r) => r.color) }
  }, [binding, boundColors, outcomes])

  const heldOutcomes = useMemo(() => outcomes.filter((o) => !!o.heldQty), [outcomes])
  const hasPosition = heldOutcomes.length > 0
  useEffect(() => {
    onHasPosition(goal.id, hasPosition)
  }, [goal.id, hasPosition, onHasPosition])

  // A single entrant has nowhere for odds to point — see isCompetitiveRace.
  // Every odds bar, Buy button, and pool figure below is gated on this so a
  // capability nobody has committed to building yet reads as an open goal,
  // not a market with a "leading" competitor priced at 100%.
  const hasRace = isCompetitiveRace(competitors.length)

  const tradingHalted = live.tradingHalted
  // Whether the on-chain market itself is tradable, independent of region —
  // drives the status pill so "Paused" always reflects the real market state.
  const marketTradable =
    !!live.bettingOpen &&
    live.mintBound &&
    isMintConfigured(live.mintAddress) &&
    !tradingHalted &&
    live.stage === MarketStage.Running
  // Buy and live odds only exist on a bound on-chain market. Unbound races
  // are a planning list: company names, no mock prices, no demo pool.
  const bettingOpenReal = marketTradable && !bettingBlockedReason
  const showLiveMarket = bound && hasRace
  const oddsPending = showLiveMarket && !live.resolved && !live.oddsByProjectId
  const bettingEnabled = showLiveMarket && bettingOpenReal
  // Free predictions use the prize page's own checks, independent of the ETH market.
  const forecastLink =
    showLiveMarket &&
    live.numOutcomes > 0 &&
    !live.resolved &&
    !live.payoutDen &&
    deprizeId !== undefined ? (
      <PredictLink
        deprizeId={deprizeId}
        chainSlug={chainSlug}
        title={goal.title}
        quiet={variant !== 'featured'}
      />
    ) : null

  // Stage is unknown until the first market read returns. Treating that as
  // "not Running" painted every live race as Paused, then flipped to Live.
  // Later polls set `loading` again; those must not hide a status we already have.
  const awaitingMarket = bound && hasRace && !live.resolved && live.stage === undefined
  const statusTone: 'live' | 'paused' | 'demo' | 'resolved' | 'concept' | null = !hasRace
    ? 'concept'
    : !bound
    ? 'demo'
    : live.resolved
    ? 'resolved'
    : awaitingMarket
    ? null
    : marketTradable
    ? 'live'
    : 'paused'
  const statusLabel = statusTone
    ? {
        live: 'Live',
        paused: 'Paused',
        demo: 'Planned',
        resolved: 'Resolved',
        concept: 'Planned',
      }[statusTone]
    : null
  // Live and Planned are the section headings. The pill stays for a market
  // that is paused or already settled, which those headings do not say.
  const showStatusPill = statusTone === 'paused' || statusTone === 'resolved'

  const category = goalIndexCategory(goal) ?? 'other'
  const years = targetYears(goal.targetWindow)
  const heading = raceCardHeading(goal)

  const poolEth = bound ? realPoolEth : demo.pool
  const poolLoading = bound && live.jbProjectId !== undefined && isLoadingFunding

  // Always the prize page. Bound races resolve the slug to the live DePrize;
  // unbound ones render the atlas detail at the same URL. Never moonbase —
  // the globe is a secondary link from the prize page, not the destination.
  const detailHref = deprizePrefixedHref(chainSlug, deprizeId ?? goal.id)

  const ranked = useMemo(
    () => [...outcomes].sort((a, b) => (b.probability || 0) - (a.probability || 0)),
    [outcomes]
  )
  // Unbound races keep roster order. Sorting them by mock odds would present
  // a fake leader.
  const ordered = showLiveMarket ? ranked : outcomes
  // Bet targets — only one of these is ever open at a time.
  const [realBetIndex, setRealBetIndex] = useState<number | null>(null)
  const [realExitOutcome, setRealExitOutcome] = useState<OutcomeRowVM | null>(null)
  const [demoBetProjectId, setDemoBetProjectId] = useState<string | null>(null)

  const handleBet = (outcome: OutcomeRowVM) => {
    if (!userAddress) {
      onConnectWallet()
      return
    }
    if (bound) {
      if (!bettingOpenReal || outcome.outcomeIndex === undefined || !live.marketAddress) return
      setRealBetIndex(outcome.outcomeIndex)
    } else {
      setDemoBetProjectId(outcome.projectId)
    }
  }

  const handleDemoExit = (outcome: OutcomeRowVM) => {
    const valueEth = exitMockPosition(goal.id, outcome.projectId, userAddress)
    toast.success(`Cashed out ${outcome.name} (demo) for ≈ ${fmt(valueEth)} ETH.`, {
      style: toastStyle,
    })
    onDone()
  }

  const betOutcome =
    realBetIndex !== null ? outcomes.find((o) => o.outcomeIndex === realBetIndex) : undefined
  const demoBetOutcome = demoBetProjectId
    ? outcomes.find((o) => o.projectId === demoBetProjectId)
    : undefined

  // Bet/exit modals are identical across variants — rendered once, reused below.
  const marketModals = (
    <>
      {betOutcome && account && live.marketAddress && deprizeId !== undefined && (
        <BetModal
          deprizeId={deprizeId}
          outcomeIndex={betOutcome.outcomeIndex!}
          teamName={betOutcome.name}
          probability={betOutcome.probability}
          numOutcomes={live.numOutcomes}
          mintAddress={live.mintAddress}
          marketAddress={live.marketAddress}
          jbProjectId={live.jbProjectId}
          chain={chain}
          account={account}
          spendableEth={spendableEth}
          onClose={() => setRealBetIndex(null)}
          onDone={() => {
            onDone()
            setRealBetIndex(null)
          }}
        />
      )}
      {demoBetOutcome && (
        <DemoBetModal
          sharedGoalId={goal.id}
          projectIds={projectIds}
          impliedOdds={impliedOdds}
          projectId={demoBetOutcome.projectId}
          teamName={demoBetOutcome.name}
          probability={demoBetOutcome.probability}
          address={userAddress}
          onClose={() => setDemoBetProjectId(null)}
          onDone={onDone}
        />
      )}
    </>
  )

  const meta = (
    <>
      {statusTone === 'live' && <span className={p.live}>Live</span>}
      {showStatusPill && statusLabel && <span className={p.badge}>{statusLabel}</span>}
      <span>
        <CategoryIcon category={category} />
        {PROJECT_TYPE_LABEL[category]}
      </span>
      {years && <span>{years}</span>}
    </>
  )
  const outcomeRow = (o: OutcomeRowVM) => (
    <MarketOutcomeRow
      key={o.projectId}
      name={o.name}
      color={o.color}
      probability={o.probability}
      showOdds={showLiveMarket}
      loading={oddsPending}
      heldQty={o.heldQty}
      onBet={bettingEnabled ? () => handleBet(o) : undefined}
    />
  )
  const moreLink = (shown: number) =>
    ordered.length > shown ? (
      <a href={detailHref} className={`${p.link} ${TOUCH}`}>
        {ordered.length - shown} more
        <span className="sr-only"> in {heading.name}</span>
      </a>
    ) : null

  // --- "My Positions" view: only render if this race is held ---
  if (activeTab === 'positions') {
    if (!hasPosition) return null
    return (
      <article className={p.card}>
        <div>
          <p className={p.meta}>{meta}</p>
          <h3 className={`${home.title} ${p.cardTitle}`}>
            <a href={detailHref}>{heading.name}</a>
          </h3>
        </div>
        <div>
          {heldOutcomes.map((o) => (
            <div key={o.projectId} className={p.held}>
              <div>
                <p className={p.outcomeName}>
                  <span aria-hidden className={p.swatch} style={{ background: o.color }} />
                  {o.name}
                </p>
                <p className={p.holding}>
                  {bound && live.resolved
                    ? o.outcomeIndex === live.winningIndex
                      ? 'Won'
                      : live.isRefundVector
                      ? 'No winner'
                      : 'Lost'
                    : `Pays ${fmt(o.heldQty ?? 0)} ${bound ? 'ETH' : 'demo ETH'} if it wins`}
                </p>
              </div>
              {bound ? (
                !live.resolved &&
                !tradingHalted && (
                  <button
                    type="button"
                    onClick={() => setRealExitOutcome(o)}
                    aria-label={`Cash out ${o.name}`}
                    className={`${p.small} ${TOUCH}`}
                  >
                    Cash out
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => handleDemoExit(o)}
                  className={`${p.small} ${TOUCH}`}
                >
                  Cash out (demo)
                </button>
              )}
            </div>
          ))}
        </div>
        {bound && live.resolved && deprizeId !== undefined && account && (
          <ClaimPanel
            deprizeId={deprizeId}
            chain={chain}
            account={account}
            resolved={live.resolved}
            isRefundVector={live.isRefundVector}
            jbProjectId={live.jbProjectId}
            refreshNonce={refreshNonce}
            onDone={onDone}
          />
        )}
        <div className={p.links}>
          <a href={detailHref} className={`${p.link} ${TOUCH}`}>
            See the prize
          </a>
          <MoonbaseLink goalId={goal.id} />
        </div>
        {realExitOutcome && account && live.marketAddress && deprizeId !== undefined && (
          <ExitPositionModal
            deprizeId={deprizeId}
            outcomeIndex={realExitOutcome.outcomeIndex!}
            teamName={realExitOutcome.name}
            balanceWei={realExitOutcome.balanceWei ?? 0n}
            positionId={realExitOutcome.positionId ?? 0n}
            numOutcomes={live.numOutcomes}
            marketAddress={live.marketAddress}
            chain={chain}
            account={account}
            onClose={() => setRealExitOutcome(null)}
            onDone={() => {
              onDone()
              setRealExitOutcome(null)
            }}
          />
        )}
      </article>
    )
  }

  // --- Featured: the main live prize, at full width ---
  if (variant === 'featured') {
    return (
      <>
        <MarketHero
          meta={meta}
          title={heading.name}
          subtitle={heading.subtitle}
          href={detailHref}
          pool={showLiveMarket ? <PrizeAvailable eth={poolEth} loading={poolLoading} /> : undefined}
          action={forecastLink}
          rows={ordered.slice(0, 5).map(outcomeRow)}
          more={moreLink(5)}
          chart={
            showLiveMarket && active && chartSeries.labels.length > 0 ? (
              <HeroOddsChart
                deprizeId={live.deprizeId}
                market={live.market}
                chain={chain}
                labels={chartSeries.labels}
                colors={chartSeries.colors}
                refreshNonce={refreshNonce}
              />
            ) : null
          }
          links={
            <>
              <a href={detailHref} className={`${p.link} ${TOUCH}`}>
                See the prize
              </a>
              {articleHref && <ArticleLink href={articleHref} />}
              <MoonbaseLink goalId={goal.id} />
            </>
          }
        />
        {marketModals}
      </>
    )
  }

  // --- No market yet: who is trying, and when ---
  if (!showLiveMarket) {
    return (
      <article className={p.plan}>
        <p className={p.meta}>{meta}</p>
        <h3 className={`${home.title} ${p.planTitle}`}>
          <a href={detailHref}>{heading.name}</a>
        </h3>
        {heading.subtitle && <p>{heading.subtitle}</p>}
        <p className={p.teams}>
          {outcomes.map((o) => o.name).join(', ')}
          {!hasRace && '. No one is competing with them yet.'}
        </p>
        <div className={p.links}>
          <MoonbaseLink goalId={goal.id} />
        </div>
        {marketModals}
      </article>
    )
  }

  // --- Another live prize, next to its siblings ---
  return (
    <article className={p.card}>
      <div>
        <p className={p.meta}>{meta}</p>
        <h3 className={`${home.title} ${p.cardTitle}`}>
          <a href={detailHref}>{heading.name}</a>
        </h3>
        {heading.subtitle && <p className={p.cardText}>{heading.subtitle}</p>}
      </div>
      <div className={p.cardFoot}>
        <PrizeAvailable eth={poolEth} loading={poolLoading} size="card" />
        {forecastLink}
      </div>
      <div>
        <ul className={p.outcomes}>{ordered.slice(0, 4).map(outcomeRow)}</ul>
        {moreLink(4)}
      </div>
      <div className={p.links}>
        <a href={detailHref} className={`${p.link} ${TOUCH}`}>
          See the prize
        </a>
        {articleHref && <ArticleLink href={articleHref} />}
        <MoonbaseLink goalId={goal.id} />
      </div>
      {marketModals}
    </article>
  )
}
