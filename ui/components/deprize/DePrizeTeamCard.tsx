import type { KeyboardEvent, ReactNode } from 'react'
import { DEPRIZE_PREDICT_CTA } from '@/lib/deprize/constants'
import { fmt, payoutMultiple } from '@/lib/deprize/format'
import type { Outcome } from '@/lib/deprize/useDePrizeMarket'
import DePrizeTeamLink from '@/components/deprize/DePrizeTeamLink'
import EthUsd from '@/components/deprize/EthUsd'
import { TOUCH } from '@/components/deprize/detail/primitives'
import p from './Prize.module.css'

type DePrizeTeamCardProps = {
  outcome: Outcome
  teamId: bigint
  teamContract: any
  color: string
  loading: boolean
  // Lifecycle-derived display flags
  resolved: boolean
  isRefundVector: boolean
  isWinningSlot: boolean
  /**
   * Inline holdings (payout line + cash-out quote). Only rendered when
   * `onCashOut` is provided — the live prize page shows holdings in the
   * position panel instead and omits these.
   */
  redeemValueEth?: number
  sellQuoteEth?: number
  investedEth?: number
  onCashOut?: (index: number) => void
  // Actions + gating
  bettingOpen: boolean
  tradingHalted: boolean
  busy: boolean
  userConnected: boolean
  onBet: (index: number) => void
  /**
   * The card opens the prediction window even when ETH betting is closed.
   * `bettingOpen` alone is the bet gate and would leave the card inert.
   */
  selectable?: boolean
  /** This competitor is the viewer's saved prediction. */
  highlighted?: boolean
  /** Short status under the name, such as "Your Prediction". */
  badge?: string
  /** Bet/Predict label. The race list omits it; the row itself is the control. */
  showCta?: boolean
  /** Caption under the percent. ETH odds say "chance"; MOONEY ranking says "share". */
  chanceLabel?: string
  /** ETH bet into this outcome on the market. Shown above the voting-power line. */
  stakedEth?: number
  /** The bets are still being read ('loading') or could not be ('failed'): no zero yet. */
  stakedState?: 'loading' | 'failed'
  /**
   * Citizen-prediction voting power behind this option. Omit while consensus
   * is still loading so the card does not flash a fake zero.
   */
  citizenVotingPower?: number
  /** Citizens with any allocation on this option. Omit while consensus is loading. */
  predictionCount?: number
  /** The predictions could not be read: dashes instead of loading marks. */
  predictionsFailed?: boolean
  /**
   * Citizen forecast controls for this competitor. Stop their clicks from
   * also placing a bet, since the card itself is the bet control.
   */
  actions?: ReactNode
  /** Open Field slot — render overrides instead of a Team NFT. */
  isField?: boolean
  /** Disclosure: competitor marked withdrawn on-chain. Slot stays tradable. */
  withdrawn?: boolean
  /**
   * Link target for a bound competitor (e.g. `/moonbase/{projectId}`), for
   * organizations that will never hold a Team NFT. Defaults to `/team/{id}`.
   * A field slot is not a team, so it never links.
   */
  hrefOverride?: string
  /** Atlas org display name, for competitors with no Team NFT. */
  nameOverride?: string
  /**
   * Lander or vehicle. When set, this is the card title and `nameOverride`
   * (the company) drops to the subtitle.
   */
  vehicleLabel?: string
  /** Atlas org logo. Suppressed when `unclaimed`. */
  imageOverride?: string
  /**
   * Competitor has not claimed its listing: show the name but no logo, so the
   * listing never reads as an endorsement. See ROSTER_DISCLAIMER.
   */
  unclaimed?: boolean
  /**
   * 'bet' opens the ETH bet. 'predict' saves a free prediction. The row still
   * shows ETH bet, voting power, and prediction count whenever those are passed.
   */
  mode?: 'bet' | 'predict'
}

/** Dashed-circle mark for the Open Field slot, which has no Team NFT. */
const FIELD_AVATAR =
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40"><rect width="40" height="40" fill="#3a4069"/><circle cx="20" cy="20" r="10" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-dasharray="4 3"/></svg>`
  )

/** Same grouping the callers list uses for a citizen's voting power. */
function formatVotingPower(vp: number): string {
  if (!Number.isFinite(vp) || vp <= 0) return '0'
  return vp.toLocaleString(undefined, { maximumFractionDigits: vp < 10 ? 1 : 0 })
}

function PnlSuffix({ pnl }: { pnl: number | undefined }) {
  if (pnl === undefined) return null
  return (
    <span className={pnl >= 0 ? p.up : p.down}>
      {' '}
      (<EthUsd eth={pnl} signed usdClassName="font-normal" />)
    </span>
  )
}

export default function DePrizeTeamCard({
  outcome,
  teamId,
  teamContract,
  color,
  loading,
  resolved,
  isRefundVector,
  isWinningSlot,
  redeemValueEth,
  sellQuoteEth,
  investedEth = 0,
  bettingOpen,
  tradingHalted,
  busy,
  userConnected,
  onBet,
  selectable = false,
  highlighted = false,
  badge,
  showCta = true,
  chanceLabel = 'chance',
  stakedEth,
  stakedState,
  citizenVotingPower,
  predictionCount,
  predictionsFailed = false,
  actions,
  onCashOut,
  isField = false,
  withdrawn = false,
  hrefOverride,
  nameOverride,
  vehicleLabel,
  imageOverride,
  unclaimed = false,
  mode,
}: DePrizeTeamCardProps) {
  const holding = Number.isFinite(outcome.balance) && outcome.balance > 0
  const showHoldings = !!onCashOut && holding
  const headline = !isField && vehicleLabel ? vehicleLabel : nameOverride
  const orgSubtitle =
    !isField && vehicleLabel && vehicleLabel !== nameOverride ? nameOverride : undefined
  const realizedValue = resolved ? redeemValueEth : sellQuoteEth
  const pnl =
    realizedValue !== undefined && investedEth > 0 ? realizedValue - investedEth : undefined
  const canCashOut = showHoldings && !tradingHalted && !resolved
  const canPredict = !resolved && !busy && (selectable || (bettingOpen && !tradingHalted))
  const predictName = isField ? 'Other' : headline || 'this competitor'
  const predict = () => onBet(outcome.index)
  // Cash-out and forecast actions are their own buttons. A card that also
  // contains one cannot be a button itself, so that case stays a clickable div.
  const cardIsButton = canPredict && !canCashOut && !actions
  const votingPowerText =
    citizenVotingPower === undefined ? undefined : formatVotingPower(citizenVotingPower)
  const predictionNoun = predictionCount === 1 ? 'prediction' : 'predictions'
  const ctaLabel = mode === 'bet' ? 'Bet' : DEPRIZE_PREDICT_CTA
  const predictAria = !cardIsButton
    ? undefined
    : mode === 'bet'
    ? `Bet ETH on ${predictName}`
    : votingPowerText === undefined
    ? `Predict ${predictName} as the winner`
    : predictionCount
    ? `Predict ${predictName} as the winner, ${votingPowerText} voting power from ${predictionCount} ${predictionNoun}`
    : `Predict ${predictName} as the winner, ${votingPowerText} voting power`

  const onCardKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!canPredict || e.target !== e.currentTarget) return
    if (e.key !== 'Enter' && e.key !== ' ') return
    e.preventDefault()
    predict()
  }

  const showPill = showCta && canPredict && !actions && !highlighted
  const showArrow = !showCta && cardIsButton
  const chance = Number.isNaN(outcome.probability) ? '—' : `${fmt(outcome.probability, 0)}%`
  const pending = <span className={p.pulse} role="img" aria-label="Loading" />
  const noPredictions = predictionsFailed ? '—' : pending
  const noStake = stakedState === 'failed' ? '—' : stakedState === 'loading' ? pending : null

  return (
    <div
      role={cardIsButton ? 'button' : undefined}
      tabIndex={cardIsButton ? 0 : undefined}
      aria-label={predictAria}
      aria-pressed={cardIsButton ? highlighted : undefined}
      className={`relative w-full ${p.team} ${stakedEth !== undefined ? p.teamStats : ''} ${
        showPill || showArrow ? p.teamOpens : ''
      } ${resolved && isWinningSlot ? p.teamWon : highlighted ? p.teamPicked : ''}`}
      onClick={canPredict ? predict : undefined}
      onKeyDown={canPredict ? onCardKeyDown : undefined}
    >
      <div className={p.who}>
        <DePrizeTeamLink
          teamId={teamId}
          teamContract={teamContract}
          color={color}
          size={36}
          nameOverride={isField ? 'Other' : headline}
          imageOverride={isField ? FIELD_AVATAR : imageOverride}
          hrefOverride={hrefOverride}
          // The field slot is not an organization, so its own placeholder mark
          // must survive the unclaimed logo suppression.
          unclaimed={!isField && unclaimed}
          plain={canPredict || isField}
        />
        {isField && <p className={p.whoNote}>Any other team</p>}
        {orgSubtitle && <p className={p.whoNote}>{orgSubtitle}</p>}
        {badge && <p className={`${p.whoNote} ${p.whoPicked}`}>{badge}</p>}
        {withdrawn && !isField && <p className={p.whoNote}>Withdrawn. You can only sell.</p>}
        {showHoldings && !resolved && (
          <p
            className={p.whoNote}
            title="Each share you hold pays 1 ETH if this competitor is selected as the winner. Paid from the betting market, not from the prize pool."
          >
            Pays you <EthUsd eth={outcome.balance} /> if it wins
          </p>
        )}
      </div>

      {stakedEth !== undefined && (
        <>
          <div className={`${p.num} ${p.wide}`} data-staked-eth={stakedEth}>
            {noStake ?? <EthUsd eth={stakedEth} layout="below" usdClassName={p.sub} />}
          </div>
          <div className={`${p.num} ${p.wide}`} data-citizen-voting-power={citizenVotingPower}>
            {votingPowerText ?? noPredictions}
          </div>
          <div className={`${p.num} ${p.wide}`} data-prediction-count={predictionCount}>
            {predictionCount ?? noPredictions}
          </div>
        </>
      )}

      <div className={p.num}>
        {resolved ? (
          <span className={isWinningSlot ? p.up : isRefundVector ? undefined : p.lost}>
            {isWinningSlot ? 'Won' : isRefundVector ? 'No winner' : 'Lost'}
          </span>
        ) : showCta && canPredict && Number.isNaN(outcome.probability) && !loading ? null : (
          <>
            <span className={p.chance}>
              {Number.isNaN(outcome.probability) && loading ? pending : chance}
            </span>
            <span className={`${p.sub} ${stakedEth !== undefined ? p.narrow : ''}`}>
              {chanceLabel}
            </span>
          </>
        )}
      </div>

      {stakedEth !== undefined && !resolved && (
        <div
          className={`${p.num} ${p.wide} ${p.lost}`}
          title="ETH paid per 1 ETH predicted if this wins, at the current price"
        >
          {payoutMultiple(outcome.probability) ?? '—'}
        </div>
      )}

      {showPill && (
        <span aria-hidden className={`${p.small} ${p.pick}`}>
          {ctaLabel}
        </span>
      )}
      {showArrow && (
        <svg
          aria-hidden
          width="16"
          height="16"
          viewBox="0 0 24 24"
          className={`${p.pick} ${stakedEth !== undefined ? p.narrow : ''}`}
        >
          <path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.6" />
        </svg>
      )}

      {actions ? <div onClick={(e) => e.stopPropagation()}>{actions}</div> : null}

      {stakedEth !== undefined && (
        <dl className={p.stats}>
          <div data-staked-eth={stakedEth}>
            <dt>ETH bet</dt>
            <dd>{noStake ?? <EthUsd eth={stakedEth} usdClassName={p.sub} />}</dd>
          </div>
          <div data-citizen-voting-power={citizenVotingPower}>
            <dt>Voting power</dt>
            <dd>{votingPowerText ?? noPredictions}</dd>
          </div>
          <div data-prediction-count={predictionCount}>
            <dt># predictions</dt>
            <dd>{predictionCount ?? noPredictions}</dd>
          </div>
        </dl>
      )}

      {showHoldings && (
        <div className={`${p.teamFoot} ${p.held}`} onClick={(e) => e.stopPropagation()}>
          <div>
            <p className={p.sub}>{resolved ? 'You can claim' : 'Cash out now for'}</p>
            <p className={p.heldValue}>
              {resolved ? (
                redeemValueEth !== undefined ? (
                  <>
                    <EthUsd eth={redeemValueEth} />
                    <PnlSuffix pnl={pnl} />
                  </>
                ) : (
                  '—'
                )
              ) : tradingHalted ? (
                '—'
              ) : sellQuoteEth !== undefined ? (
                <>
                  <EthUsd eth={sellQuoteEth} />
                  <PnlSuffix pnl={pnl} />
                </>
              ) : (
                pending
              )}
            </p>
          </div>
          {canCashOut && (
            <button
              type="button"
              onClick={() => onCashOut?.(outcome.index)}
              disabled={busy || !userConnected || sellQuoteEth === undefined}
              className={`${p.small} ${TOUCH}`}
            >
              Cash out
            </button>
          )}
        </div>
      )}
    </div>
  )
}
