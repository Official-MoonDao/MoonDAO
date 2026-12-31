import Link from 'next/link'
import { DEPRIZE_TERMS_URL } from '@/lib/deprize/constants'
import p from './Prize.module.css'

/** Shown wherever a signed-out visitor can predict. The tap itself is the agreement. */
export function GuestConsentLine() {
  return (
    <p className={p.consent} data-testid="guest-consent">
      By predicting, you agree to the{' '}
      <Link href={DEPRIZE_TERMS_URL} className={p.inline}>
        DePrize Terms
      </Link>
      .
    </p>
  )
}

/** A guest's prediction lives on this device until it is saved to an account. */
export function GuestSaveNotice(props: {
  onCreateAccount: () => void
  onExistingAccount: () => void
}) {
  return (
    <p className={p.notice} data-testid="guest-save-notice">
      Saved on this device.{' '}
      <button type="button" onClick={props.onCreateAccount} className={p.inline}>
        Create an account
      </button>{' '}
      to keep it, or{' '}
      <button type="button" onClick={props.onExistingAccount} className={p.inline}>
        sign in
      </button>{' '}
      if you already have one.
    </p>
  )
}
