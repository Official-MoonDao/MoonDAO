import {
  ArrowTopRightOnSquareIcon,
  CheckIcon,
  ExclamationTriangleIcon,
} from '@heroicons/react/20/solid'
import { ReactNode } from 'react'
import { shortenTxHash } from '@/lib/onboarding/citizenCheckoutState'
import Spinner from './Spinner'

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
      <h2 className="text-xl font-semibold tracking-tight text-white">{view.headline}</h2>
      <p className="mt-1.5 text-[15px] leading-relaxed text-slate-300">{view.whatIsHappening}</p>
      {view.userMustAct && (
        <p className="mt-2 text-[15px] leading-relaxed text-amber-200">{view.actionRequired}</p>
      )}

      <ol aria-label={listLabel} className="mt-6">
        {steps.map((step, index) => {
          const done = complete || index < activeIndex
          const current = !complete && index === activeIndex
          const paused = current && view.isRecovery
          const last = index === steps.length - 1
          return (
            <li
              key={step.id}
              data-step-id={step.id}
              data-step-state={
                done ? 'complete' : paused ? 'paused' : current ? 'active' : 'upcoming'
              }
              aria-current={current ? 'step' : undefined}
              className="flex gap-3"
            >
              <span className="flex flex-col items-center">
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors duration-300 ${
                    done
                      ? 'border-emerald-400 bg-emerald-400 text-black'
                      : paused
                      ? 'border-amber-300/60 text-amber-300'
                      : current
                      ? 'border-transparent text-white'
                      : 'border-white/15'
                  }`}
                >
                  {done ? (
                    <CheckIcon className="h-4 w-4" aria-hidden />
                  ) : paused ? (
                    <ExclamationTriangleIcon className="h-3.5 w-3.5" aria-hidden />
                  ) : current ? (
                    <Spinner className="h-5 w-5" />
                  ) : null}
                </span>
                {!last && (
                  <span
                    aria-hidden
                    className={`my-1 h-5 w-px transition-colors duration-300 ${
                      done ? 'bg-emerald-400/60' : 'bg-white/10'
                    }`}
                  />
                )}
              </span>
              <span
                className={`pt-0.5 text-sm transition-colors duration-300 ${
                  current ? 'font-medium text-white' : done ? 'text-slate-300' : 'text-slate-500'
                }`}
              >
                {step.label}
              </span>
            </li>
          )
        })}
      </ol>

      <div className="mt-5 border-t border-white/10 pt-4 text-[13px] leading-relaxed text-slate-400">
        <p>
          <span className="font-medium text-slate-200">
            {view.safeToLeave ? 'Safe to leave.' : 'Keep this page open.'}
          </span>{' '}
          {view.safeToLeaveDetail}
        </p>
        {view.txHash && (
          <p className="mt-1.5">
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
                className="inline-flex items-center gap-1 text-slate-200 underline underline-offset-2 hover:text-white"
              >
                View payment
                <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" aria-hidden />
              </a>
            )}
          </p>
        )}
        {view.errorMessage && (
          <p className="mt-1.5 break-words text-amber-200/90">Latest update: {view.errorMessage}</p>
        )}
      </div>

      {actions && <div className="mt-5 space-y-2.5">{actions}</div>}
    </div>
  )
}
