import {
  ArrowTopRightOnSquareIcon,
  CheckIcon,
  ExclamationTriangleIcon,
} from '@heroicons/react/20/solid'
import { ReactNode } from 'react'
import { shortenTxHash } from '@/lib/onboarding/citizenCheckoutState'
import home from '@/components/home/citizen/CitizenHome.module.css'
import form from '@/components/layout/Form.module.css'
import Spinner from './Spinner'
import flow from './Flow.module.css'

export type CheckoutProgressCardView = {
  step: string
  substate: string
  isRecovery: boolean
  headline: string
  whatIsHappening: string
  actionRequired: string
  userMustAct: boolean
  safeToLeave: boolean
  safeToLeaveDetail: string
  txHash?: string
  explorerUrl?: string
  errorMessage?: string
}

type CheckoutProgressCardProps = {
  view: CheckoutProgressCardView
  steps: ReadonlyArray<{ id: string; label: string }>
  activeIndex: number
  listLabel: string
  testId: string
  /** Buttons for a paused checkout. None of them may charge again. */
  actions?: ReactNode
}

/**
 * What happens after the pay button. One sentence about now, the whole route
 * underneath, and whether the tab can be closed.
 */
export default function CheckoutProgressCard({
  view,
  steps,
  activeIndex,
  listLabel,
  testId,
  actions,
}: CheckoutProgressCardProps) {
  const complete = view.step === 'complete'

  return (
    <div
      data-testid={testId}
      data-checkout-step={view.step}
      data-checkout-substate={view.substate}
      role="status"
      aria-live="polite"
    >
      <h1 className={`${home.title} ${flow.headline}`}>{view.headline}</h1>
      <p className={flow.sub}>{view.whatIsHappening}</p>
      {view.userMustAct && (
        <p className={`${form.notice} mt-4`} data-tone="warn">
          {view.actionRequired}
        </p>
      )}

      <ol aria-label={listLabel} className={flow.route}>
        {steps.map((step, index) => {
          const done = complete || index < activeIndex
          const current = !complete && index === activeIndex
          const paused = current && view.isRecovery
          return (
            <li
              key={step.id}
              data-step-id={step.id}
              data-step-state={
                done ? 'complete' : paused ? 'paused' : current ? 'active' : 'upcoming'
              }
              aria-current={current ? 'step' : undefined}
              className={flow.stop}
            >
              <span className={flow.rail}>
                <span className={flow.dot}>
                  {done ? (
                    <CheckIcon aria-hidden />
                  ) : paused ? (
                    <ExclamationTriangleIcon aria-hidden />
                  ) : current ? (
                    <Spinner className="h-5 w-5" />
                  ) : null}
                </span>
                {index < steps.length - 1 && <span aria-hidden />}
              </span>
              <span>{step.label}</span>
            </li>
          )
        })}
      </ol>

      <div className={`${flow.leave} ${flow.text}`}>
        <p>
          <strong>{view.safeToLeave ? 'Safe to leave.' : 'Keep this page open.'}</strong>{' '}
          {view.safeToLeaveDetail}
        </p>
        {view.txHash && (
          <p>
            {view.safeToLeave
              ? `Payment ${shortenTxHash(
                  view.txHash
                )} is recorded, so you will not be charged again. `
              : `Payment ${shortenTxHash(view.txHash)} was sent. `}
            {view.explorerUrl && (
              <a
                href={view.explorerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1"
              >
                View payment
                <ArrowTopRightOnSquareIcon className="h-4 w-4" aria-hidden />
              </a>
            )}
          </p>
        )}
        {view.errorMessage && <p>Latest update: {view.errorMessage}</p>}
      </div>

      {actions && <div className={`${flow.tight} mt-6`}>{actions}</div>}
    </div>
  )
}
