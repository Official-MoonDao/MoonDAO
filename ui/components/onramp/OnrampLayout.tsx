import {
  CheckIcon,
  ChevronDownIcon,
  ExclamationTriangleIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import type { OnrampAsset } from '@/lib/onramp/assets'
import { networkName } from '@/lib/wallet/walletDisplay'
import { LoadingSpinner } from '../layout/LoadingSpinner'
import home from '../home/citizen/CitizenHome.module.css'
import form from '../layout/Form.module.css'
import styles from './Onramp.module.css'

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

export const primaryButtonClass = `${home.button} ${styles.primary}`

export const secondaryButtonClass = `${home.ghost} ${styles.secondary}`

export const textButtonClass = form.quiet

export const inputClass = form.field

export function CloseButton({ onClick, testId }: { onClick: () => void; testId?: string }) {
  return (
    <button
      type="button"
      aria-label="Close"
      data-testid={testId}
      onClick={onClick}
      className={styles.close}
    >
      <XMarkIcon width={20} height={20} strokeWidth={2.2} aria-hidden />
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
    <div className={styles.head}>
      <div>
        <h2 className={home.title}>{title}</h2>
        {summary && (
          <div data-testid="onramp-summary" className={styles.summary}>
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
      <div data-testid={testId} className={styles.panel}>
        {children}
      </div>
    )
  }
  return (
    <div
      data-testid={testId}
      className={`${styles.panel} ${styles.framed} ${fullWidth ? '' : styles.narrow}`}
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
  return <div className={styles.body}>{children}</div>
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
    <div aria-busy={loading}>
      <div className={styles.price}>
        {loading ? (
          <>
            <span className="sr-only">Working out the amount</span>
            <div className={`${styles.bone} h-10 w-28`} />
          </>
        ) : amount ? (
          <p data-testid="onramp-amount" className={styles.figure}>
            {amount}
          </p>
        ) : (
          <p data-testid="onramp-amount" className={styles.unknown}>
            You’ll see the amount on the next screen
          </p>
        )}
      </div>
      {(note || loading) && <p className={styles.note}>{note}</p>}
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
      <label htmlFor={id} className={form.label}>
        Amount in US dollars
      </label>
      <div className={styles.dollars}>
        <span aria-hidden>$</span>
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
          className={inputClass}
        />
      </div>
    </div>
  )
}

/** Who takes the payment, and anything the buyer should know before pressing. */
export function PayFinePrint({ children }: { children: ReactNode }) {
  return <div className={styles.fine}>{children}</div>
}

export function PendingLabel({ children }: { children: ReactNode }) {
  return (
    <span className={styles.pending}>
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
      className={form.notice}
      data-tone={tone === 'error' ? 'bad' : undefined}
    >
      {children}
    </div>
  )
}

/** Words that open to show more. */
export function OnrampDetails({
  title,
  testId,
  children,
}: {
  title: string
  testId?: string
  children: ReactNode
}) {
  return (
    <details data-testid={testId} className={styles.more}>
      <summary>
        {title}
        <ChevronDownIcon width={18} height={18} strokeWidth={2.2} aria-hidden />
      </summary>
      {children}
    </details>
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
    <OnrampDetails title="What this payment buys">
      <p data-testid="onramp-purchase-details">
        {convertedFrom ? `Your card buys ${convertedFrom}, which we turn into ` : 'This buys '}
        <span data-testid="cbonramp-predetermined-amount">{quantity}</span>
        {chainName ? ` on ${networkName({ name: chainName })}` : ''}. It goes to your own wallet,
        and anything left over stays there.
      </p>
    </OnrampDetails>
  )
}

export function OnrampSkeleton({ testId = 'onramp-skeleton' }: { testId?: string }) {
  return (
    <div data-testid={testId} role="status">
      <span className="sr-only">Getting your payment ready</span>
      <div aria-hidden>
        <OnrampBody>
          <div>
            <div className={styles.price}>
              <div className={`${styles.bone} h-10 w-28`} />
            </div>
            <div className={styles.note}>
              <div className={`${styles.bone} relative top-2 h-3 w-56 max-w-full`} />
            </div>
          </div>
          <div className={`${styles.bone} h-[3.25rem]`} />
          <div className={styles.fine}>
            <div className={`${styles.bone} mt-1.5 h-3 w-64 max-w-full`} />
            <div className={`${styles.bone} h-3 w-40`} />
          </div>
          <div className="h-11" />
        </OnrampBody>
      </div>
    </div>
  )
}

function SupportLink() {
  return <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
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
    <div ref={ref} tabIndex={-1} data-testid={testId} className={styles.status}>
      <div className={styles.mark} data-tone={tone}>
        {tone === 'progress' && <LoadingSpinner width="w-6" height="h-6" />}
        {tone === 'done' && <CheckIcon aria-hidden width={24} height={24} strokeWidth={2.2} />}
        {tone === 'problem' && (
          <ExclamationTriangleIcon aria-hidden width={24} height={24} strokeWidth={2} />
        )}
      </div>
      <div role={tone === 'problem' ? 'alert' : 'status'}>
        <p className={styles.said}>{title}</p>
        {children && <div className={styles.next}>{children}</div>}
      </div>
      {actions && <div className={styles.choices}>{actions}</div>}
      {(slow || tone === 'problem') && (
        <p data-testid="onramp-help" className={styles.help}>
          {slow ? 'Taking longer than you expected?' : 'Need help?'} Email <SupportLink /> and we’ll
          sort it out.
        </p>
      )}
    </div>
  )
}
