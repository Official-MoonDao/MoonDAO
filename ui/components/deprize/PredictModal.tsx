import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import toast from 'react-hot-toast'
import { FORECAST_COPY } from '@/lib/forecasts/forecastCopy'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import ForecastSharePrompt from '@/components/deprize/ForecastSharePrompt'
import PrizeDialog from '@/components/deprize/PrizeDialog'
import {
  BetPrimaryActionContext,
  predictionActionLabel,
  type BetPrimaryAction,
} from '@/components/deprize/betPrimaryAction'
import { TOUCH } from '@/components/deprize/detail/primitives'
import home from '@/components/home/citizen/CitizenHome.module.css'
import p from './Prize.module.css'

/**
 * Predict records the free pick. "Add ETH to your prediction" opens the ETH
 * form when this visitor can stake, or toasts when their region cannot.
 */
export default function PredictModal(props: {
  mode: 'bet' | 'predict'
  teamName: string
  /** ETH market chance for this competitor. */
  probability: number
  chanceLoading?: boolean
  /** Betting is open for this prize, even if the wallet is not connected yet. */
  bettingAvailable?: boolean
  /** Schedule A blocks ETH bets. Shown only while placing a free prediction. */
  regionRestricted?: boolean
  connected: boolean
  /** True while the Citizen lookup for this network is still running. */
  citizenLoading?: boolean
  isCitizen: boolean
  /** Why predict is unavailable: still checking, switch wallets, or mint. */
  citizenNotice?: ReactNode
  saved: boolean
  /**
   * Free-forecast success in this visit. Hidden on the ETH bet window so the
   * prompt does not sit in the paid flow.
   */
  offerShare?: boolean
  /** Moon Base Zero race id for the share link and card. */
  raceId?: string
  writing: boolean
  predictEnabled: boolean
  undoEnabled: boolean
  /** Shown beside the button. The page error sits under the modal. */
  error?: string | null
  onPredict: () => void
  onUndo: () => void
  onConnect: () => void
  /**
   * Signed out, and Predict saves without a login: the site creates a guest
   * wallet on the tap. "Sign in" stays available as the secondary action.
   */
  signedOutPredict?: boolean
  /** Terms line shown under Predict for a visitor who has not signed in. */
  consentNotice?: ReactNode
  /** How a guest keeps a saved prediction. */
  guestNotice?: ReactNode
  onClose: () => void
  /** Switch this window to the ETH form. Called only when staking is allowed. */
  onAddEth: () => void
  /**
   * Eligible visitors see the ETH form already open. Predict stakes that ETH
   * and records the pick in one click.
   */
  combineEth?: boolean
  /** Bet form, bet mode only. Omitted when this visitor cannot bet yet. */
  bet?: ReactNode
  /**
   * Which competitor this window is for. The modal stays mounted across
   * switches, and a late roster name (`Team #N` → NFT metadata) is not a switch.
   */
  outcomeIndex: number
}) {
  const isBet = props.mode === 'bet'
  const wantCombined = !!props.combineEth && !props.regionRestricted
  const ethOffered = !!props.bet && !props.regionRestricted && (isBet || wantCombined)
  const combineEth = wantCombined && ethOffered && props.connected
  const [betAction, setBetAction] = useState<BetPrimaryAction | null>(null)
  const betRunRef = useRef<() => void>(() => {})
  const reportBetAction = useCallback((action: BetPrimaryAction | null) => {
    setBetAction((prev) => {
      if (!prev && !action) return prev
      if (
        prev &&
        action &&
        prev.kind === action.kind &&
        prev.label === action.label &&
        prev.disabled === action.disabled
      ) {
        return prev
      }
      return action
    })
  }, [])
  const betActionApi = useMemo(
    () => ({
      report: reportBetAction,
      setRun(run: () => void) {
        betRunRef.current = run
      },
    }),
    [reportBetAction]
  )
  const activeBet = ethOffered ? betAction : null
  const predictLabel = predictionActionLabel({
    writing: props.writing,
    saved: props.saved,
    bet: null,
  })

  useEffect(() => {
    setBetAction(null)
  }, [props.outcomeIndex, props.mode])

  function addEth() {
    if (props.regionRestricted) {
      toast.error(FORECAST_COPY.restrictedNote, { style: toastStyle })
      return
    }
    if (!props.bettingAvailable) {
      toast.error('Adding ETH is unavailable right now.', { style: toastStyle })
      return
    }
    props.onAddEth()
  }

  const primary = `${home.button} ${p.full} ${TOUCH}`

  return (
    <PrizeDialog
      id="deprize-predict"
      title={isBet ? `Add ETH to ${props.teamName}` : `Predict ${props.teamName}`}
      kicker={wantCombined ? undefined : isBet ? 'ETH market' : 'Free, no ETH needed'}
      onClose={props.onClose}
      footer={
        <>
          {!isBet && props.saved && props.offerShare ? (
            <ForecastSharePrompt pick={props.teamName} raceId={props.raceId} />
          ) : null}
          {!props.connected && !(props.signedOutPredict && !isBet) && (
            <button type="button" onClick={props.onConnect} className={primary}>
              {isBet ? 'Sign in to add funds' : 'Sign in to predict'}
            </button>
          )}

          {ethOffered && props.connected && !combineEth && (
            <button
              type="button"
              onClick={() => betRunRef.current()}
              disabled={!activeBet || activeBet.disabled}
              className={primary}
            >
              {activeBet?.label ?? 'Add ETH'}
            </button>
          )}

          {!isBet && !combineEth && props.connected && !props.citizenLoading && (
            <>
              <button
                type="button"
                onClick={props.onPredict}
                disabled={!props.predictEnabled || props.writing || props.saved}
                aria-pressed={props.saved}
                className={ethOffered ? `${home.ghost} ${p.full} ${TOUCH}` : primary}
              >
                {predictLabel}
              </button>
              {props.saved && props.undoEnabled && (
                <button type="button" onClick={props.onUndo} className={`${p.quiet} ${TOUCH}`}>
                  Undo
                </button>
              )}
            </>
          )}

          {!isBet && !props.connected && props.signedOutPredict && (
            <>
              <button
                type="button"
                onClick={props.onPredict}
                disabled={!props.predictEnabled || props.writing}
                className={primary}
                data-testid="guest-predict"
              >
                {props.writing ? 'Predicting…' : `Predict ${props.teamName}`}
              </button>
              {props.error && (
                <p role="alert" className={`${p.notice} ${p.alert}`}>
                  {props.error}
                </p>
              )}
              {props.consentNotice}
              <button type="button" onClick={props.onConnect} className={`${p.quiet} ${TOUCH}`}>
                Sign in instead
              </button>
            </>
          )}

          {!isBet && props.connected && !props.saved && props.consentNotice}

          {!isBet && props.regionRestricted && (
            <button type="button" onClick={addEth} className={`${p.quiet} ${TOUCH}`}>
              Add ETH to your prediction
            </button>
          )}

          {combineEth && props.connected && (
            <button
              type="button"
              onClick={() => {
                // No ETH amount: save the prediction only. An amount stakes and records the pick.
                if (!activeBet) {
                  props.onPredict()
                  return
                }
                void betRunRef.current()
              }}
              disabled={
                props.writing ||
                activeBet?.label.startsWith('Placing') ||
                (!activeBet && (!props.predictEnabled || props.saved))
              }
              className={primary}
            >
              {activeBet?.kind === 'fund'
                ? activeBet.label
                : !activeBet
                ? predictLabel
                : props.writing || activeBet.label.startsWith('Placing')
                ? 'Predicting…'
                : 'Predict'}
            </button>
          )}
        </>
      }
    >
      {combineEth || isBet ? (
        <p>
          {combineEth
            ? 'Your pick counts by your voting power. Adding ETH is optional, and backs this competitor in the market.'
            : 'This uses real ETH. Each share pays 1 ETH if this team wins. It does not save a free prediction.'}
        </p>
      ) : null}

      {isBet &&
        props.connected &&
        !props.bet &&
        (props.regionRestricted ? (
          <button type="button" disabled className={`${home.ghost} ${p.full}`}>
            Add ETH
          </button>
        ) : (
          <p role="status" className={`${p.notice} ${p.warn}`}>
            {props.bettingAvailable
              ? 'The bet form is loading.'
              : 'Adding ETH is not available for you right now.'}
          </p>
        ))}

      {!isBet && props.connected && props.citizenNotice}

      {!isBet && props.guestNotice}

      {props.connected && props.error && !isBet && (
        <p role="alert" className={`${p.notice} ${p.alert}`}>
          {props.error}
        </p>
      )}

      {ethOffered ? (
        <BetPrimaryActionContext.Provider value={betActionApi}>
          <div data-testid="deprize-bet-form">{props.bet}</div>
        </BetPrimaryActionContext.Provider>
      ) : null}
    </PrizeDialog>
  )
}
