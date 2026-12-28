import { useLogin } from '@privy-io/react-auth'
import { FORECASTS_TABLE_NAMES } from 'const/config'
import { useDemoMarketsEnabled } from 'const/flags'
import { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { useActiveAccount } from 'thirdweb/react'
import { deprizeIndexHref, ROSTER_DISCLAIMER, isCompetitiveRace } from '@/lib/deprize/competitions'
import { deprizeOgDescription } from '@/lib/deprize/constants'
import { fmt, fmtPrizeEth } from '@/lib/deprize/format'
import { exitMockPosition, useMockMarket } from '@/lib/deprize/mockMarket'
import { outcomeColors } from '@/lib/deprize/outcomeColors'
import { prizeArtwork, targetYears } from '@/lib/deprize/presentation'
import type { Outcome } from '@/lib/deprize/useDePrizeMarket'
import { atlasForecastBook } from '@/lib/forecasts/atlasBook'
import { FORECAST_COPY } from '@/lib/forecasts/forecastCopy'
import { orgById, projectById, SEED_ATLAS } from '@/lib/lunar-atlas'
import { goalIndexCategory } from '@/lib/lunar-atlas/display'
import type { SharedGoal } from '@/lib/lunar-atlas/types'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import { v4SlugToV5Chain } from '@/lib/thirdweb/chain'
import DePrizeQuestionCard from '@/components/deprize/DePrizeQuestionCard'
import DePrizeTeamCard from '@/components/deprize/DePrizeTeamCard'
import DemoBetModal from '@/components/deprize/DemoBetModal'
import ForecastPredictModal from '@/components/deprize/ForecastPredictModal'
import PrizeShell from '@/components/deprize/PrizeShell'
import PrizeHeader from '@/components/deprize/detail/PrizeHeader'
import { TOUCH } from '@/components/deprize/detail/primitives'
import home from '@/components/home/citizen/CitizenHome.module.css'
import Head from '@/components/layout/Head'
import p from './Prize.module.css'

/**
 * Prize detail for a Moon Base Zero capability race that is not (yet) bound
 * to an on-chain DePrize on the selected chain. Same page chrome as
 * `/deprize/{id}` so every index card has a real destination — not moonbase.
 */
export default function GoalDePrizeDetail({
  goal,
  chainSlug,
}: {
  goal: SharedGoal
  chainSlug: string
}) {
  const indexHref = deprizeIndexHref(chainSlug)
  const account = useActiveAccount()
  const userAddress = account?.address
  const { login } = useLogin()
  const [betProjectId, setBetProjectId] = useState<string | null>(null)

  const competitors = useMemo(
    () =>
      goal.projectIds
        .map((id) => {
          const project = projectById(SEED_ATLAS, id)
          if (!project) return undefined
          return { project, organization: orgById(SEED_ATLAS, project.orgId) }
        })
        .filter(
          (
            c
          ): c is {
            project: NonNullable<typeof c>['project']
            organization: ReturnType<typeof orgById>
          } => !!c
        ),
    [goal.projectIds]
  )

  const projectIds = useMemo(() => competitors.map((c) => c.project.id), [competitors])
  const hasRace = isCompetitiveRace(competitors.length)
  // A race with a reserved forecast id takes free MOONEY predictions, the same
  // book Moon Base Zero writes to. Only races without one fall back to the demo.
  const forecastBook = useMemo(
    () => (hasRace ? atlasForecastBook(goal.id, goal.projectIds) : undefined),
    [hasRace, goal.id, goal.projectIds]
  )
  const forecastSlug = FORECASTS_TABLE_NAMES[chainSlug] ? chainSlug : 'arbitrum'
  const forecastChain = v4SlugToV5Chain(forecastSlug)
  const canPredict = !!forecastBook && !!forecastChain
  const forecastLabels = useMemo(
    () =>
      (forecastBook?.outcomeIds ?? []).map(
        (projectId, index) =>
          competitors.find((c) => c.project.id === projectId)?.project.name ?? `Team #${index + 1}`
      ),
    [forecastBook, competitors]
  )
  const [predictProjectId, setPredictProjectId] = useState<string | null>(null)
  const [savedForecastPick, setSavedForecastPick] = useState<number | null>(null)
  const demoMarket = useDemoMarketsEnabled() && hasRace && !canPredict
  const market = useMockMarket(goal.id, projectIds, goal.market?.impliedOdds, userAddress)

  const colors = useMemo(() => outcomeColors(competitors.length), [competitors.length])

  // Named by lander or vehicle, with the company under it, like a live prize.
  const outcomes: { projectId: string; outcome: Outcome; name: string; org?: string }[] = useMemo(
    () =>
      competitors.map((c, i) => {
        const pos = market.positions[c.project.id]
        return {
          projectId: c.project.id,
          name: c.project.name,
          org: c.organization?.name === c.project.name ? undefined : c.organization?.name,
          outcome: {
            index: i,
            probability: demoMarket ? market.odds[c.project.id] ?? 0 : Number.NaN,
            balance: pos && pos.qty > 0 ? pos.qty : 0,
            positionId: 0n,
          },
        }
      }),
    [competitors, demoMarket, market.odds, market.positions]
  )

  const betRow = betProjectId ? outcomes.find((o) => o.projectId === betProjectId) : undefined

  const handleBet = (projectId: string) => {
    if (!userAddress) {
      login()
      return
    }
    setBetProjectId(projectId)
  }

  const handleCashOut = (projectId: string, name: string) => {
    const valueEth = exitMockPosition(goal.id, projectId, userAddress)
    toast.success(`Cashed out ${name} (demo) for ≈ ${fmt(valueEth)} ETH.`, {
      style: toastStyle,
    })
  }

  const status = demoMarket
    ? 'This is a demo market. No ETH moves.'
    : canPredict
    ? 'Predict the winner for free now. Betting with ETH opens soon.'
    : hasRace
    ? 'The market for this race opens soon.'
    : 'No funded team has entered this race yet, so there is no market.'

  return (
    <>
      <Head title={goal.title} description={deprizeOgDescription(goal.description.slice(0, 160))} />
      <PrizeShell
        artwork={prizeArtwork(goal.id, goalIndexCategory(goal))}
        header={
          <PrizeHeader
            title={goal.title}
            question={status}
            raceGoal={goal}
            years={targetYears(goal.targetWindow)}
            chainSlug={chainSlug}
          >
            {demoMarket && (
              <p>
                <span className={p.sum}>{fmtPrizeEth(market.pool)} ETH</span>
                <span className={p.sub}> demo prize</span>
              </p>
            )}
            {canPredict && (
              <a href="#competitors" className={`${home.button} ${p.cta}`}>
                Predict for free
              </a>
            )}
          </PrizeHeader>
        }
      >
        <div className={p.main}>
          {outcomes.length > 0 && (
            <section id="competitors" aria-labelledby="competitors-heading" className={p.section}>
              <h2 id="competitors-heading" className={`${home.title} ${p.sectionTitle}`}>
                Competitors
              </h2>
              {(demoMarket || canPredict) && (
                <p className={p.sectionNote}>
                  {canPredict ? FORECAST_COPY.panelIntro : 'Choose a competitor to try a demo bet.'}
                </p>
              )}
              <div className={p.table}>
                {outcomes.map((o) => {
                  const pos = market.positions[o.projectId]
                  const sellQuoteEth =
                    pos && pos.qty > 0
                      ? Math.round(pos.qty * ((market.odds[o.projectId] ?? 0) / 100) * 1e6) / 1e6
                      : undefined
                  const slot = forecastBook?.outcomeIndexOf(o.projectId)
                  const saved = canPredict && slot !== undefined && savedForecastPick === slot
                  return (
                    <DePrizeTeamCard
                      key={o.projectId}
                      outcome={o.outcome}
                      teamId={0n}
                      teamContract={undefined}
                      color={colors[o.outcome.index]}
                      loading={false}
                      resolved={false}
                      isRefundVector={false}
                      isWinningSlot={false}
                      tradingHalted={false}
                      busy={false}
                      userConnected={!!userAddress}
                      hrefOverride={`/moonbase/${o.projectId}`}
                      nameOverride={o.org ?? o.name}
                      vehicleLabel={o.org ? o.name : undefined}
                      unclaimed
                      {...(canPredict
                        ? {
                            mode: 'predict' as const,
                            selectable: slot !== undefined,
                            highlighted: saved,
                            badge: saved ? FORECAST_COPY.predicted : undefined,
                            bettingOpen: false,
                            onBet: () => setPredictProjectId(o.projectId),
                          }
                        : {
                            investedEth: pos?.costEth ?? 0,
                            sellQuoteEth,
                            bettingOpen: demoMarket,
                            onBet: () => handleBet(o.projectId),
                            onCashOut: () => handleCashOut(o.projectId, o.name),
                          })}
                    />
                  )
                })}
              </div>
              {hasRace && <p className={p.belowTable}>{ROSTER_DISCLAIMER}</p>}
            </section>
          )}

          <DePrizeQuestionCard
            title={goal.criteria?.length ? 'What counts as winning (draft)' : undefined}
            description={goal.description}
            criteria={goal.criteria}
          />

          {goal.sources.length > 0 && (
            <section aria-labelledby="sources-heading">
              <h2 id="sources-heading" className={`${home.title} ${p.sectionTitle}`}>
                Sources
              </h2>
              <ul className={p.links}>
                {goal.sources.map((source) => (
                  <li key={source.url}>
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noreferrer"
                      className={`${p.link} inline-flex items-center ${TOUCH}`}
                    >
                      {source.label}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </PrizeShell>

      {canPredict && forecastBook && forecastChain && (
        <ForecastPredictModal
          chain={forecastChain}
          chainSlug={forecastSlug}
          deprizeId={forecastBook.voteId}
          numOutcomes={forecastBook.numOutcomes}
          labels={forecastLabels}
          reported={false}
          marketLoading={false}
          outcomeIndex={
            predictProjectId ? forecastBook.outcomeIndexOf(predictProjectId) ?? null : null
          }
          teamName={competitors.find((c) => c.project.id === predictProjectId)?.project.name ?? ''}
          onClose={() => setPredictProjectId(null)}
          onSavedPick={setSavedForecastPick}
        />
      )}

      {betRow && demoMarket && (
        <DemoBetModal
          sharedGoalId={goal.id}
          projectIds={projectIds}
          impliedOdds={goal.market?.impliedOdds}
          projectId={betRow.projectId}
          teamName={betRow.name}
          probability={betRow.outcome.probability}
          address={userAddress}
          onClose={() => setBetProjectId(null)}
          onDone={() => setBetProjectId(null)}
        />
      )}
    </>
  )
}
