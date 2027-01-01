import { CK_NEWSLETTER_FORM_ID } from 'const/config'
import { type FormEvent, useEffect, useId, useRef, useState } from 'react'
import { trackSignUp } from '@/lib/analytics/ga4'
import useSubscribe from '@/lib/convert-kit/useSubscribe'
import { SignupHoneypot } from '@/components/newsletter/SignupHoneypot'
import home from '../home/citizen/CitizenHome.module.css'
import form from './Form.module.css'
import styles from './MailingList.module.css'

type MailingListProps = {
  submitLabel?: string
  /** Landing pages pass this so the submit control stays secondary to the section CTA. */
  quietSubmit?: boolean
  /** @deprecated It never adds space around itself now. */
  compact?: boolean
  ctaLocation?: string
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Newsletter signup: one field, one button, and the result in their place. */
export default function MailingList({
  submitLabel = 'Subscribe',
  quietSubmit = false,
  ctaLocation = 'mailing_list',
}: MailingListProps) {
  const [email, setEmail] = useState('')
  const [company, setCompany] = useState('')
  const [error, setError] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const startedAt = useRef(Date.now())
  const field = useRef<HTMLInputElement>(null)
  const done = useRef<HTMLParagraphElement>(null)
  const errorId = useId()
  const subscribe = useSubscribe(CK_NEWSLETTER_FORM_ID)

  // The button that had the focus is gone with the form.
  useEffect(() => {
    if (state === 'sent') done.current?.focus()
  }, [state])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (state === 'sending') return
    const trimmed = email.trim()
    if (!EMAIL.test(trimmed)) {
      setError('Enter a valid email address, like you@example.com.')
      field.current?.focus()
      return
    }
    setError('')
    setState('sending')
    try {
      const res = await subscribe(trimmed, { company, formStartedAt: startedAt.current })
      if (!res.ok) throw new Error(`Subscribe failed: ${res.status}`)
      trackSignUp({ cta_location: ctaLocation })
      setState('sent')
    } catch {
      setError("We couldn't sign you up. Check your connection and try again.")
      setState('idle')
    }
  }

  if (state === 'sent') {
    return (
      <p ref={done} className={styles.sent} role="status" tabIndex={-1}>
        <strong>Check your email</strong>
        <span>Open the link we sent you to confirm your subscription.</span>
      </p>
    )
  }

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <SignupHoneypot company={company} setCompany={setCompany} />
      <div className={styles.row}>
        <input
          ref={field}
          type="email"
          name="email"
          autoComplete="email"
          placeholder="Your email"
          aria-label="Email address"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={form.field}
          onChange={({ target }) => {
            setEmail(target.value)
            setError('')
          }}
          value={email}
        />
        <button
          type="submit"
          className={quietSubmit ? home.ghost : home.button}
          disabled={state === 'sending'}
        >
          {state === 'sending' ? 'Sending' : submitLabel}
        </button>
      </div>
      {error && (
        <p id={errorId} role="alert" className={form.error}>
          {error}
        </p>
      )}
    </form>
  )
}
