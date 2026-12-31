import home from '@/components/home/citizen/CitizenHome.module.css'
import { LoadingSpinner } from '../layout/LoadingSpinner'
import styles from './Mission.module.css'

interface MissionContributeAutoTriggeringViewProps {
  account: any
  isVerifyingJWT: boolean
  onrampJWTPayload: any
  getStoredJWT: () => string | null
  jwtVerificationError: string | null
  hasEnoughBalance: boolean
  isLoadingGasEstimate: boolean
  usdInput: string
  missionName?: string
  onDismissError: () => void
  router: any
  formatWithCommas: (value: string) => string
}

export function MissionContributeAutoTriggeringView({
  account,
  isVerifyingJWT,
  onrampJWTPayload,
  getStoredJWT,
  jwtVerificationError,
  hasEnoughBalance,
  isLoadingGasEstimate,
  usdInput,
  missionName,
  onDismissError,
  router,
  formatWithCommas,
}: MissionContributeAutoTriggeringViewProps) {
  const isVerifying = isVerifyingJWT || (!onrampJWTPayload && !!getStoredJWT())
  const isPreparing = !hasEnoughBalance || isLoadingGasEstimate
  const isPreparingStep = !!account && !jwtVerificationError && isPreparing
  const step = !account ? 1 : isPreparing ? 2 : 3

  const title = !account
    ? 'Signing you in'
    : isVerifying
    ? 'Checking your purchase'
    : jwtVerificationError
    ? 'We couldn’t check your purchase'
    : isPreparing
    ? 'Preparing your contribution'
    : 'Sending your contribution'

  const detail = !account
    ? 'Sign in to continue.'
    : isVerifying
    ? 'This takes a few seconds.'
    : jwtVerificationError
    ? jwtVerificationError
    : !hasEnoughBalance
    ? router?.query?.onrampSuccess === 'true' && process.env.NEXT_PUBLIC_ENV !== 'dev'
      ? 'Waiting for your ETH to arrive…'
      : 'Checking your balance…'
    : isLoadingGasEstimate
    ? 'Working out network fees…'
    : 'Confirm your contribution to finish.'

  return (
    <div className={styles.form} role="status">
      <div className={styles.progress}>
        {!jwtVerificationError && <LoadingSpinner width="w-8" height="h-8" />}
        <div>
          <h3 className={home.title}>{title}</h3>
          <p className={styles.fieldNote}>{detail}</p>
        </div>
      </div>

      {jwtVerificationError && (
        <button type="button" onClick={onDismissError} className={`${home.ghost} ${styles.full}`}>
          Dismiss
        </button>
      )}

      <div>
        <div className={styles.bar} aria-hidden>
          <div className={styles.barFill} style={{ width: `${Math.round((step / 3) * 100)}%` }} />
        </div>
        <p className={styles.barNote}>
          <span>
            Step {step} of 3: {['sign in', 'prepare', 'contribute'][step - 1]}
          </span>
          <strong>${formatWithCommas(usdInput)} USD</strong>
        </p>
      </div>

      {isPreparingStep && (
        <p className={styles.notice}>
          One more step after this: you’ll be asked to confirm your contribution
          {missionName ? ` to ${missionName}` : ''}.
        </p>
      )}

      {!account && router?.isReady && (
        <p className={styles.notice}>
          Your wallet isn’t connected. Close this window and sign in to continue.
        </p>
      )}
    </div>
  )
}
