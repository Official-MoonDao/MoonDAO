import { ChevronDownIcon } from '@heroicons/react/24/outline'
import { useLoginWithEmail } from '@privy-io/react-auth'
import React, { useEffect, useRef, useState } from 'react'
import { extractPrivyUserEmail, normalizeOtpCode } from '@/lib/onboarding/citizenProfile'
import {
  readTeamProfileDraftFromSession,
  TeamProfileDraft,
  TeamProfileInput,
  TeamVisibility,
  validateTeamProfileInput,
  writeTeamProfileDraftToSession,
} from '@/lib/onboarding/teamProfile'
import { FALLBACK_TEAM_YEAR_USD, formatYearlyUsd } from '@/lib/subscription/publicYearPrice'

type TeamProfileStepProps = {
  initialValues?: Partial<TeamProfileDraft>
  authenticated: boolean
  isGuest?: boolean
  privyUser?: any
  isSavingProfile: boolean
  saveError: string | null
  priceEth?: number | null
  priceUsd?: number
  onClearSaveError?: () => void
  onCompleteAuthenticated: (profile: TeamProfileInput) => Promise<void> | void
  onOpenExternalLogin: (draft: TeamProfileDraft) => void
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

export default function TeamProfileStep({
  initialValues,
  authenticated,
  isGuest = false,
  privyUser,
  isSavingProfile,
  saveError,
  priceEth,
  priceUsd,
  onClearSaveError,
  onCompleteAuthenticated,
  onOpenExternalLogin,
}: TeamProfileStepProps) {
  const [name, setName] = useState(initialValues?.name || '')
  const [email, setEmail] = useState(initialValues?.email || '')
  const [description, setDescription] = useState(initialValues?.description || '')
  const [website, setWebsite] = useState(initialValues?.website || '')
  const [twitter, setTwitter] = useState(initialValues?.twitter || '')
  const [communications, setCommunications] = useState(initialValues?.communications || '')
  const [view, setView] = useState<TeamVisibility>(
    initialValues?.view === 'private' ? 'private' : 'public'
  )
  const [showLinks, setShowLinks] = useState(
    Boolean(initialValues?.website || initialValues?.twitter || initialValues?.communications)
  )
  const [fieldError, setFieldError] = useState<{
    field: 'name' | 'email' | 'description' | 'website' | 'twitter' | 'communications'
    message: string
  } | null>(null)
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

  const { sendCode, loginWithCode } = useLoginWithEmail()

  // Hydrate once on mount: newer sessionStorage draft > saved initialValues > Privy email.
  // Preferring the session draft ensures edits made after returning from checkout
  // (including switching visibility back from private to public) are not overwritten
  // by older saved profile values on remount.
  useEffect(() => {
    if (restoredDraftRef.current) return
    restoredDraftRef.current = true
    const draft = readTeamProfileDraftFromSession()
    const restoredName = draft ? draft.name : initialValues?.name || ''
    const restoredEmail = draft
      ? draft.email || (authenticated ? extractPrivyUserEmail(privyUser) : '')
      : initialValues?.email || (authenticated ? extractPrivyUserEmail(privyUser) : '')
    const restoredDescription = draft ? draft.description : initialValues?.description || ''
    const restoredWebsite = draft ? draft.website : initialValues?.website || ''
    const restoredTwitter = draft ? draft.twitter : initialValues?.twitter || ''
    const restoredComms = draft ? draft.communications : initialValues?.communications || ''
    const restoredView: TeamVisibility = draft
      ? draft.view
      : initialValues?.view === 'private'
      ? 'private'
      : 'public'

    if (!userEditedNameRef.current) setName(restoredName)
    if (!userEditedEmailRef.current) setEmail(restoredEmail)
    setDescription(restoredDescription)
    setWebsite(restoredWebsite)
    setTwitter(restoredTwitter)
    setCommunications(restoredComms)
    if (restoredWebsite || restoredTwitter || restoredComms) setShowLinks(true)
    setView(restoredView)
  }, [initialValues, authenticated, privyUser])

  // Pre-fill email if the visitor signs in after mount (e.g. via Google) and hasn't edited it.
  useEffect(() => {
    if (!authenticated || userEditedEmailRef.current) return
    const privyEmail = extractPrivyUserEmail(privyUser)
    if (!privyEmail) return
    setEmail((prev) => prev || privyEmail)
  }, [authenticated, privyUser])

  useEffect(() => {
    if (authenticated && otpStep) {
      setOtpStep(false)
      setOtpCode('')
      setAuthError(null)
    }
  }, [authenticated, otpStep])

  useEffect(() => {
    if (otpStep) {
      otpInputRef.current?.focus()
    }
  }, [otpStep])

  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => clearInterval(timer)
  }, [resendCooldown])

  const formattedUsd = formatYearlyUsd(priceUsd ?? 0, FALLBACK_TEAM_YEAR_USD)
  const formattedEth =
    priceEth != null && priceEth > 0 ? `${Number(priceEth.toPrecision(6))} ETH` : null

  const buildDraft = (overrides: Partial<TeamProfileDraft> = {}): TeamProfileDraft => ({
    name,
    email,
    description,
    website,
    twitter,
    communications,
    view,
    pendingSubmit: false,
    ...overrides,
  })

  const persistDraft = (overrides: Partial<TeamProfileDraft> = {}) => {
    writeTeamProfileDraftToSession(buildDraft(overrides))
  }

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFieldError(null)
    setAuthError(null)
    onClearSaveError?.()

    const validated = validateTeamProfileInput({
      name,
      email,
      description,
      website,
      twitter,
      communications,
      view,
    })
    if (!validated.ok) {
      setFieldError({ field: validated.field, message: validated.error })
      if (
        validated.field === 'website' ||
        validated.field === 'twitter' ||
        validated.field === 'communications'
      ) {
        setShowLinks(true)
      }
      return
    }

    if (authenticated) {
      persistDraft({
        name: validated.name,
        email: validated.email,
        description: validated.description,
        website: validated.website,
        twitter: validated.twitter,
        communications: validated.communications,
        view: validated.view,
        pendingSubmit: false,
      })
      await onCompleteAuthenticated({
        name: validated.name,
        email: validated.email,
        description: validated.description,
        website: validated.website,
        twitter: validated.twitter,
        communications: validated.communications,
        view: validated.view,
      })
      return
    }

    const pendingDraft = buildDraft({
      name: validated.name,
      email: validated.email,
      description: validated.description,
      website: validated.website,
      twitter: validated.twitter,
      communications: validated.communications,
      view: validated.view,
      pendingSubmit: true,
    })

    if (isGuest) {
      writeTeamProfileDraftToSession(pendingDraft)
      onOpenExternalLogin(pendingDraft)
      return
    }

    writeTeamProfileDraftToSession(pendingDraft)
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
    const validated = validateTeamProfileInput({
      name,
      email,
      description,
      website,
      twitter,
      communications,
      view,
    })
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
    const draft = buildDraft({
      name: trimmedName,
      email: trimmedEmail,
      pendingSubmit: Boolean(trimmedName),
    })
    writeTeamProfileDraftToSession(draft)
    onOpenExternalLogin(draft)
  }

  const isBusy = isSendingCode || isVerifyingCode || isSavingProfile

  return (
    <div className="animate-fadeIn">
      {/* Compact heading + upfront live price pill */}
      <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-xl sm:text-2xl font-heading font-semibold text-white">
            {otpStep ? 'Verify your email' : 'Team Profile'}
          </h2>
          <p className="mt-1 text-slate-400 text-sm">
            {otpStep
              ? 'Enter the 6-digit code to finish signing in and continue to checkout.'
              : 'Open to any team — no application required. You can customize your Team logo right after creation.'}
          </p>
        </div>

        <div className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white">
          <span className="text-moon-gold font-semibold">{formattedUsd}</span>
          {formattedEth && <span className="text-slate-400">({formattedEth})</span>}
        </div>
      </div>

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-10">
        <div>
          {otpStep && !authenticated ? (
            <form onSubmit={handleVerifyCode} className="space-y-4 max-w-lg" noValidate>
              <div className="rounded-xl border border-indigo-400/20 bg-indigo-500/10 px-4 py-3 text-sm text-slate-200">
                We sent a 6-digit code to{' '}
                <span className="font-semibold text-white break-all">
                  {email.trim().toLowerCase()}
                </span>
              </div>

              <div>
                <label htmlFor="team-otp-input" className="block text-sm font-medium text-white">
                  6-digit verification code
                </label>
                <input
                  ref={otpInputRef}
                  id="team-otp-input"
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
                id="team-verify-code-button"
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
                  ← Edit team details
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
                <label htmlFor="team-name-input" className="block text-sm font-medium text-white">
                  Team or organization name <span className="text-rose-400">*</span>
                </label>
                <input
                  id="team-name-input"
                  name="name"
                  type="text"
                  autoComplete="organization"
                  maxLength={120}
                  required
                  placeholder="e.g. Lunar Robotics Lab"
                  value={name}
                  onChange={(e) => {
                    const next = e.target.value
                    userEditedNameRef.current = true
                    setName(next)
                    persistDraft({ name: next })
                    if (fieldError?.field === 'name') setFieldError(null)
                  }}
                  disabled={isBusy}
                  aria-invalid={fieldError?.field === 'name'}
                  aria-describedby="team-name-hint"
                  className={`mt-1.5 w-full min-h-[46px] rounded-xl border bg-slate-900/80 px-4 py-2.5 text-base text-white placeholder-slate-500 focus:outline-none focus:ring-2 disabled:opacity-60 ${
                    fieldError?.field === 'name'
                      ? 'border-rose-400/70 focus:border-rose-400 focus:ring-rose-400/30'
                      : 'border-white/15 focus:border-indigo-400 focus:ring-indigo-400/30'
                  }`}
                />
                {fieldError?.field === 'name' ? (
                  <p id="team-name-hint" role="alert" className="mt-1 text-xs text-rose-400">
                    {fieldError.message}
                  </p>
                ) : (
                  <p id="team-name-hint" className="mt-1 text-xs text-slate-400">
                    Displayed on your public Team page and passport.
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="team-email-input" className="block text-sm font-medium text-white">
                  Contact email <span className="text-rose-400">*</span>
                </label>
                <input
                  id="team-email-input"
                  name="email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  maxLength={320}
                  required
                  placeholder="team@example.com"
                  value={email}
                  onChange={(e) => {
                    const next = e.target.value
                    userEditedEmailRef.current = true
                    setEmail(next)
                    persistDraft({ email: next })
                    if (fieldError?.field === 'email') setFieldError(null)
                  }}
                  disabled={isBusy}
                  aria-invalid={fieldError?.field === 'email'}
                  aria-describedby="team-email-hint"
                  className={`mt-1.5 w-full min-h-[46px] rounded-xl border bg-slate-900/80 px-4 py-2.5 text-base text-white placeholder-slate-500 focus:outline-none focus:ring-2 disabled:opacity-60 ${
                    fieldError?.field === 'email'
                      ? 'border-rose-400/70 focus:border-rose-400 focus:ring-rose-400/30'
                      : 'border-white/15 focus:border-indigo-400 focus:ring-indigo-400/30'
                  }`}
                />
                {fieldError?.field === 'email' ? (
                  <p id="team-email-hint" role="alert" className="mt-1 text-xs text-rose-400">
                    {fieldError.message}
                  </p>
                ) : (
                  <p id="team-email-hint" className="mt-1 text-xs text-slate-400">
                    Kept private (never written on-chain). Used for sign-in, marketplace orders, and
                    renewal notices.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="team-description-input"
                  className="block text-sm font-medium text-white"
                >
                  Short bio <span className="text-slate-500 font-normal">(optional)</span>
                </label>
                <textarea
                  id="team-description-input"
                  name="description"
                  rows={2}
                  maxLength={1000}
                  placeholder="What is your team building for our multiplanetary future?"
                  value={description}
                  onChange={(e) => {
                    const next = e.target.value
                    setDescription(next)
                    persistDraft({ description: next })
                    if (fieldError?.field === 'description') setFieldError(null)
                  }}
                  disabled={isBusy}
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-slate-900/80 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-400/30 disabled:opacity-60"
                />
                {fieldError?.field === 'description' && (
                  <p role="alert" className="mt-1 text-xs text-rose-400">
                    {fieldError.message}
                  </p>
                )}
              </div>

              {/* Public / Private visibility toggle */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-900/50 px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-white">List in Network directory</p>
                  <p className="text-xs text-slate-400">
                    {view === 'public'
                      ? 'Visible in the MoonDAO Network directory.'
                      : 'Hidden from the public directory (you can change this later).'}
                  </p>
                </div>
                <button
                  id="team-visibility-toggle"
                  type="button"
                  role="switch"
                  aria-checked={view === 'public'}
                  disabled={isBusy}
                  onClick={() => {
                    const next: TeamVisibility = view === 'public' ? 'private' : 'public'
                    setView(next)
                    persistDraft({ view: next })
                  }}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    view === 'public' ? 'bg-indigo-500' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      view === 'public' ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Collapsible optional links */}
              <div className="rounded-xl border border-white/10 bg-slate-900/40">
                <button
                  type="button"
                  onClick={() => setShowLinks((prev) => !prev)}
                  aria-expanded={showLinks}
                  className="flex w-full items-center justify-between px-4 py-3 text-sm font-medium text-slate-300 hover:text-white transition-colors"
                >
                  <span>Website &amp; social links (optional)</span>
                  <ChevronDownIcon
                    className={`h-4 w-4 transition-transform ${showLinks ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>

                {showLinks && (
                  <div className="space-y-3 border-t border-white/[0.06] px-4 py-4">
                    <div>
                      <label
                        htmlFor="team-website-input"
                        className="block text-xs font-medium text-slate-300"
                      >
                        Website
                      </label>
                      <input
                        id="team-website-input"
                        name="website"
                        type="url"
                        placeholder="https://yourteam.space"
                        value={website}
                        onChange={(e) => {
                          const next = e.target.value
                          setWebsite(next)
                          persistDraft({ website: next })
                          if (fieldError?.field === 'website') setFieldError(null)
                        }}
                        disabled={isBusy}
                        className="mt-1 w-full rounded-lg border border-white/15 bg-slate-900/80 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-400/30 disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="team-twitter-input"
                        className="block text-xs font-medium text-slate-300"
                      >
                        X / Twitter
                      </label>
                      <input
                        id="team-twitter-input"
                        name="twitter"
                        type="text"
                        placeholder="@yourteam or https://x.com/yourteam"
                        value={twitter}
                        onChange={(e) => {
                          const next = e.target.value
                          setTwitter(next)
                          persistDraft({ twitter: next })
                          if (fieldError?.field === 'twitter') setFieldError(null)
                        }}
                        disabled={isBusy}
                        className="mt-1 w-full rounded-lg border border-white/15 bg-slate-900/80 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-400/30 disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="team-comms-input"
                        className="block text-xs font-medium text-slate-300"
                      >
                        Discord or community link
                      </label>
                      <input
                        id="team-comms-input"
                        name="communications"
                        type="url"
                        placeholder="https://discord.gg/yourteam"
                        value={communications}
                        onChange={(e) => {
                          const next = e.target.value
                          setCommunications(next)
                          persistDraft({ communications: next })
                          if (fieldError?.field === 'communications') setFieldError(null)
                        }}
                        disabled={isBusy}
                        className="mt-1 w-full rounded-lg border border-white/15 bg-slate-900/80 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-400/30 disabled:opacity-60"
                      />
                    </div>
                  </div>
                )}
              </div>

              {(authError || saveError) && (
                <p role="alert" className="text-sm text-rose-400">
                  {authError || saveError}
                </p>
              )}

              <button
                id="team-profile-continue-button"
                type="submit"
                disabled={isBusy}
                className="w-full min-h-[48px] rounded-xl gradient-2 px-6 py-3 text-sm font-semibold text-white transition-all duration-200 hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSavingProfile
                  ? 'Saving team profile...'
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
                    id="team-alt-login-button"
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
                <strong className="font-medium text-slate-200">Instant access</strong> — anyone can
                create a Team with no application or waitlist. Verify with email, Google, or a
                wallet.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-[11px] font-semibold text-indigo-300">
                2
              </span>
              <span>
                <strong className="font-medium text-slate-200">Passport &amp; Safe treasury</strong>{' '}
                — fund 12 months with card or ETH on Arbitrum. Renew manually; never auto-charged.
              </span>
            </li>
            <li className="flex gap-3">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-[11px] font-semibold text-indigo-300">
                3
              </span>
              <span>
                <strong className="font-medium text-slate-200">Customize your Team logo</strong> —
                your passport starts with the MoonDAO Team Flag and you can add your logo right
                after creation.
              </span>
            </li>
          </ol>
        </aside>
      </div>
    </div>
  )
}
