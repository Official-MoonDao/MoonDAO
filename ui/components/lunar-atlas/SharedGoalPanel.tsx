// A race, opened from the Moon base: the question, who is in it, and one way to answer.
// Tapping a team flies to its machine and puts it in the button at the bottom. How the race
// is won, where the prize goes and the rest are one line each until opened.
import { XMarkIcon } from '@heroicons/react/24/outline'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Chain } from 'thirdweb'
import { isLadderGoal } from '@/lib/deprize/capabilityLadder'
import {
  OPEN_FIELD_PROJECT_ID,
  ROSTER_DISCLAIMER,
  deprizePrefixedHref,
  findDePrizeIdForGoal,
  getDePrizeRaceBinding,
  isCompetitiveRace,
  isDePrizeGoalMarketBound,
} from '@/lib/deprize/competitions'
import { DEPRIZE_TERMS_URL, positionRedeemValue, UNIT } from '@/lib/deprize/constants'
import { fmt } from '@/lib/deprize/format'
import type { Outcome } from '@/lib/deprize/useDePrizeMarket'
import { atlasForecastBook } from '@/lib/forecasts/atlasBook'
import { earthSideVenue, participationKind } from '@/lib/lunar-atlas/display'
import { raceCopy, raceYears } from '@/lib/lunar-atlas/raceCopy'
import { teamMaker, teamName } from '@/lib/lunar-atlas/teamName'
import type { Organization, Project, SharedGoal } from '@/lib/lunar-atlas/types'
import ClaimPanel from '@/components/deprize/ClaimPanel'
import ExitPositionModal from '@/components/deprize/ExitPositionModal'
import ForecastPredictModal from '@/components/deprize/ForecastPredictModal'
import FirstTracksTeaser, {
  FIRST_TRACKS_RACE_GOAL_ID,
} from '@/components/first-tracks/FirstTracksTeaser'
import home from '@/components/home/citizen/CitizenHome.module.css'
import b from '@/components/moonbase/BasePanel.module.css'
import Fold from '@/components/moonbase/Fold'
import TouchdownTeaser, { TOUCHDOWN_RACE_GOAL_ID } from '@/components/touchdown/TouchdownTeaser'

export type Competitor = {
  project: Project
  organization?: Organization
}

type SharedGoalPanelProps = {
  goal: SharedGoal
  /** Front-runner first. The machine panel walks them in the same order. */
  competitors: Competitor[]
  /** The team tapped last: its machine is in view and in the button. */
  pickedId?: string | null
  onPick: (projectId: string | null) => void
  /** Open the machine's own panel. */
  onDetails: (projectId: string) => void
  onClose: () => void
  /** Bound DePrize id when this race has an on-chain market. */
  deprizeId?: number
  /** Chain slug for the binding lookup. */
  chainSlug?: string
  /** Formatted prize-pool total, e.g. "0.042 ETH". */
  prizePoolLabel?: string
  // Predict opens the DePrize forecast window. Cash out and claim stay on the base. All
  // optional so the panel still renders for unbound races.
  chain?: Chain
  account?: any
  marketAddress?: string
  numOutcomes?: number
  /** Live per-outcome odds/balance/positionId, same shape as the detail page. */
  outcomes?: Outcome[]
  /** Configured market whose payout read has not finished. Predict stays closed. */
  payoutPending?: boolean
  /** True while this race's live odds read has not settled. */
  oddsLoading?: boolean
  tradingHalted?: boolean
  resolved?: boolean
  winningIndex?: number
  isRefundVector?: boolean
  payoutDen?: bigint
  payoutNums?: bigint[]
  jbProjectId?: number | bigint
  refreshNonce?: number
  /** Bump the parent's refresh after a bet, cash out, or claim. */
  onDone?: () => void
}

const ANY_OTHER_TEAM = 'Any other team'

export default function SharedGoalPanel({
  goal,
  competitors,
  pickedId = null,
  onPick,
  onDetails,
  onClose,
  deprizeId,
  chainSlug,
  prizePoolLabel,
  chain,
  account,
  marketAddress,
  numOutcomes = 0,
  outcomes,
  payoutPending = false,
  oddsLoading = false,
  tradingHalted = false,
  resolved = false,
  winningIndex = -1,
  isRefundVector = false,
  payoutDen,
  payoutNums,
  jbProjectId,
  refreshNonce = 0,
  onDone,
}: SharedGoalPanelProps) {
  // A registry id alone is not enough — incomplete race bindings must not show a market.
  // Match the bridge gate.
  const bound = !!chainSlug && isDePrizeGoalMarketBound(chainSlug, goal.id)
  // A single entrant has nowhere for odds to point at — see isCompetitiveRace. Today that is
  // only the mass driver, a concept study nobody has committed to. Without this gate its lone
  // row would price at 100% and offer Predict, as if MoonDAO had named it the winner.
  const hasRace = isCompetitiveRace(competitors.length)
  const venue = earthSideVenue(goal.id)
  const marketDeprizeId = bound ? deprizeId ?? findDePrizeIdForGoal(chainSlug!, goal.id) : undefined
  // Every race has a prize page: a bound one by market id, the rest by goal slug.
  const prizeHref = chainSlug
    ? deprizePrefixedHref(chainSlug, marketDeprizeId ?? goal.id)
    : `/deprize/${marketDeprizeId ?? goal.id}`
  const binding =
    marketDeprizeId !== undefined && chainSlug
      ? getDePrizeRaceBinding(chainSlug, marketDeprizeId)
      : undefined

  // Predict / cash-out. Reset during render when the race changes so a stale index can never
  // target the next market.
  const [savedForecastPick, setSavedForecastPick] = useState<number | null>(null)
  const [predictIndex, setPredictIndex] = useState<number | null>(null)
  const [predictName, setPredictName] = useState('')
  const [exitIndex, setExitIndex] = useState<number | null>(null)
  // "Any other team" has no machine on the base, so the page doesn't know about it.
  const [fieldPicked, setFieldPicked] = useState(false)
  const [trackedGoalId, setTrackedGoalId] = useState(goal.id)
  if (trackedGoalId !== goal.id || (resolved && (predictIndex !== null || exitIndex !== null))) {
    setTrackedGoalId(goal.id)
    setSavedForecastPick(null)
    setPredictIndex(null)
    setPredictName('')
    setExitIndex(null)
    setFieldPicked(false)
  }

  const outcomeLabels = useMemo(
    () =>
      Array.from({ length: numOutcomes }, (_, index) => {
        const slot = binding?.outcomes[index]
        if (slot?.field) return 'Open Field'
        const match = competitors.find((c) => c.project.id === slot?.projectId)
        return match ? teamName(goal.id, match.project) : `Team #${index + 1}`
      }),
    [numOutcomes, binding, competitors, goal.id]
  )

  // A race with no DePrize still takes free predictions, one outcome per competitor, under a
  // reserved forecast id. No ETH market is implied. Labels follow the frozen slot list, not
  // the roster order.
  const forecastBook = useMemo(
    () => (!bound && hasRace ? atlasForecastBook(goal.id, goal.projectIds) : undefined),
    [bound, hasRace, goal.id, goal.projectIds]
  )
  const bookLabels = useMemo(() => {
    const ids = forecastBook ? forecastBook.outcomeIds : goal.projectIds
    return ids.map(
      (projectId, index) =>
        competitors.find((c) => c.project.id === projectId)?.project.name ?? `Team #${index + 1}`
    )
  }, [forecastBook, goal.projectIds, competitors])
  const forecastVoteId = bound ? marketDeprizeId : forecastBook?.voteId
  const forecastOutcomeCount = bound ? numOutcomes : forecastBook ? forecastBook.numOutcomes : 0
  const forecastLabels = bound ? outcomeLabels : bookLabels

  const outcomeAt = (index: number | undefined): Outcome | undefined =>
    index === undefined ? undefined : outcomes?.[index]

  const openPredict = (index: number | undefined, name: string) => {
    if (index === undefined || (bound && payoutPending) || forecastOutcomeCount <= index) return
    setPredictIndex(index)
    setPredictName(name)
  }

  const nameForOutcome = (index: number): string => {
    const outcomeBinding = binding?.outcomes[index]
    if (outcomeBinding?.field) return 'Open Field'
    const match = competitors.find((c) => c.project.id === outcomeBinding?.projectId)
    return match ? teamName(goal.id, match.project) : `Team #${index + 1}`
  }

  const marketStatus = goal.market?.status ?? 'none'
  // Seed impliedOdds are curator placeholders. A bound race keeps them until the live read
  // replaces the market, so they must not render as odds.
  const liveOddsReady = hasRace && bound && (marketStatus === 'live' || marketStatus === 'resolved')
  const awaitingOdds = hasRace && bound && oddsLoading && !liveOddsReady
  const odds = liveOddsReady ? goal.market?.impliedOdds : undefined
  const fieldOdds = odds?.[OPEN_FIELD_PROJECT_ID]
  const fieldOutcomeIndex = binding?.outcomes.findIndex((o) => o.field) ?? -1
  const showField = bound && fieldOdds != null && Number.isFinite(fieldOdds)

  const outcomeIndexFor = (projectId: string): number | undefined => {
    if (!binding) return undefined
    const i = binding.outcomes.findIndex((o) => !o.field && o.projectId === projectId)
    return i >= 0 ? i : undefined
  }
  const forecastIndexFor = (projectId: string): number | undefined =>
    bound ? outcomeIndexFor(projectId) : forecastBook?.outcomeIndexOf(projectId)

  const holds = (outcome: Outcome | undefined) =>
    bound && !!outcome && Number.isFinite(outcome.balance) && outcome.balance > 0

  const redeemValue = (index: number | undefined): number | undefined => {
    const outcome = outcomeAt(index)
    if (!bound || !resolved || index === undefined || !payoutDen) return undefined
    if (outcome?.balanceWei === undefined) return undefined
    return (
      Number(positionRedeemValue(outcome.balanceWei, payoutNums?.[index] ?? 0n, payoutDen)) /
      Number(UNIT)
    )
  }

  /** What this visitor has on a team, in a word or two. */
  const stake = (index: number | undefined): string | undefined => {
    const outcome = outcomeAt(index)
    if (!holds(outcome)) return undefined
    if (!resolved) return `You hold ${fmt(outcome!.balance, 3)}`
    const value = redeemValue(index)
    const worth = value === undefined ? '' : `, ${fmt(value)} ETH`
    if (index === winningIndex) return `You won${worth}`
    return isRefundVector ? `Refund${worth}` : 'Lost'
  }

  const copy = raceCopy(goal.id)
  const years = raceYears(goal.targetWindow)
  const split = goal.market?.payoutSplit
  const winningTeamName = resolved && winningIndex >= 0 ? nameForOutcome(winningIndex) : undefined
  // Night Shift's own sentence already says its prize is being planned.
  const prize =
    bound && prizePoolLabel
      ? `${prizePoolLabel} prize`
      : !bound && hasRace && !isLadderGoal(goal.id)
      ? 'no prize yet'
      : undefined

  const picked = fieldPicked ? undefined : competitors.find((c) => c.project.id === pickedId)
  const pickedName = fieldPicked ? ANY_OTHER_TEAM : picked && teamName(goal.id, picked.project)
  const pickedIndex = fieldPicked
    ? fieldOutcomeIndex
    : picked
    ? forecastIndexFor(picked.project.id)
    : undefined
  const pickedOutcome = bound ? outcomeAt(pickedIndex) : undefined
  const canPredict =
    hasRace && !resolved && forecastVoteId !== undefined && pickedIndex !== undefined
  const predicted = pickedIndex !== undefined && savedForecastPick === pickedIndex

  // Picked in the scene: bring its row into view.
  const listRef = useRef<HTMLUListElement>(null)
  useEffect(() => {
    if (!pickedId) return
    setFieldPicked(false)
    listRef.current
      ?.querySelector(`[data-team="${pickedId}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }, [pickedId])

  const row = (args: {
    id: string
    name: string
    under: string
    index: number | undefined
    chance: number | undefined
    pressed: boolean
    mark?: string
    onClick: () => void
  }) => {
    const mine = stake(args.index)
    const saved = args.index !== undefined && savedForecastPick === args.index
    const percent = args.chance === undefined ? undefined : Math.round(args.chance * 100)
    return (
      <li key={args.id}>
        <button
          type="button"
          className={b.team}
          data-team={args.id}
          aria-pressed={args.pressed}
          onClick={args.onClick}
        >
          <span>
            <span className={b.teamName}>{args.name}</span>
            <span className={b.teamOrg}>
              {saved && !resolved ? <span className={b.tag}>Your prediction</span> : args.under}
              {args.mark && ` · ${args.mark}`}
              {mine && (
                <>
                  {' · '}
                  <span className={b.tag}>{mine}</span>
                </>
              )}
            </span>
          </span>
          {percent !== undefined && <span className={b.chance}>{percent}%</span>}
          {awaitingOdds && <span className={b.wait} aria-hidden />}
          {percent !== undefined && (
            <span className={b.fill} style={{ ['--share' as string]: `${percent}%` }} aria-hidden />
          )}
        </button>
      </li>
    )
  }

  return (
    <>
      <div className={b.head}>
        <h2 className={b.question}>{copy?.question ?? goal.title}</h2>
        <button type="button" className={b.icon} onClick={onClose} aria-label="Close">
          <XMarkIcon aria-hidden strokeWidth={2} />
        </button>
      </div>

      <div className={b.scroll}>
        <p className={b.facts}>
          {copy?.name ?? goal.title}
          {prize && (
            <>
              {' · '}
              <b>{prize}</b>
            </>
          )}
          {years && (
            <>
              {' · '}
              <span className={b.whole}>{years}</span>
            </>
          )}
        </p>
        {copy && <p className={b.detail}>{copy.detail}</p>}

        {winningTeamName && (
          <p className={b.detail}>
            <span className={b.tag}>{winningTeamName} won.</span>
          </p>
        )}
        {/* The same helper as the prize page, so a decided race can be settled from here. */}
        {resolved && marketDeprizeId !== undefined && chain && account && (
          <ClaimPanel
            deprizeId={marketDeprizeId}
            chain={chain}
            account={account}
            resolved={resolved}
            isRefundVector={isRefundVector}
            winningTeamName={winningTeamName}
            jbProjectId={jbProjectId}
            refreshNonce={refreshNonce}
            onDone={() => onDone?.()}
          />
        )}

        {competitors.length > 0 && (
          <>
            <div className={b.listHead}>
              <h3>
                {resolved
                  ? 'Who was in it'
                  : hasRace
                  ? 'Tap who you think wins'
                  : 'The only study so far'}
              </h3>
              {odds && <span>Chance</span>}
              {awaitingOdds && (
                <span className="sr-only" role="status">
                  Loading the latest odds
                </span>
              )}
            </div>
            <ul className={b.teams} ref={listRef}>
              {competitors.map(({ project, organization }) => {
                const kind = participationKind(project.rosterStatus)
                const name = teamName(goal.id, project)
                return row({
                  id: project.id,
                  name,
                  under: teamMaker(name, project, organization),
                  index: forecastIndexFor(project.id),
                  chance: odds?.[project.id],
                  pressed: picked?.project.id === project.id,
                  // Nobody has agreed to anything unless it says so; the note below says that once.
                  mark:
                    kind === 'official'
                      ? 'taking part'
                      : kind === 'declined'
                      ? 'declined to take part'
                      : undefined,
                  onClick: () => {
                    setFieldPicked(false)
                    onPick(picked?.project.id === project.id ? null : project.id)
                  },
                })
              })}
              {showField &&
                row({
                  id: OPEN_FIELD_PROJECT_ID,
                  name: ANY_OTHER_TEAM,
                  under: 'Someone not listed here',
                  index: fieldOutcomeIndex >= 0 ? fieldOutcomeIndex : undefined,
                  chance: fieldOdds,
                  pressed: fieldPicked,
                  onClick: () => {
                    onPick(null)
                    setFieldPicked((on) => !on)
                  },
                })}
            </ul>
          </>
        )}

        <div className={b.folds}>
          {!!goal.criteria?.length && (
            <Fold title="How it's won">
              {venue && <p>{venue.note}</p>}
              <ol className={b.steps}>
                {goal.criteria.map((c) => (
                  <li key={c.id}>
                    <b>{c.statement}</b>
                    {c.threshold && <span>{c.threshold}</span>}
                  </li>
                ))}
              </ol>
            </Fold>
          )}
          <Fold title="About this race">
            <p>{goal.description}</p>
          </Fold>
          {bound && (split || goal.market?.budgetGate) && (
            <Fold title="Where the prize goes">
              {split && (
                <p>
                  {Math.round(split.capability * 100)}% when the team proves it can do it, and{' '}
                  {Math.round(split.flight * 100)}% when it does it in flight or on the Moon.
                </p>
              )}
              {goal.market?.budgetGate && <p>{goal.market.budgetGate}</p>}
            </Fold>
          )}
        </div>

        <div className={b.links}>
          <Link href={prizeHref} className={b.text}>
            Open the prize page
          </Link>
          {goal.id === TOUCHDOWN_RACE_GOAL_ID && <TouchdownTeaser variant="atlas" />}
          {goal.id === FIRST_TRACKS_RACE_GOAL_ID && <FirstTracksTeaser variant="atlas" />}
        </div>

        <p className={b.fine}>
          {!hasRace ? (
            'No organization has committed to building this and there is no MoonDAO prize for it. Nothing here is a bet, an offer or a prediction that anyone will.'
          ) : !bound ? (
            <>
              Predictions here are free and weighted by voting power. No ETH market is open for this
              race. MoonDAO chose who to list; that doesn&apos;t mean they have agreed to take part.
            </>
          ) : (
            <>
              {odds &&
                (marketStatus === 'resolved'
                  ? 'Chances are the final market prices. '
                  : 'Chances are live market prices. ')}
              The prize goes to the team that wins. {ROSTER_DISCLAIMER} See the{' '}
              <a href={DEPRIZE_TERMS_URL} target="_blank" rel="noopener noreferrer">
                DePrize Terms &amp; Conditions
              </a>
              .
            </>
          )}
        </p>
      </div>

      {pickedName && (
        <div className={b.act}>
          {holds(pickedOutcome) && !resolved && (
            <p className={b.held}>
              <span>{fmt(pickedOutcome!.balance)} ETH if it wins</span>
              {!tradingHalted && (
                <button type="button" className={b.text} onClick={() => setExitIndex(pickedIndex!)}>
                  Cash out
                </button>
              )}
            </p>
          )}
          <div className={b.actRow}>
            {canPredict && (
              <button
                type="button"
                className={predicted ? home.ghost : `${home.button} ${b.primary}`}
                onClick={() => openPredict(pickedIndex, pickedName)}
                disabled={(bound && payoutPending) || forecastOutcomeCount <= pickedIndex!}
                data-testid="base-predict"
              >
                {predicted ? 'See your prediction' : `Predict ${pickedName}`}
              </button>
            )}
            {picked && (
              <button
                type="button"
                className={home.ghost}
                onClick={() => onDetails(picked.project.id)}
              >
                About it
              </button>
            )}
          </div>
        </div>
      )}

      {hasRace && !resolved && chain && chainSlug && forecastVoteId !== undefined && (
        <ForecastPredictModal
          chain={chain}
          chainSlug={chainSlug}
          deprizeId={forecastVoteId}
          numOutcomes={forecastOutcomeCount}
          labels={forecastLabels}
          reported={resolved}
          marketLoading={bound && payoutPending}
          outcomeIndex={predictIndex}
          teamName={predictName}
          raceId={goal.id}
          onClose={() => setPredictIndex(null)}
          onSavedPick={setSavedForecastPick}
        />
      )}

      {exitIndex !== null && chain && account && marketAddress && (
        <ExitPositionModal
          deprizeId={marketDeprizeId!}
          outcomeIndex={exitIndex}
          teamName={nameForOutcome(exitIndex)}
          balanceWei={outcomeAt(exitIndex)?.balanceWei ?? 0n}
          positionId={outcomeAt(exitIndex)?.positionId ?? 0n}
          numOutcomes={numOutcomes}
          marketAddress={marketAddress}
          chain={chain}
          account={account}
          onClose={() => setExitIndex(null)}
          onDone={() => onDone?.()}
        />
      )}
    </>
  )
}
