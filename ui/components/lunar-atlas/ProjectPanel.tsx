// One machine on the Moon base: who builds it, its chance, what it is and what happens next.
// Everything a visitor might check rather than read (every date, the sources, how sure we are
// of the model) is one line until opened.
import {
  ArrowLeftIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline'
import { useMemo, useState } from 'react'
import type { Chain } from 'thirdweb'
import {
  findDePrizeIdForGoal,
  getDePrizeRaceBinding,
  isCompetitiveRace,
  isDePrizeGoalMarketBound,
} from '@/lib/deprize/competitions'
import { positionRedeemValue, UNIT } from '@/lib/deprize/constants'
import { fmt } from '@/lib/deprize/format'
import type { Outcome } from '@/lib/deprize/useDePrizeMarket'
import { atlasForecastBook } from '@/lib/forecasts/atlasBook'
import { SEED_ATLAS } from '@/lib/lunar-atlas'
import {
  LOCATION_PRECISION_LABEL,
  MILESTONE_STATUS_LABEL,
  MODEL_NOTE,
  PROJECT_TYPE_LABEL,
  ROSTER_STATUS_LABEL,
} from '@/lib/lunar-atlas/display'
import { raceCopy } from '@/lib/lunar-atlas/raceCopy'
import {
  atlasNowYear,
  parseAtlasYear,
  projectById,
  raceStandingForProject,
} from '@/lib/lunar-atlas/selectors'
import { teamMaker, teamName } from '@/lib/lunar-atlas/teamName'
import type { Milestone, Organization, Project, SharedGoal } from '@/lib/lunar-atlas/types'
import ExitPositionModal from '@/components/deprize/ExitPositionModal'
import ForecastPredictModal from '@/components/deprize/ForecastPredictModal'
import home from '@/components/home/citizen/CitizenHome.module.css'
import b from '@/components/moonbase/BasePanel.module.css'
import Fold from '@/components/moonbase/Fold'

type ProjectPanelProps = {
  project: Project
  organization?: Organization
  sharedGoals: SharedGoal[]
  onClose: () => void
  /** Bring the machine back into view. */
  onFocusRegion?: (project: Project) => void
  onSelectSharedGoal?: (goalId: string) => void
  /** Back to the race it was opened from. */
  onBack?: () => void
  /** Its place in that race's list, and the way to its neighbors. */
  walk?: { at: number; of: number; onStep: (by: 1 | -1) => void }
  /** Race this competitor was opened from (or its first competitive goal). */
  betGoal?: SharedGoal
  chainSlug?: string
  chain?: Chain
  account?: any
  deprizeId?: number
  marketAddress?: string
  numOutcomes?: number
  outcomes?: Outcome[]
  /** Configured market whose payout read has not finished. Predict stays closed. */
  payoutPending?: boolean
  tradingHalted?: boolean
  resolved?: boolean
  winningIndex?: number
  isRefundVector?: boolean
  payoutDen?: bigint
  payoutNums?: bigint[]
  onDone?: () => void
}

const MONTH = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })

/** "2027", or "March 2025" when the month is known. */
function dateLabel({ targetDate, datePrecision }: Milestone): string {
  const [year, month] = targetDate.split('-')
  const when = month ? MONTH.format(new Date(Date.UTC(Number(year), Number(month) - 1, 1))) : year
  return datePrecision === 'estimated' ? `${when} (estimate)` : when
}

export default function ProjectPanel({
  project,
  organization,
  sharedGoals,
  onClose,
  onFocusRegion,
  onSelectSharedGoal,
  onBack,
  walk,
  betGoal,
  chainSlug,
  chain,
  account,
  deprizeId,
  marketAddress,
  numOutcomes = 0,
  outcomes,
  payoutPending = false,
  tradingHalted = false,
  resolved = false,
  winningIndex = -1,
  isRefundVector = false,
  payoutDen,
  payoutNums,
  onDone,
}: ProjectPanelProps) {
  const hasRace =
    !!betGoal &&
    isCompetitiveRace(betGoal.projectIds.length) &&
    betGoal.projectIds.includes(project.id)
  const bound = !!betGoal && !!chainSlug && isDePrizeGoalMarketBound(chainSlug, betGoal.id)
  const marketDeprizeId = bound
    ? deprizeId ?? findDePrizeIdForGoal(chainSlug!, betGoal!.id)
    : undefined
  const binding =
    marketDeprizeId !== undefined && chainSlug
      ? getDePrizeRaceBinding(chainSlug, marketDeprizeId)
      : undefined
  const outcomeIndex = binding
    ? binding.outcomes.findIndex((o) => !o.field && o.projectId === project.id)
    : -1
  const outcome = bound && outcomeIndex >= 0 ? outcomes?.[outcomeIndex] : undefined
  // A competitive race with no DePrize still takes free predictions, one
  // outcome per competitor, under a reserved forecast id. No ETH market.
  const forecastBook = useMemo(
    () => (hasRace && !bound ? atlasForecastBook(betGoal!.id, betGoal!.projectIds) : undefined),
    [hasRace, bound, betGoal]
  )
  const forecastVoteId = bound ? marketDeprizeId : forecastBook?.voteId
  const forecastOutcomeCount = bound ? numOutcomes : forecastBook ? forecastBook.numOutcomes : 0
  const forecastIndex = bound
    ? outcomeIndex >= 0
      ? outcomeIndex
      : undefined
    : forecastBook?.outcomeIndexOf(project.id)
  const canBack = hasRace && forecastVoteId !== undefined && forecastIndex !== undefined
  const holding = bound && !!outcome && Number.isFinite(outcome.balance) && outcome.balance > 0
  const redeemValueEth =
    bound && resolved && outcome?.balanceWei !== undefined && payoutDen
      ? Number(
          positionRedeemValue(outcome.balanceWei, payoutNums?.[outcomeIndex] ?? 0n, payoutDen)
        ) / Number(UNIT)
      : undefined
  const isWinningSlot = bound && resolved && outcomeIndex >= 0 && outcomeIndex === winningIndex

  const [savedForecastPick, setSavedForecastPick] = useState<number | null>(null)
  const [predictOpen, setPredictOpen] = useState(false)
  const [exitOpen, setExitOpen] = useState(false)
  // A saved pick is one slot of the race, so it outlives a step to the next machine.
  const raceKey = betGoal?.id ?? project.id
  const [trackedRaceKey, setTrackedRaceKey] = useState(raceKey)
  const [trackedProjectId, setTrackedProjectId] = useState(project.id)
  if (trackedRaceKey !== raceKey) {
    setTrackedRaceKey(raceKey)
    setSavedForecastPick(null)
  }
  if (trackedProjectId !== project.id || (resolved && (predictOpen || exitOpen))) {
    setTrackedProjectId(project.id)
    setPredictOpen(false)
    setExitOpen(false)
  }

  const outcomeLabels = useMemo(() => {
    if (!bound) {
      // Slot order, not the editable roster order. A saved pick is only an index.
      const ids = forecastBook ? forecastBook.outcomeIds : betGoal?.projectIds ?? []
      return ids.map((projectId, index) => {
        const named =
          projectId === project.id
            ? project
            : projectId
            ? projectById(SEED_ATLAS, projectId)
            : undefined
        return named?.name ?? `Team #${index + 1}`
      })
    }
    return Array.from({ length: numOutcomes }, (_, index) => {
      const slot = binding?.outcomes[index]
      if (!slot) return `Team #${index + 1}`
      if (slot.field) return 'Open Field'
      const named = slot.projectId ? projectById(SEED_ATLAS, slot.projectId) : undefined
      return named ? teamName(betGoal?.id, named) : `Team #${index + 1}`
    })
  }, [bound, forecastBook, betGoal, numOutcomes, binding, project])

  const predictClosed =
    (bound && payoutPending) || forecastIndex === undefined || forecastOutcomeCount <= forecastIndex
  const predicted = forecastIndex !== undefined && savedForecastPick === forecastIndex

  const milestones = useMemo(
    () =>
      [...project.milestones].sort(
        (a, z) => (parseAtlasYear(a.targetDate) ?? 0) - (parseAtlasYear(z.targetDate) ?? 0)
      ),
    [project.milestones]
  )
  // The next thing on its calendar that hasn't happened. A date already gone is not "next".
  const next = milestones.find(
    (m) =>
      (m.status === 'planned' || m.status === 'in_progress') &&
      Math.floor(parseAtlasYear(m.targetDate) ?? 0) > atlasNowYear() - 1
  )

  const name = teamName(betGoal?.id, project)
  const standing = betGoal ? raceStandingForProject(project.id, betGoal) : undefined
  const alsoIn = sharedGoals.filter((g) => g.id !== betGoal?.id)

  return (
    <>
      <div className={b.walk}>
        {onBack ? (
          <button type="button" className={b.text} onClick={onBack}>
            <ArrowLeftIcon aria-hidden strokeWidth={2} />
            All teams
          </button>
        ) : (
          <span />
        )}
        {walk && walk.of > 1 ? (
          <>
            <button
              type="button"
              className={b.icon}
              onClick={() => walk.onStep(-1)}
              aria-label="Previous team"
            >
              <ChevronLeftIcon aria-hidden strokeWidth={2} />
            </button>
            <span>
              {walk.at} of {walk.of}
            </span>
            <button
              type="button"
              className={b.icon}
              onClick={() => walk.onStep(1)}
              aria-label="Next team"
            >
              <ChevronRightIcon aria-hidden strokeWidth={2} />
            </button>
          </>
        ) : (
          <>
            <span />
            <span />
            <span />
          </>
        )}
        <button type="button" className={b.icon} onClick={onClose} aria-label="Close">
          <XMarkIcon aria-hidden strokeWidth={2} />
        </button>
      </div>

      <div className={b.machine}>
        <h2 className={b.question}>{name}</h2>
      </div>

      {/* A new machine starts at the top, with the arrows above still under the same thumb. */}
      <div className={b.scroll} key={project.id}>
        <p className={b.facts}>
          {teamMaker(name, project, organization)}
          {project.type !== 'other' && ` · ${PROJECT_TYPE_LABEL[project.type]}`}
          {standing && (
            <>
              {' · '}
              <b>{Math.round(standing.probability * 100)}% chance</b>
            </>
          )}
        </p>

        <p className={b.detail}>{project.summary}</p>

        {next && (
          <p className={b.next}>
            <span>Next, {dateLabel(next)}</span>
            <b>{next.title}</b>
          </p>
        )}

        {project.location && onFocusRegion && (
          <div className={b.links}>
            <button type="button" className={b.text} onClick={() => onFocusRegion(project)}>
              Show it on the base
            </button>
          </div>
        )}

        <div className={b.folds}>
          {milestones.length > 0 && (
            <Fold title="Every date">
              <ol className={b.dates}>
                {milestones.map((m) => (
                  <li key={m.id}>
                    <b>{m.title}</b>
                    {dateLabel(m)} · {MILESTONE_STATUS_LABEL[m.status]}
                    {m.sources.length > 0 && <Sources sources={m.sources} />}
                  </li>
                ))}
              </ol>
            </Fold>
          )}
          <Fold title="How sure are we?">
            {project.rosterStatus && <p>{ROSTER_STATUS_LABEL[project.rosterStatus]}.</p>}
            {(project.regionLabel || project.locationPrecision !== 'exact') && (
              <p>
                {[
                  project.regionLabel,
                  project.locationPrecision !== 'exact' &&
                    LOCATION_PRECISION_LABEL[project.locationPrecision],
                ]
                  .filter(Boolean)
                  .join('. ')}
                .
              </p>
            )}
            {MODEL_NOTE[project.id] && <p>{MODEL_NOTE[project.id]}</p>}
            <p>
              MoonDAO put this together from goals the team has stated in public. It is not an
              endorsement or a guarantee.
            </p>
            {project.sources.length > 0 && <Sources sources={project.sources} />}
          </Fold>
        </div>

        {alsoIn.length > 0 && onSelectSharedGoal && (
          <>
            <h3 className={b.sub}>{betGoal ? 'Also racing here' : 'Racing here'}</h3>
            <ul className={`${b.races} ${b.moreRaces}`}>
              {alsoIn.map((g) => (
                <li key={g.id}>
                  <button
                    type="button"
                    className={`${b.race} ${b.plain}`}
                    onClick={() => onSelectSharedGoal(g.id)}
                  >
                    <span className={b.raceWords}>
                      <b>{raceCopy(g.id)?.question ?? g.title}</b>
                    </span>
                    <ChevronRightIcon className={b.go} aria-hidden strokeWidth={2} />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {(canBack || holding) && (!resolved || redeemValueEth !== undefined) && (
        <div className={b.act}>
          {holding && !resolved && (
            <p className={b.held}>
              <span>{fmt(outcome!.balance)} ETH if it wins</span>
              {!tradingHalted && (
                <button type="button" className={b.text} onClick={() => setExitOpen(true)}>
                  Cash out
                </button>
              )}
            </p>
          )}
          {resolved && redeemValueEth !== undefined && (
            <p className={b.held}>
              <span>{isWinningSlot ? 'Won' : isRefundVector ? 'Refund' : 'Lost'}</span>
              <span>≈ {fmt(redeemValueEth)} ETH</span>
            </p>
          )}
          {canBack && !resolved && (
            <div className={b.actRow}>
              <button
                type="button"
                className={predicted ? home.ghost : `${home.button} ${b.primary}`}
                onClick={() => !predictClosed && setPredictOpen(true)}
                disabled={predictClosed}
                data-testid="base-predict"
              >
                {predicted ? 'See your prediction' : `Predict ${name}`}
              </button>
            </div>
          )}
        </div>
      )}

      {canBack && !resolved && chain && chainSlug && forecastVoteId !== undefined && (
        <ForecastPredictModal
          chain={chain}
          chainSlug={chainSlug}
          deprizeId={forecastVoteId}
          numOutcomes={forecastOutcomeCount}
          labels={outcomeLabels}
          reported={resolved}
          marketLoading={bound && payoutPending}
          outcomeIndex={predictOpen ? forecastIndex ?? null : null}
          teamName={name}
          raceId={betGoal?.id}
          onClose={() => setPredictOpen(false)}
          onSavedPick={setSavedForecastPick}
        />
      )}

      {exitOpen &&
        chain &&
        account &&
        marketAddress &&
        marketDeprizeId !== undefined &&
        outcomeIndex >= 0 && (
          <ExitPositionModal
            deprizeId={marketDeprizeId}
            outcomeIndex={outcomeIndex}
            teamName={name}
            balanceWei={outcome?.balanceWei ?? 0n}
            positionId={outcome?.positionId ?? 0n}
            numOutcomes={numOutcomes}
            marketAddress={marketAddress}
            chain={chain}
            account={account}
            onClose={() => setExitOpen(false)}
            onDone={() => {
              setExitOpen(false)
              onDone?.()
            }}
          />
        )}
    </>
  )
}

function Sources({ sources }: { sources: Project['sources'] }) {
  return (
    <div className={b.links}>
      {sources.map((source) => (
        <a
          key={source.url}
          href={source.url}
          target="_blank"
          rel="noopener noreferrer"
          className={b.text}
        >
          {source.label}
        </a>
      ))}
    </div>
  )
}
