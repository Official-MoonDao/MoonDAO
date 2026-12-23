import { CheckIcon, ExclamationTriangleIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import type { OnrampAsset } from '@/lib/onramp/assets'
import { LoadingSpinner } from '../layout/LoadingSpinner'

/**
 * What the active provider is doing, so the surrounding panel knows when
 * switching or closing is safe.
 *
 * - `choosing`: nothing has been paid.
 * - `pending`: a payment may be on its way. Closing is safe.
 * - `pending-keep-open`: this screen has to finish the payment itself.
 * - `stalled`: this screen stopped checking, but the payment may still arrive, so
 *   closing keeps the record that resumes it.
 */
export type OnrampPhase = 'choosing' | 'pending' | 'pending-keep-open' | 'stalled'

const SUPPORT_EMAIL = 'info@moondao.com'
const SLOW_AFTER_MS = 90_000

const focusRing =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400'

export const primaryButtonClass = `flex min-h-[48px] w-full items-center justify-center rounded-xl bg-blue-600 px-5 py-3 !text-base font-semibold text-white transition-colors duration-150 hover:bg-blue-700 active:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`

export const secondaryButtonClass = `flex min-h-[44px] w-full items-center justify-center rounded-xl border border-white/15 px-4 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`

export const textButtonClass = `rounded font-medium text-white underline underline-offset-2 hover:text-neutral-300 ${focusRing}`

export const inputClass =
  'min-h-[48px] w-full rounded-xl border border-white/20 bg-neutral-900 px-3 py-3 text-base text-white outline-none placeholder:text-neutral-500 focus:border-blue-400 focus:ring-1 focus:ring-blue-400 touch-manipulation'

export function CloseButton({ onClick, testId }: { onClick: () => void; testId?: string }) {
  return (
    <button
      type="button"
      aria-label="Close"
      data-testid={testId}
      onClick={onClick}
      className={`-mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-neutral-400 transition-colors duration-150 hover:bg-white/5 hover:text-white ${focusRing}`}
    >
      <XMarkIcon className="h-5 w-5" />
    </button>
  )
}

export function OnrampHeader({
  title,
  summary,
  onClose,
  closeTestId,
}: {
  title: string
  summary?: ReactNode
  onClose?: () => void
  closeTestId?: string
}) {
  return (
    <div className="sticky top-0 z-10 flex min-h-[64px] items-center justify-between gap-3 border-b border-white/10 bg-neutral-950 px-5 py-2.5">
      <div className="min-w-0">
        <h2 className="text-base font-semibold text-white">{title}</h2>
        {summary && (
          <div data-testid="onramp-summary" className="text-sm text-neutral-400">
            {summary}
          </div>
        )}
      </div>
      {onClose && <CloseButton onClick={onClose} testId={closeTestId} />}
    </div>
  )
}

/** Frame for a provider rendered on its own. Inside FundOnramp it adds nothing. */
export function OnrampShell({
  embedded,
  fullWidth,
  testId,
  onClose,
  closeTestId,
  children,
}: {
  embedded: boolean
  fullWidth: boolean
  testId?: string
  onClose?: () => void
  closeTestId?: string
  children: ReactNode
}) {
  if (embedded) {
    return (
      <div data-testid={testId} className="w-full text-white">
        {children}
      </div>
    )
  }
  return (
    <div
      data-testid={testId}
      className={`${
        fullWidth ? 'w-full' : 'mx-auto w-full max-w-md'
      } overflow-hidden rounded-2xl border border-white/10 bg-neutral-950 text-white`}
    >
      <OnrampHeader
        title="Add funds"
        onClose={onClose && (() => onClose())}
        closeTestId={closeTestId}
      />
      {children}
    </div>
  )
}

export function OnrampBody({ children }: { children: ReactNode }) {
  return <div className="space-y-5 px-5 pb-5 pt-6">{children}</div>
}

/** The amount in the buyer's money. Keeps its height while loading. */
export function PayAmount({
  amount,
  loading = false,
  note,
}: {
  amount: string | null
  loading?: boolean
  note?: string
}) {
  return (
    <div className="text-center" aria-busy={loading}>
      <div className="flex h-12 items-center justify-center">
        {loading ? (
          <>
            <span className="sr-only">Working out the amount</span>
            <div className="h-10 w-28 rounded-lg bg-white/10 motion-safe:animate-pulse" />
          </>
        ) : amount ? (
          <p
            data-testid="onramp-amount"
            className="text-[40px] font-semibold leading-[48px] tabular-nums text-white"
          >
            {amount}
          </p>
        ) : (
          <p data-testid="onramp-amount" className="text-lg font-medium text-white">
            You’ll see the amount on the next screen
          </p>
        )}
      </div>
      <p className="mt-1 min-h-[40px] text-sm leading-5 text-neutral-400">{note}</p>
    </div>
  )
}

export function UsdAmountInput({
  id,
  value,
  onChange,
  min,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  min: string
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-medium text-neutral-300">
        Amount in US dollars
      </label>
      <div className="relative">
        <span
          aria-hidden
          className="absolute left-4 top-1/2 -translate-y-1/2 text-2xl text-neutral-400"
        >
          $
        </span>
        <input
          id={id}
          data-testid={id}
          type="number"
          inputMode="decimal"
          min={min}
          step="1"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="50"
          className={`${inputClass} !pl-9 !text-2xl font-semibold tabular-nums`}
        />
      </div>
    </div>
  )
}

/** Who takes the payment, and anything the buyer should know before pressing. */
export function PayFinePrint({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-[40px] space-y-1.5 text-center text-xs leading-5 text-neutral-400">
      {children}
    </div>
  )
}

export function PendingLabel({ children }: { children: ReactNode }) {
  return (
    <span className="flex items-center justify-center gap-2">
      <LoadingSpinner width="w-4" height="h-4" />
      {children}
    </span>
  )
}

export function OnrampAlert({
  children,
  tone = 'error',
}: {
  children: ReactNode
  tone?: 'error' | 'info'
}) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      data-testid={tone === 'error' ? 'onramp-error' : 'onramp-notice'}
      className={`rounded-xl border p-3 text-sm leading-5 ${
        tone === 'error'
          ? 'border-red-400/40 bg-red-500/10 text-red-100'
          : 'border-white/15 bg-white/5 text-neutral-200'
      }`}
    >
      {children}
    </div>
  )
}

/** The exact purchase, for anyone who wants it. */
export function PurchaseDetails({
  cryptoAmount,
  asset,
  chainName,
  convertedFrom,
}: {
  cryptoAmount: number
  asset: OnrampAsset
  chainName?: string
  /** Set when the card buys another asset that is converted afterwards. */
  convertedFrom?: OnrampAsset
}) {
  const quantity =
    cryptoAmount > 0
      ? `${asset === 'USDC' ? cryptoAmount.toFixed(2) : cryptoAmount.toFixed(4)} ${asset}`
      : asset
  return (
    <details className="group text-xs text-neutral-400">
      <summary
        className={`mx-auto flex min-h-[44px] w-fit cursor-pointer list-none items-center rounded px-2 underline-offset-2 hover:text-white hover:underline [&::-webkit-details-marker]:hidden ${focusRing}`}
      >
        What this payment buys
      </summary>
      <p data-testid="onramp-purchase-details" className="pb-1 text-center leading-5">
        {convertedFrom ? `Your card buys ${convertedFrom}, which we turn into ` : 'This buys '}
        <span data-testid="cbonramp-predetermined-amount">{quantity}</span>
        {chainName ? ` on ${chainName}` : ''}. It goes to your own wallet, and anything left over
        stays there.
      </p>
    </details>
  )
}

export function OnrampSkeleton({ testId = 'onramp-skeleton' }: { testId?: string }) {
  return (
    <div data-testid={testId} role="status">
      <span className="sr-only">Getting your payment ready</span>
      <div aria-hidden>
        <OnrampBody>
          <div>
            <div className="flex h-12 items-center justify-center">
              <div className="h-10 w-28 rounded-lg bg-white/10 motion-safe:animate-pulse" />
            </div>
            <div className="mt-1 flex h-10 justify-center pt-1">
              <div className="h-3 w-56 rounded bg-white/5 motion-safe:animate-pulse" />
            </div>
          </div>
          <div className="h-12 rounded-xl bg-white/10 motion-safe:animate-pulse" />
          <div className="flex h-10 flex-col items-center gap-2 pt-1">
            <div className="h-3 w-64 max-w-full rounded bg-white/5 motion-safe:animate-pulse" />
            <div className="h-3 w-40 rounded bg-white/5 motion-safe:animate-pulse" />
          </div>
          <div className="h-11" />
        </OnrampBody>
      </div>
    </div>
  )
}

function SupportLink() {
  return (
    <a href={`mailto:${SUPPORT_EMAIL}`} className={textButtonClass}>
      {SUPPORT_EMAIL}
    </a>
  )
}

/** One calm screen for everything that happens after the buyer has paid. */
export function OnrampStatus({
  tone,
  title,
  children,
  actions,
  testId = 'onramp-status',
}: {
  tone: 'progress' | 'done' | 'problem'
  title: string
  /** What happens next, and whether the page can be closed. */
  children?: ReactNode
  actions?: ReactNode
  testId?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [slow, setSlow] = useState(false)

  // The button that led here is gone, which would leave keyboard focus nowhere.
  useEffect(() => {
    if (document.activeElement === document.body) ref.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    if (tone !== 'progress') return
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS)
    return () => {
      clearTimeout(timer)
      setSlow(false)
    }
  }, [tone])

  return (
    <div
      ref={ref}
      tabIndex={-1}
      data-testid={testId}
      className="flex min-h-[260px] flex-col items-center justify-center px-5 py-8 text-center outline-none"
    >
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-white/5">
        {tone === 'progress' && (
          <LoadingSpinner width="w-6" height="h-6" className="text-blue-400" />
        )}
        {tone === 'done' && <CheckIcon aria-hidden className="h-6 w-6 text-emerald-400" />}
        {tone === 'problem' && (
          <ExclamationTriangleIcon aria-hidden className="h-6 w-6 text-amber-400" />
        )}
      </div>
      <div role={tone === 'problem' ? 'alert' : 'status'}>
        <p className="text-lg font-semibold text-white">{title}</p>
        {children && (
          <div className="mt-2 max-w-sm space-y-2 text-sm leading-5 text-neutral-300">
            {children}
          </div>
        )}
      </div>
      {actions && <div className="mt-6 w-full space-y-2">{actions}</div>}
      {(slow || tone === 'problem') && (
        <p data-testid="onramp-help" className="mt-4 text-sm leading-5 text-neutral-400">
          {slow ? 'Taking longer than you expected?' : 'Need help?'} Email <SupportLink /> and we’ll
          sort it out.
        </p>
      )}
    </div>
  )
}
