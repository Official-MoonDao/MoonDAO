import { CheckIcon } from '@heroicons/react/24/outline'
import { useLinkEmail, useLinkPhone, useLoginWithSms } from '@privy-io/react-auth'
import { FormEvent, useEffect, useId, useRef, useState } from 'react'
import { sameGuestCheckoutPhone, toGuestCheckoutPhone } from '@/lib/coinbase/guestCheckoutPhone'
import { OnrampOtpKind, OnrampOtpStep, privyOtpErrorMessage } from '@/lib/coinbase/onrampErrors'
import { OnrampVerification } from '@/lib/coinbase/useOnrampVerification'
import { inputClass, primaryButtonClass } from '../onramp/OnrampLayout'

const CODE_LENGTH = 6

/** A message written for the buyer, unlike the ones Privy throws. */
class FormMessage extends Error {}

function friendlyOtpError(
  error: unknown,
  kind: OnrampOtpKind,
  step: OnrampOtpStep,
  fallback: string
): string {
  if (error instanceof FormMessage) return error.message
  console.error('[OnrampVerificationCard]', error)
  return privyOtpErrorMessage(error, kind, fallback, step)
}

function OtpFields({
  id,
  kind,
  label,
  inputType,
  inputMode,
  autoComplete,
  name,
  placeholder,
  initialValue = '',
  sendLabel,
  testId,
  onSend,
  onVerify,
}: {
  id: string
  kind: OnrampOtpKind
  label: string
  inputType: 'tel' | 'email'
  inputMode: 'tel' | 'email'
  autoComplete: string
  name: string
  placeholder: string
  initialValue?: string
  sendLabel: string
  testId: string
  onSend: (value: string) => Promise<void>
  onVerify: (code: string) => Promise<void>
}) {
  const [value, setValue] = useState(initialValue)
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'details' | 'code'>('details')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const submittingRef = useRef(false)
  const errorId = useId()

  useEffect(() => {
    if (initialValue) setValue((current) => current || initialValue)
  }, [initialValue])

  const send = async (event: FormEvent) => {
    event.preventDefault()
    if (submittingRef.current) return
    submittingRef.current = true
    setSubmitting(true)
    setError(null)
    try {
      await onSend(value)
      setStep('code')
    } catch (err) {
      setError(
        friendlyOtpError(
          err,
          kind,
          'send',
          'We couldn’t send a code. Check it’s right and try again.'
        )
      )
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  const verify = async (entered: string) => {
    if (submittingRef.current) return
    if (!entered) {
      setError('Enter the code from your message.')
      return
    }
    submittingRef.current = true
    setSubmitting(true)
    setError(null)
    try {
      await onVerify(entered)
    } catch (err) {
      setError(
        friendlyOtpError(err, kind, 'verify', 'That code didn’t work. Check it, or send a new one.')
      )
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  const errorText = error && (
    <p id={errorId} role="alert" className="text-sm leading-5 text-red-300">
      {error}
    </p>
  )

  if (step === 'code') {
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void verify(code)
        }}
        className="space-y-2"
      >
        <label htmlFor={`${id}-code`} className="block text-sm text-neutral-300">
          Enter the code we sent to {value}
        </label>
        <input
          id={`${id}-code`}
          data-testid={`${testId}-code`}
          value={code}
          onChange={(event) => {
            const next = event.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH)
            setCode(next)
            if (next.length === CODE_LENGTH && next !== code) void verify(next)
          }}
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="6-digit code"
          aria-describedby={error ? errorId : undefined}
          aria-invalid={Boolean(error)}
          autoFocus
          className={inputClass}
        />
        {errorText}
        <button type="submit" disabled={submitting} className={primaryButtonClass}>
          {submitting ? 'Checking…' : 'Verify'}
        </button>
        <button
          type="button"
          className="min-h-[44px] w-full rounded text-sm font-medium text-neutral-300 underline underline-offset-2 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400"
          onClick={() => {
            setStep('details')
            setCode('')
            setError(null)
          }}
        >
          Send a new code
        </button>
      </form>
    )
  }

  return (
    <form onSubmit={send} className="space-y-2">
      <label htmlFor={id} className="block text-sm text-neutral-300">
        {label}
      </label>
      <input
        id={id}
        data-testid={testId}
        type={inputType}
        inputMode={inputMode}
        autoComplete={autoComplete}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        name={name}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={placeholder}
        aria-describedby={error ? errorId : undefined}
        aria-invalid={Boolean(error)}
        className={inputClass}
      />
      {errorText}
      <button type="submit" disabled={submitting || !value.trim()} className={primaryButtonClass}>
        {submitting ? 'Sending…' : sendLabel}
      </button>
    </form>
  )
}

export function OnrampVerificationCard({
  verification,
  payLabel,
}: {
  verification: OnrampVerification
  payLabel: string
}) {
  const phoneLink = useLinkPhone()
  const emailLink = useLinkEmail()
  // Re-verifying a number that is already linked cannot go through useLinkPhone
  // (it refuses). Privy's SMS login hook refreshes latestVerifiedAt instead,
  // which is what Coinbase's 60-day check reads.
  const phoneRefresh = useLoginWithSms()
  const phoneBlocked = !verification.hasPhone && verification.phoneVerificationStale

  const sendPhone = async (raw: string) => {
    const phone = toGuestCheckoutPhone(raw)
    if (!phone) {
      throw new FormMessage('Enter a US phone number, including area code.')
    }
    if (verification.phoneVerificationStale) {
      if (
        verification.linkedPhoneNumber &&
        !sameGuestCheckoutPhone(raw, verification.linkedPhoneNumber)
      ) {
        throw new FormMessage('Use the number already on your account.')
      }
      await phoneRefresh.sendCode({ phoneNumber: phone })
      return
    }
    await phoneLink.sendCode({ phoneNumber: phone })
  }

  const verifyPhone = async (code: string) => {
    if (verification.phoneVerificationStale) {
      await phoneRefresh.loginWithCode({ code })
      return
    }
    await phoneLink.linkWithCode({ code })
  }

  const sendEmail = async (raw: string) => {
    const email = raw.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new FormMessage('Enter a valid email address.')
    }
    await emailLink.sendCode({ email })
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-base font-semibold text-white">Verify your details</p>
        <p className="mt-1 text-sm leading-5 text-neutral-400">
          Coinbase needs a US phone number and an email before you can use {payLabel}. You only do
          this once every 60 days.
        </p>
      </div>

      {verification.hasPhone ? (
        <VerifiedDetail label="Phone" value={verification.phoneNumber} />
      ) : (
        <OtpFields
          id="onramp-phone"
          kind="phone"
          testId="onramp-phone-input"
          label={phoneBlocked ? 'Confirm your US phone number again' : 'US phone number'}
          inputType="tel"
          inputMode="tel"
          autoComplete="tel"
          name="tel"
          placeholder="(555) 555-5555"
          initialValue={phoneBlocked ? verification.linkedPhoneNumber || '' : ''}
          sendLabel="Text me a code"
          onSend={sendPhone}
          onVerify={verifyPhone}
        />
      )}

      {verification.hasEmail ? (
        <VerifiedDetail label="Email" value={verification.email} />
      ) : (
        verification.hasPhone && (
          <OtpFields
            id="onramp-email"
            kind="email"
            testId="onramp-email-input"
            label="Email"
            inputType="email"
            inputMode="email"
            autoComplete="email"
            name="email"
            placeholder="you@email.com"
            sendLabel="Email me a code"
            onSend={sendEmail}
            onVerify={async (code) => {
              await emailLink.linkWithCode({ code })
            }}
          />
        )
      )}
    </div>
  )
}

function VerifiedDetail({ label, value }: { label: string; value: string | null }) {
  return (
    <p className="flex items-center gap-2 text-sm text-neutral-300">
      <CheckIcon aria-hidden className="h-4 w-4 shrink-0 text-emerald-400" />
      <span className="min-w-0 truncate">
        {label} confirmed: {value}
      </span>
    </p>
  )
}
