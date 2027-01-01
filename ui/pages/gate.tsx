import { CK_NEWSLETTER_FORM_ID } from 'const/config'
import { useRouter } from 'next/router'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { trackSignUp } from '@/lib/analytics/ga4'
import useSubscribe from '@/lib/convert-kit/useSubscribe'
import { GATE_NEXT_PARAM, isGatedPath, safeNextPath } from '@/lib/gate/access'
import home from '@/components/home/citizen/CitizenHome.module.css'
import form from '@/components/layout/Form.module.css'
import styles from '@/components/layout/Gate.module.css'
import WebsiteHead from '@/components/layout/Head'
import MessagePage from '@/components/layout/MessagePage'
import { SignupHoneypot } from '@/components/newsletter/SignupHoneypot'

type Mode = 'signup' | 'password'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const TEXT: Record<Mode, string> = {
  signup:
    "We're still building this part of the site. Leave your email and we'll tell you when it opens.",
  password:
    "We're still building this part of the site. If you have the password, you can look around.",
}

/**
 * The address to go on to, as the browser itself would read it. It drops tabs and line breaks, so
 * `/<tab>/example.com` passes a check on the text and still leaves the site.
 */
function nextAddress(next: string): URL {
  const url = new URL(next, window.location.origin)
  return url.origin === window.location.origin ? url : new URL(window.location.origin)
}

/**
 * Where the middleware sends people who ask for a gated page without the cookie. It collects
 * early-access signups (the newsletter form with the "moonbase" tag), and a switch swaps in the
 * password form. The password is never checked here: /api/gate compares it on the server.
 */
export default function Gate() {
  const router = useRouter()
  const [mode, setMode] = useState<Mode>('signup')
  const [signedUp, setSignedUp] = useState(false)

  const asked = router.query[GATE_NEXT_PARAM]
  const next = safeNextPath(typeof asked === 'string' ? asked : null)

  // An old link to a page that has opened since goes straight there.
  useEffect(() => {
    if (next === '/') return
    const url = nextAddress(next)
    if (url.pathname !== '/' && !isGatedPath(url.pathname)) window.location.replace(url)
  }, [next])

  const change = () => {
    const other = mode === 'signup' ? 'password' : 'signup'
    setMode(other)
    // After the form it belongs to is on the page.
    requestAnimationFrame(() => document.getElementById(FIELD[other])?.focus())
  }

  const done = mode === 'signup' && signedUp
  const result = useRef<HTMLSpanElement>(null)
  // The button that had the focus is gone with the form.
  useEffect(() => {
    if (signedUp) result.current?.focus()
  }, [signedUp])

  return (
    <>
      <WebsiteHead
        title="Not open yet"
        description="We're still building this part of the site. Leave your email and we'll tell you when it opens."
        robots="noindex"
      />
      <MessagePage
        title={done ? "You're on the list" : 'Not open yet'}
        text={
          done ? (
            <span ref={result} role="status" tabIndex={-1} className={styles.result}>
              Open the link we emailed you to confirm your address. We'll tell you when this opens.
            </span>
          ) : (
            TEXT[mode]
          )
        }
      >
        <div className={styles.form}>
          {mode === 'password' ? (
            <PasswordForm next={next} />
          ) : (
            !done && <EarlyAccessForm onDone={() => setSignedUp(true)} />
          )}
          <button type="button" className={`${form.quiet} ${styles.toggle}`} onClick={change}>
            {mode === 'signup' ? 'I have a password' : "I don't have a password"}
          </button>
        </div>
      </MessagePage>
    </>
  )
}

const FIELD: Record<Mode, string> = { signup: 'gate-email', password: 'gate-password' }

function EarlyAccessForm({ onDone }: { onDone: () => void }) {
  const subscribe = useSubscribe(CK_NEWSLETTER_FORM_ID, 'moonbase')
  const [email, setEmail] = useState('')
  const [company, setCompany] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const startedAt = useRef(Date.now())

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (submitting) return
    const trimmed = email.trim()
    if (!EMAIL.test(trimmed)) {
      setError('Enter a valid email address, like you@example.com.')
      document.getElementById(FIELD.signup)?.focus()
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const res = await subscribe(trimmed, { company, formStartedAt: startedAt.current })
      if (!res.ok) throw new Error(`Signup failed: ${res.status}`)
      trackSignUp({ cta_location: 'moonbase_gate' })
      onDone()
    } catch {
      setError("We couldn't sign you up. Check your connection and try again.")
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <SignupHoneypot company={company} setCompany={setCompany} />
      <label htmlFor={FIELD.signup} className={form.label}>
        Email
      </label>
      <div className={styles.row}>
        <input
          id={FIELD.signup}
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value)
            setError('')
          }}
          placeholder="you@example.com"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'gate-error' : undefined}
          className={form.field}
        />
        <button type="submit" disabled={submitting} className={home.button}>
          {submitting ? 'Sending' : 'Tell me when it opens'}
        </button>
      </div>
      <FormError text={error} />
    </form>
  )
}

function PasswordForm({ next }: { next: string }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (submitting) return
    if (!password) {
      setError('Enter the password.')
      document.getElementById(FIELD.password)?.focus()
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const res = await fetch('/api/gate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      if (!res.ok) {
        setError(
          res.status === 401
            ? "That password isn't right. Check it and try again."
            : res.status === 429
            ? 'That was too many tries. Wait 15 minutes, then try again.'
            : "We can't check passwords right now. Try again later."
        )
        setSubmitting(false)
        document.getElementById(FIELD.password)?.focus()
        return
      }
      // Full navigation rather than router.push: the cookie was just set, and
      // the middleware only sees it on a fresh request to the server. A
      // client-side transition would render the gated page without ever asking.
      window.location.assign(nextAddress(next))
    } catch {
      setError("We couldn't check that. Check your connection and try again.")
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <label htmlFor={FIELD.password} className={form.label}>
        Password
      </label>
      <div className={styles.row}>
        <input
          id={FIELD.password}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value)
            setError('')
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'gate-error' : undefined}
          className={form.field}
        />
        <button type="submit" disabled={submitting} className={home.button}>
          {submitting ? 'Checking' : 'Open the page'}
        </button>
      </div>
      <FormError text={error} />
    </form>
  )
}

function FormError({ text }: { text: string }) {
  if (!text) return null
  return (
    <p id="gate-error" role="alert" className={form.error}>
      {text}
    </p>
  )
}
