import { useLoginWithEmail } from '@privy-io/react-auth'
import React, { useEffect, useRef, useState } from 'react'
import {
  extractPrivyUserEmail,
  normalizeOtpCode,
  readProfileDraftFromSession,
  validateCitizenProfileInput,
  writeProfileDraftToSession,
} from '@/lib/onboarding/citizenProfile'
import {
  FALLBACK_CITIZEN_YEAR_USD,
  formatYearlyUsd,
} from '@/lib/subscription/publicYearPrice'

type CitizenProfileStepProps = {
  initialName?: string
  initialEmail?: string
  authenticated: boolean
  isGuest?: boolean
  privyUser?: any
  isSavingProfile: boolean
  saveError: string | null
  priceEth?: number | null
  priceUsd?: number
  hasInvite?: boolean
  isReferral?: boolean
  /** The profile stays hidden unless they choose to show it at checkout. */
  isPrivate?: boolean
  onClearSaveError?: () => void
  onCompleteAuthenticated: (profile: { name: string; email: string }) => Promise<void> | void
  onOpenExternalLogin: (draft: { name: string; email: string; pendingSubmit: boolean }) => void
  onSignInPrompted?: () => void
}

const RESEND_COOLDOWN_SEC = 30

function friendlyAuthError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : ''
  const lower = raw.toLowerCase()
  if (lower.includes('invalid') && lower.includes('code')) {
    return 'That code did not match. Double-check your email or request a new code.'
  }
  if (lower.includes('expired')) {
    return 'That code expired. Request a fresh code below.'
  }
  if (lower.includes('rate') || lower.includes('too many') || lower.includes('429')) {
    return 'Too many attempts. Wait a moment and try again.'
  }
  return raw || fallback
}

export default function CitizenProfileStep({
  initialName = '',
  initialEmail = '',
  authenticated,
  isGuest = false,
  privyUser,
  isSavingProfile,
  saveError,
  priceEth,
  priceUsd,
  hasInvite = false,
  isReferral = false,
  isPrivate = false,
  onClearSaveError,
  onCompleteAuthenticated,
  onOpenExternalLogin,
  onSignInPrompted,
}: CitizenProfileStepProps) {
  const [name, setName] = useState(initialName)
  const [email, setEmail] = useState(initialEmail)
  const [fieldError, setFieldError] = useState<{ field: 'name' | 'email'; message: string } | null>(
    null
  )
  const [otpStep, setOtpStep] = useState(false)
  const [otpCode, setOtpCode] = useState('')
  const [authError, setAuthError] = useState<string | null>(null)
  const [resendCooldown, setResendCooldown] = useState(0)
  const [isSendingCode, setIsSendingCode] = useState(false)
  const [isVerifyingCode, setIsVerifyingCode] = useState(false)
  const otpInputRef = useRef<HTMLInputElement>(null)
  const restoredDraftRef = useRef(false)
  const userEditedNameRef = useRef(false)
  const userEditedEmailRef = useRef(false)
  const syncedInitialNameRef = useRef(initialName)
  const syncedInitialEmailRef = useRef(initialEmail)

  const { sendCode, loginWithCode } = useLoginWithEmail()

  // Hydrate name and email once on mount with explicit priority:
  // initial props (existing citizenData) > sessionStorage draft > Privy account email.
  // Keeping this in a single pass prevents a later Privy prefill effect in the
  // same commit from overwriting a restored draft or initialEmail.
  useEffect(() => {
    if (restoredDraftRef.current) return
    restoredDraftRef.current = true
    const draft = readProfileDraftFromSession()
    const restoredName = initialName || draft?.name || ''
    const restoredEmail =
      initialEmail || draft?.email || (authenticated ? extractPrivyUserEmail(privyUser) : '')
    if (!userEditedNameRef.current && restoredName) {
      setName((prev) => prev || restoredName)
    }
    if (!userEditedEmailRef.current && restoredEmail) {
      setEmail((prev) => prev || restoredEmail)
    }
  }, [initialName, initialEmail, authenticated, privyUser])

  // Sync if parent asynchronously populates citizenData (e.g. from cache restore),
  // but never overwrite a field the visitor has already edited or cleared.
  useEffect(() => {
    if (initialName && initialName !== syncedInitialNameRef.current) {
      syncedInitialNameRef.current = initialName
      if (!userEditedNameRef.current) {
        setName((prev) => prev || initialName)
      }
    }
  }, [initialName])

  useEffect(() => {
    if (initialEmail && initialEmail !== syncedInitialEmailRef.current) {
      syncedInitialEmailRef.current = initialEmail
      if (!userEditedEmailRef.current) {
        setEmail((prev) => prev || initialEmail)
      }
    }
  }, [initialEmail])

  // Pre-fill email if the visitor signs in after mount (e.g. via Google) and
  // hasn't typed, cleared, or restored an email yet.
  useEffect(() => {
    if (!authenticated || userEditedEmailRef.current) return
    const privyEmail = extractPrivyUserEmail(privyUser)
    if (!privyEmail) return
    setEmail((prev) => prev || privyEmail)
  }, [authenticated, privyUser])

  // If the user finishes sign-in while viewing the OTP screen, exit OTP state.
  useEffect(() => {
    if (authenticated && otpStep) {
      setOtpStep(false)
      setOtpCode('')
      setAuthError(null)
    }
  }, [authenticated, otpStep])

  // Focus OTP input as soon as we enter the verification step.
  useEffect(() => {
    if (otpStep) {
      otpInputRef.current?.focus()
    }
  }, [otpStep])

  // Resend cooldown timer.
  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => clearInterval(timer)
  }, [resendCooldown])

  const formattedUsd = formatYearlyUsd(priceUsd ?? 0, FALLBACK_CITIZEN_YEAR_USD)
  const formattedEth =
    priceEth != null && priceEth > 0 ? `${Number(priceEth.toPrecision(6))} ETH` : null

  const persistDraft = (nextName: string, nextEmail: string, pendingSubmit = false) => {
    writeProfileDraftToSession({
      name: nextName,
      email: nextEmail,
      pendingSubmit,
    })
  }

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFieldError(null)
    setAuthError(null)
    onClearSaveError?.()

    const validated = validateCitizenProfileInput({ name, email })
    if (!validated.ok) {
      setFieldError({ field: validated.field, message: validated.error })
      return
    }

    if (authenticated) {
      persistDraft(validated.name, validated.email, false)
      await onCompleteAuthenticated({ name: validated.name, email: validated.email })
      return
    }

    // Privy guest accounts upgrade through the modal login flow (GuestUpgradeWatcher).
    if (isGuest) {
      persistDraft(validated.name, validated.email, true)
      onOpenExternalLogin({
        name: validated.name,
        email: validated.email,
        pendingSubmit: true,
      })
      return
    }

    // Standard signed-out visitor: send a 6-digit verification code to the
    // exact email they just entered — no modal, no re-typing email.
    persistDraft(validated.name, validated.email, true)
    onSignInPrompted?.()
    setIsSendingCode(true)
    try {
      await sendCode({ email: validated.email })
      setOtpCode('')
      setOtpStep(true)
      setResendCooldown(RESEND_COOLDOWN_SEC)
    } catch (err) {
      setAuthError(
        friendlyAuthError(err, 'Could not send a verification code right now. Please try again.')
      )
    } finally {
      setIsSendingCode(false)
    }
  }

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault()
    setAuthError(null)
    onClearSaveError?.()

    const code = normalizeOtpCode(otpCode)
    if (code.length < 6) {
      setAuthError('Enter the 6-digit verification code from your email.')
      return
    }

    setIsVerifyingCode(true)
    try {
      await loginWithCode({ code })
      // Once Privy resolves, `authenticated` becomes true and CreateCitizen
      // automatically saves the pending profile draft and advances to checkout.
    } catch (err) {
      setAuthError(
        friendlyAuthError(
          err,
          'That code did not match or expired. Check your email or request a new code.'
        )
      )
    } finally {
      setIsVerifyingCode(false)
    }
  }

  const handleResendCode = async () => {
    if (resendCooldown > 0 || isSendingCode) return
    const validated = validateCitizenProfileInput({ name, email })
    if (!validated.ok) return
    setAuthError(null)
    setIsSendingCode(true)
    try {
      await sendCode({ email: validated.email })
      setResendCooldown(RESEND_COOLDOWN_SEC)
    } catch (err) {
      setAuthError(
        friendlyAuthError(err, 'Could not resend the verification code. Please try again.')
      )
    } finally {
      setIsSendingCode(false)
    }
  }

  const handleAlternativeLogin = () => {
    setFieldError(null)
    setAuthError(null)
    onClearSaveError?.()

    const trimmedName = name.trim()
    const trimmedEmail = email.trim().toLowerCase()
    const pendingSubmit = Boolean(trimmedName)
    persistDraft(trimmedName, trimmedEmail, pendingSubmit)
    onOpenExternalLogin({
      name: trimmedName,
      email: trimmedEmail,
      pendingSubmit,
    })
  }

  const isBusy = isSendingCode || isVerifyingCode || isSavingProfile

  return (
    <div className="animate-fadeIn">
      {/* Compact heading + upfront live price pill */}
      <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-xl sm:text-2xl font-heading font-semibold text-white">
            {otpStep ? 'Verify your email' : 'Profile'}
          </h2>
          <p className="mt-1 text-slate-400 text-sm">
            {otpStep
              ? 'Enter the 6-digit code to finish signing in and continue to checkout.'
              : isPrivate
              ? 'Enter your name and email. Your profile stays hidden unless you choose to show it.'
              : 'Enter your public display name and private email. You can create your portrait right after becoming a Citizen.'}
          </p>
        </div>

        <div className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white">
          <span className="text-moon-gold font-semibold">
            {isReferral
              ? 'First month free'
              : hasInvite
              ? 'Invite applied at checkout'
              : formattedUsd}
          </span>
          {!hasInvite && formattedEth && (
            <span className="text-slate-400">({formattedEth})</span>
          )}
        </div>
      </div>

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-10">
        <div>
          {otpStep && !authenticated ? (
            <form onSubmit={handleVerifyCode} className="space-y-4 max-w-lg" noValidate>
          <div className="rounded-xl border border-indigo-400/20 bg-indigo-500/10 px-4 py-3 text-sm text-slate-200">
            We sent a 6-digit code to{' '}
            <span className="font-semibold text-white break-all">{email.trim().toLowerCase()}</span>
          </div>

          <div>
            <label htmlFor="citizen-otp-input" className="block text-sm font-medium text-white">
              6-digit verification code
            </label>
            <input
              ref={otpInputRef}
              id="citizen-otp-input"
              name="otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              value={otpCode}
              onChange={(e) => {
                setOtpCode(normalizeOtpCode(e.target.value))
                if (authError) setAuthError(null)
              }}
              disabled={isBusy}
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-slate-900/80 px-4 py-3 text-center font-mono text-xl tracking-[0.35em] text-white placeholder-slate-600 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-400/30 disabled:opacity-60"
            />
          </div>

          {(authError || saveError) && (
            <p role="alert" className="text-sm text-rose-400">
              {authError || saveError}
            </p>
          )}

          <button
            id="citizen-verify-code-button"
            type="submit"
            disabled={isBusy || otpCode.length < 6}
            className="w-full min-h-[48px] rounded-xl gradient-2 px-6 py-3 text-sm font-semibold text-white transition-all duration-200 hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isVerifyingCode
              ? 'Verifying code...'
              : isSavingProfile
              ? 'Continuing to checkout...'
              : 'Verify & continue to checkout'}
          </button>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
            <button
              type="button"
              onClick={() => {
                setOtpStep(false)
                setOtpCode('')
                setAuthError(null)
              }}
              disabled={isBusy}
              className="text-slate-400 hover:text-white transition-colors"
            >
              ← Edit name or email
            </button>
            <button
              type="button"
              onClick={handleResendCode}
              disabled={resendCooldown > 0 || isBusy}
              className="text-indigo-300 hover:text-indigo-200 disabled:text-slate-500 transition-colors"
            >
              {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : 'Resend code'}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleProfileSubmit} className="space-y-4 max-w-lg" noValidate>
          <div>
            <label htmlFor="citizen-name-input" className="block text-sm font-medium text-white">
              Name or alias <span className="text-rose-400">*</span>
            </label>
            <input
              id="citizen-name-input"
              name="name"
              type="text"
              autoComplete="name"
              maxLength={120}
              required
              placeholder="e.g. Alex Chen or MoonWalker"
              value={name}
              onChange={(e) => {
                const next = e.target.value
                userEditedNameRef.current = true
                setName(next)
                persistDraft(next, email, false)
                if (fieldError?.field === 'name') setFieldError(null)
              }}
              disabled={isBusy}
              aria-invalid={fieldError?.field === 'name'}
              aria-describedby="citizen-name-hint"
              className={`mt-1.5 w-full min-h-[46px] rounded-xl border bg-slate-900/80 px-4 py-2.5 text-base text-white placeholder-slate-500 focus:outline-none focus:ring-2 disabled:opacity-60 ${
                fieldError?.field === 'name'
                  ? 'border-rose-400/70 focus:border-rose-400 focus:ring-rose-400/30'
                  : 'border-white/15 focus:border-indigo-400 focus:ring-indigo-400/30'
              }`}
            />
            {fieldError?.field === 'name' ? (
              <p id="citizen-name-hint" role="alert" className="mt-1 text-xs text-rose-400">
                {fieldError.message}
              </p>
            ) : (
              <p id="citizen-name-hint" className="mt-1 text-xs text-slate-400">
                {isPrivate
                  ? 'Hidden unless you choose to show your profile. Pseudonyms welcome.'
                  : 'Public on your Citizen profile. Pseudonyms welcome.'}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="citizen-email-input" className="block text-sm font-medium text-white">
              Email address <span className="text-rose-400">*</span>
            </label>
            <input
              id="citizen-email-input"
              name="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              maxLength={320}
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => {
                const next = e.target.value
                userEditedEmailRef.current = true
                setEmail(next)
                persistDraft(name, next, false)
                if (fieldError?.field === 'email') setFieldError(null)
              }}
              disabled={isBusy}
              aria-invalid={fieldError?.field === 'email'}
              aria-describedby="citizen-email-hint"
              className={`mt-1.5 w-full min-h-[46px] rounded-xl border bg-slate-900/80 px-4 py-2.5 text-base text-white placeholder-slate-500 focus:outline-none focus:ring-2 disabled:opacity-60 ${
                fieldError?.field === 'email'
                  ? 'border-rose-400/70 focus:border-rose-400 focus:ring-rose-400/30'
                  : 'border-white/15 focus:border-indigo-400 focus:ring-indigo-400/30'
              }`}
            />
            {fieldError?.field === 'email' ? (
              <p id="citizen-email-hint" role="alert" className="mt-1 text-xs text-rose-400">
                {fieldError.message}
              </p>
            ) : (
              <p id="citizen-email-hint" className="mt-1 text-xs text-slate-400">
                Kept private (never written on-chain). Used for sign-in and renewal reminders.
              </p>
            )}
          </div>

          {(authError || saveError) && (
            <p role="alert" className="text-sm text-rose-400">
              {authError || saveError}
            </p>
          )}

          <button
            id="citizen-profile-continue-button"
            type="submit"
            disabled={isBusy}
            className="w-full min-h-[48px] rounded-xl gradient-2 px-6 py-3 text-sm font-semibold text-white transition-all duration-200 hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSavingProfile
              ? 'Saving profile...'
              : isSendingCode
              ? 'Sending verification code...'
              : authenticated
              ? 'Continue to checkout'
              : 'Continue with email'}
          </button>

          {!authenticated && (
            <>
              <div className="relative flex items-center py-0.5">
                <div className="flex-grow border-t border-white/10" />
                <span className="mx-3 shrink-0 text-xs text-slate-500">or</span>
                <div className="flex-grow border-t border-white/10" />
              </div>

              <button
                id="citizen-alt-login-button"
                type="button"
                onClick={handleAlternativeLogin}
                disabled={isBusy}
                className="w-full min-h-[44px] rounded-xl border border-white/15 bg-white/[0.03] px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:bg-white/[0.08] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                Continue with Google or Wallet
              </button>
            </>
          )}
        </form>
      )}
        </div>

        <aside className="hidden lg:block rounded-xl border border-white/[0.08] bg-white/[0.02] p-5 text-sm">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            What happens next
          </h3>
          <ol className="mt-4 space-y-3.5 text-xs leading-relaxed text-slate-400">
            <li className="flex gap-3">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-[11px] font-semibold text-indigo-300">
                1
              </span>
              <span>
                <strong className="font-medium text-slate-200">Quick verification</strong> — confirm
                your email with a 6-digit code, or sign in with Google or an existing wallet.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-[11px] font-semibold text-indigo-300">
                2
              </span>
              <span>
                {isReferral ? (
                  <>
                    <strong className="font-medium text-slate-200">30-day membership</strong> — free, with
                    no payment. Pay for a year only if you want to stay.
                  </>
                ) : (
                  <>
                    <strong className="font-medium text-slate-200">12-month membership</strong> — fund
                    with card or ETH on Arbitrum. Renew manually; never auto-charged.
                  </>
                )}
              </span>
            </li>
            <li className="flex gap-3">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-[11px] font-semibold text-indigo-300">
                3
              </span>
              <span>
                <strong className="font-medium text-slate-200">
                  {isPrivate ? 'Your photo' : 'Welcome portrait studio'}
                </strong>{' '}
                —{' '}
                {isPrivate
                  ? "once you're a Citizen, you can add a photo from your welcome screen."
                  : "once you're a Citizen, upload a photo or generate an AI astronaut portrait right from your welcome screen."}
              </span>
            </li>
          </ol>
        </aside>
      </div>
    </div>
  )
}
