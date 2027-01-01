import { WalletIcon } from '@heroicons/react/24/outline'
import { FormEvent, ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { isValidEmail } from '@/lib/marketplace/vendorEmail'
import {
  friendlySignInError,
  inboxLinkForEmail,
  suggestEmailFix,
} from '@/lib/onboarding/accountPrefill'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { detectInAppBrowser } from '@/lib/utils/inAppBrowser'
import { useLoginWithEmail, useLoginWithOAuth } from '@/lib/wallet/hooks'
import home from '@/components/home/citizen/CitizenHome.module.css'
import form from '@/components/layout/Form.module.css'
import EmailFix from './EmailFix'
import FlowButton from './FlowButton'
import FlowField from './FlowField'
import FlowHeading from './FlowHeading'
import LegalLine from './LegalLine'
import OtpInput from './OtpInput'
import Spinner from './Spinner'
import StepTransition from './StepTransition'
import Waiting from './Waiting'
import flow from './Flow.module.css'

export type SignInMethod = 'google' | 'email' | 'wallet'

type SignInStepProps = {
  title: string
  subtitle?: ReactNode
  /** Shown between the heading and the ways to sign in. */
  hero?: ReactNode
  onEmailChange?: (email: string) => void
  /** Runs once per attempt, when the visitor picks how to sign in. */
  onMethodChosen?: (method: SignInMethod) => void
}

const RESEND_SECONDS = 30
/** Sign-in that has not loaded by now is usually being blocked. */
const LOAD_TIMEOUT_MS = 15_000
const GOOGLE_UNFINISHED = 'Google sign-in didn’t finish. Try again, or use your email.'

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
      <path
        fill="#4285F4"
        d="M22.5 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.5c2-1.9 3.3-4.7 3.3-8Z"
      />
      <path
        fill="#34A853"
        d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .6-2.2 1-3.7 1-2.9 0-5.3-1.9-6.2-4.5H2.2v2.8A11 11 0 0 0 12 23Z"
      />
      <path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.2a11 11 0 0 0 0 9.8l3.6-2.8Z" />
      <path
        fill="#EA4335"
        d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.1-3.1A11 11 0 0 0 2.2 7.1l3.6 2.8C6.7 7.3 9.1 5.4 12 5.4Z"
      />
    </svg>
  )
}

function returningFromOAuth(): boolean {
  if (typeof window === 'undefined') return false
  const params = new URLSearchParams(window.location.search)
  return params.has('privy_oauth_code') && params.get('privy_oauth_code') !== 'error'
}

/**
 * Google, email or a wallet, without leaving the page's own design. Email codes
 * are entered here too. Only an existing wallet, or a guest account being
 * upgraded, opens Privy's own window.
 */
export default function SignInStep({
  title,
  subtitle,
  hero,
  onEmailChange,
  onMethodChosen,
}: SignInStepProps) {
  const { ready, isGuest, login } = usePrivyAccount()
  const [phase, setPhase] = useState<'choose' | 'code'>('choose')
  const [email, setEmail] = useState('')
  const [emailError, setEmailError] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState<string | null>(null)
  const [generalError, setGeneralError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [codeState, setCodeState] = useState<'idle' | 'checking' | 'verified'>('idle')
  const [resendIn, setResendIn] = useState(0)
  const [redirecting, setRedirecting] = useState(false)
  const [finishingOAuth, setFinishingOAuth] = useState(false)
  const [inApp, setInApp] = useState(false)
  // Privy takes a moment to load. A tap before then is kept and run once it has.
  const [queued, setQueued] = useState<SignInMethod | null>(null)
  const emailRef = useRef<HTMLInputElement>(null)
  // A code typed before the send request returns has to wait for it.
  const sendRef = useRef<Promise<void>>(Promise.resolve())

  const { sendCode, loginWithCode } = useLoginWithEmail()
  const { initOAuth } = useLoginWithOAuth({
    onComplete: () => setFinishingOAuth(false),
    onError: () => {
      setRedirecting(false)
      setFinishingOAuth(false)
      setGeneralError(GOOGLE_UNFINISHED)
    },
  })

  useEffect(() => {
    setFinishingOAuth(returningFromOAuth())
    // Google refuses to sign people in inside other apps' browsers.
    setInApp(Boolean(detectInAppBrowser(navigator.userAgent)))
    if (window.matchMedia?.('(pointer: fine)').matches) {
      emailRef.current?.focus({ preventScroll: true })
    }
  }, [])

  // Privy gives no callback when an OAuth return is abandoned, so never trap
  // someone on the spinner.
  useEffect(() => {
    if (!finishingOAuth) return
    const timer = setTimeout(() => {
      setFinishingOAuth(false)
      setGeneralError(GOOGLE_UNFINISHED)
    }, LOAD_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [finishingOAuth])

  // Coming back with the browser's back button restores this page as it was
  // left, mid-redirect.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setRedirecting(false)
    }
    window.addEventListener('pageshow', onPageShow)
    return () => window.removeEventListener('pageshow', onPageShow)
  }, [])

  useEffect(() => {
    if (resendIn <= 0) return
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [resendIn])

  const requestCode = useCallback(
    (address: string) => {
      setSending(true)
      setResendIn(RESEND_SECONDS)
      const request = sendCode({ email: address })
      sendRef.current = request
      request
        .catch((err) => {
          setResendIn(0)
          setPhase('choose')
          setEmailError(
            friendlySignInError(err, 'We couldn’t send a code. Check the address and try again.')
          )
        })
        .finally(() => setSending(false))
    },
    [sendCode]
  )

  const continueWithEmail = () => {
    setGeneralError(null)
    const address = email.trim().toLowerCase()
    if (!isValidEmail(address)) {
      setEmailError('Enter a valid email address.')
      emailRef.current?.focus()
      return
    }
    setEmailError(null)
    onMethodChosen?.('email')
    if (isGuest) {
      login({ loginMethods: ['email'], prefill: { type: 'email', value: address } })
      return
    }
    setCode('')
    setCodeError(null)
    setCodeState('idle')
    // Move on right away. If the send fails, requestCode brings them back.
    setPhase('code')
    requestCode(address)
  }

  const verify = async (value: string) => {
    setCodeError(null)
    setCodeState('checking')
    try {
      await sendRef.current
      await loginWithCode({ code: value })
      setCodeState('verified')
    } catch (err) {
      setCodeState('idle')
      setCode('')
      setCodeError(friendlySignInError(err, 'That code didn’t work. Try again or send a new one.'))
    }
  }

  const continueWithGoogle = async () => {
    setGeneralError(null)
    onMethodChosen?.('google')
    if (isGuest) {
      login({ loginMethods: ['google'] })
      return
    }
    setRedirecting(true)
    try {
      await initOAuth({ provider: 'google' })
    } catch (err) {
      setRedirecting(false)
      setGeneralError(
        friendlySignInError(err, 'Google sign-in didn’t open. Try again, or use your email.')
      )
    }
  }

  const continueWithWallet = () => {
    setGeneralError(null)
    onMethodChosen?.('wallet')
    login({ loginMethods: ['wallet'] })
  }

  const start = (method: SignInMethod) => {
    const willSend = method !== 'email' || isValidEmail(email.trim())
    if (!ready && willSend) {
      setGeneralError(null)
      setQueued(method)
      return
    }
    setQueued(null)
    if (method === 'google') void continueWithGoogle()
    else if (method === 'email') continueWithEmail()
    else continueWithWallet()
  }
  const startRef = useRef(start)
  startRef.current = start

  useEffect(() => {
    if (!queued) return
    if (ready) return startRef.current(queued)
    const timer = setTimeout(() => {
      setQueued(null)
      setGeneralError(
        'Sign-in didn’t load. Check your internet, turn off any ad blocker for this site, then reload the page.'
      )
    }, LOAD_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [ready, queued])

  const address = email.trim().toLowerCase()
  const suggestion = suggestEmailFix(email)
  const inbox = inboxLinkForEmail(address)
  const stepKey = finishingOAuth ? 'oauth' : phase

  return (
    <StepTransition stepKey={stepKey}>
      {finishingOAuth ? (
        <Waiting label="Signing you in" />
      ) : phase === 'code' ? (
        <div data-testid="onboarding-code-step" className={flow.step}>
          <FlowHeading title="Check your email" live>
            {sending ? 'Sending a code to ' : 'We sent a code to '}
            <strong>{address}</strong>
          </FlowHeading>
          <OtpInput
            value={code}
            onChange={(next) => {
              setCode(next)
              if (codeError) setCodeError(null)
            }}
            onComplete={verify}
            disabled={codeState !== 'idle'}
            invalid={Boolean(codeError)}
            verified={codeState === 'verified'}
          />
          <div className={flow.codeNote}>
            {codeError ? (
              <p role="alert" className={flow.alert}>
                {codeError}
              </p>
            ) : codeState !== 'idle' ? (
              <p role="status" className={flow.text}>
                <Spinner />
                Signing you in
              </p>
            ) : null}
          </div>
          {inbox && codeState === 'idle' && (
            <a
              href={inbox.href}
              target="_blank"
              rel="noopener noreferrer"
              className={`${home.ghost} ${flow.fill}`}
            >
              {inbox.label}
            </a>
          )}
          <div className={`${flow.between} pt-3`}>
            <FlowButton
              variant="quiet"
              disabled={codeState !== 'idle'}
              onClick={() => {
                setPhase('choose')
                setCode('')
                setCodeError(null)
              }}
            >
              Change email
            </FlowButton>
            <FlowButton
              variant="quiet"
              disabled={resendIn > 0 || sending || codeState !== 'idle'}
              onClick={() => {
                setCode('')
                setCodeError(null)
                requestCode(address)
              }}
            >
              <span className="tabular-nums">
                {resendIn > 0 ? `Send again in ${resendIn}s` : 'Send a new code'}
              </span>
            </FlowButton>
          </div>
        </div>
      ) : (
        <div data-testid="onboarding-sign-in-step" className={hero ? flow.split : flow.step}>
          <div className={flow.head}>
            <FlowHeading title={title}>{subtitle}</FlowHeading>
          </div>
          {hero && <div className={flow.pass}>{hero}</div>}
          <div className={`${flow.tight} ${hero ? flow.body : ''}`}>
            {generalError && (
              <p role="alert" data-tone="bad" className={form.notice}>
                {generalError}
              </p>
            )}
            {!inApp && (
              <>
                <FlowButton
                  id="onboarding-google-button"
                  icon={<GoogleIcon />}
                  pending={redirecting || queued === 'google'}
                  pendingLabel="Opening Google"
                  onClick={() => start('google')}
                >
                  Continue with Google
                </FlowButton>
                <div className={flow.or} aria-hidden>
                  or
                </div>
              </>
            )}
            <form
              onSubmit={(event: FormEvent) => {
                event.preventDefault()
                start('email')
              }}
              noValidate
              className={flow.tight}
            >
              <FlowField
                ref={emailRef}
                id="onboarding-email-input"
                label="Email"
                hideLabel
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="go"
                maxLength={320}
                placeholder="you@example.com"
                value={email}
                error={emailError}
                onChange={(e) => {
                  setEmail(e.target.value)
                  onEmailChange?.(e.target.value)
                  if (emailError) setEmailError(null)
                }}
              />
              {suggestion && !emailError && (
                <EmailFix
                  suggestion={suggestion}
                  onUse={() => {
                    setEmail(suggestion)
                    onEmailChange?.(suggestion)
                  }}
                />
              )}
              <FlowButton
                id="onboarding-email-button"
                type="submit"
                variant={inApp ? 'primary' : 'secondary'}
                pending={queued === 'email'}
              >
                Continue with email
              </FlowButton>
            </form>
            <FlowButton
              id="onboarding-wallet-button"
              variant="quiet"
              icon={<WalletIcon className="h-5 w-5" aria-hidden />}
              pending={queued === 'wallet'}
              onClick={() => start('wallet')}
              className="justify-self-center"
            >
              I already have a wallet
            </FlowButton>
            <LegalLine />
          </div>
        </div>
      )}
    </StepTransition>
  )
}
