import {
  ArrowPathIcon,
  ArrowTopRightOnSquareIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ShieldCheckIcon,
} from '@heroicons/react/24/outline'
import React from 'react'
import {
  CHECKOUT_PROGRESS_STEPS,
  CheckoutProgressView,
  getCheckoutStepIndex,
  shortenTxHash,
} from '@/lib/onboarding/citizenCheckoutState'

type CitizenCheckoutProgressProps = {
  view: CheckoutProgressView
  onResumeActivation?: () => void
  onCheckStatus?: () => void
  onRetryInviteCheck?: () => void
  isBusy?: boolean
}

export function CitizenCheckoutProgress({
  view,
  onResumeActivation,
  onCheckStatus,
  onRetryInviteCheck,
  isBusy = false,
}: CitizenCheckoutProgressProps) {
  const activeStepIndex = getCheckoutStepIndex(view.step)

  return (
    <div
      data-testid="citizen-checkout-progress"
      data-checkout-step={view.step}
      data-checkout-substate={view.substate}
      role="status"
      aria-live="polite"
      className="rounded-2xl border border-white/10 bg-slate-900/75 p-5 space-y-5"
    >
      {/* 4-stage milestone tracker */}
      <ol
        aria-label="Citizenship checkout progress"
        className="grid grid-cols-2 sm:grid-cols-4 gap-3"
      >
        {CHECKOUT_PROGRESS_STEPS.map((step, index) => {
          const isComplete =
            view.step === 'complete' || index < activeStepIndex
          const isCurrent = index === activeStepIndex && view.step !== 'complete'
          const isPausedCurrent = isCurrent && view.isRecovery

          return (
            <li
              key={step.id}
              data-step-id={step.id}
              data-step-state={
                isComplete
                  ? 'complete'
                  : isPausedCurrent
                  ? 'paused'
                  : isCurrent
                  ? 'active'
                  : 'upcoming'
              }
              aria-current={isCurrent ? 'step' : undefined}
              className="flex flex-col gap-1.5"
            >
              <div className="flex items-center gap-2">
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                    isComplete
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                      : isPausedCurrent
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-400/50'
                      : isCurrent
                      ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/60'
                      : 'bg-slate-800/80 text-slate-500 border border-white/10'
                  }`}
                >
                  {isComplete ? (
                    <CheckCircleIcon className="h-4 w-4" aria-hidden="true" />
                  ) : isPausedCurrent ? (
                    <ExclamationTriangleIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : isCurrent ? (
                    <span
                      className="h-2 w-2 rounded-full bg-indigo-300 animate-pulse"
                      aria-hidden="true"
                    />
                  ) : (
                    index + 1
                  )}
                </span>
                <span
                  className={`h-0.5 flex-1 rounded-full ${
                    index === CHECKOUT_PROGRESS_STEPS.length - 1
                      ? 'hidden'
                      : isComplete
                      ? 'bg-emerald-400/50'
                      : 'bg-white/10'
                  }`}
                  aria-hidden="true"
                />
              </div>
              <span
                className={`text-xs leading-snug font-medium ${
                  isComplete
                    ? 'text-emerald-200'
                    : isPausedCurrent
                    ? 'text-amber-200'
                    : isCurrent
                    ? 'text-white'
                    : 'text-slate-500'
                }`}
              >
                {step.label}
              </span>
            </li>
          )
        })}
      </ol>

      {/* Current stage detail card */}
      <div
        className={`rounded-xl border p-4 space-y-3 ${
          view.isRecovery
            ? 'border-amber-400/30 bg-amber-950/20'
            : view.step === 'complete'
            ? 'border-emerald-400/30 bg-emerald-950/20'
            : 'border-white/[0.08] bg-slate-800/40'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-heading text-sm sm:text-base font-semibold text-white">
            {view.headline}
          </h4>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium border ${
              view.safeToLeave
                ? 'bg-emerald-500/15 text-emerald-200 border-emerald-400/30'
                : 'bg-amber-500/15 text-amber-200 border-amber-400/30'
            }`}
          >
            {view.safeToLeave ? 'Safe to leave' : 'Stay on this page'}
          </span>
        </div>

        <dl className="space-y-2 text-xs sm:text-sm">
          <div>
            <dt className="text-[11px] uppercase tracking-wider text-slate-400">
              What&apos;s happening
            </dt>
            <dd className="text-slate-200 mt-0.5 leading-relaxed">{view.whatIsHappening}</dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase tracking-wider text-slate-400">
              Your action
            </dt>
            <dd
              className={`mt-0.5 leading-relaxed ${
                view.userMustAct ? 'text-amber-200 font-medium' : 'text-slate-300'
              }`}
            >
              {view.actionRequired}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] uppercase tracking-wider text-slate-400">
              Can you leave?
            </dt>
            <dd className="text-slate-300 mt-0.5 leading-relaxed">{view.safeToLeaveDetail}</dd>
          </div>
        </dl>

        {view.errorMessage && (
          <p className="rounded-lg border border-amber-400/20 bg-slate-950/60 px-3 py-2 text-xs text-amber-200/90 break-words">
            Latest update: {view.errorMessage}
          </p>
        )}

        {view.txHash && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06] text-xs">
            <span className="inline-flex items-center gap-1.5 text-emerald-200/90">
              <ShieldCheckIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              Payment recorded ({shortenTxHash(view.txHash)}) — you will not be charged again
            </span>
            {view.explorerUrl && (
              <a
                href={view.explorerUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-indigo-300 hover:text-indigo-200 underline underline-offset-2"
              >
                View transaction
                <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        )}
      </div>

      {/* Recovery actions (never re-enables payment) */}
      {view.isRecovery && (
        <div className="flex flex-col sm:flex-row gap-2.5">
          {view.substate === 'recovery_discount_activation' && onResumeActivation && (
            <button
              type="button"
              disabled={isBusy}
              onClick={onResumeActivation}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-white gradient-2 hover:opacity-95 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity"
            >
              <ArrowPathIcon
                className={`h-4 w-4 ${isBusy ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Resume activation (no extra charge)
            </button>
          )}
          {onCheckStatus && (
            <button
              type="button"
              disabled={isBusy}
              onClick={onCheckStatus}
              className={`${
                view.substate === 'recovery_discount_activation' && onResumeActivation
                  ? 'sm:w-auto border border-white/15 bg-slate-800/70 hover:bg-slate-800 text-slate-200'
                  : 'flex-1 gradient-2 text-white hover:opacity-95'
              } inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed transition-all`}
            >
              <ArrowPathIcon
                className={`h-4 w-4 ${isBusy ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Check membership status
            </button>
          )}
          {onRetryInviteCheck && (
            <button
              type="button"
              disabled={isBusy}
              onClick={onRetryInviteCheck}
              className="sm:w-auto border border-white/15 bg-slate-800/70 hover:bg-slate-800 text-slate-200 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              <ArrowPathIcon className="h-4 w-4" aria-hidden="true" />
              Retry invite check
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export default CitizenCheckoutProgress
