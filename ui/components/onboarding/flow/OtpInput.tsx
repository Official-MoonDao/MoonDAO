import { useEffect, useRef, useState } from 'react'
import { normalizeOtpCode } from '@/lib/onboarding/citizenProfile'

const LENGTH = 6

type OtpInputProps = {
  value: string
  onChange: (code: string) => void
  /** Runs as soon as the sixth digit lands, whether typed, pasted or autofilled. */
  onComplete: (code: string) => void
  disabled?: boolean
  invalid?: boolean
  verified?: boolean
}

/**
 * Six boxes drawn over one real input. A single input is what lets iOS and
 * Android offer the code above the keyboard, and what makes paste and backspace
 * behave.
 */
export default function OtpInput({
  value,
  onChange,
  onComplete,
  disabled = false,
  invalid = false,
  verified = false,
}: OtpInputProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [focused, setFocused] = useState(false)

  useEffect(() => {
    if (!disabled) inputRef.current?.focus()
  }, [disabled])

  return (
    <div
      className={`relative ${invalid ? 'animate-flowShake motion-reduce:animate-none' : ''}`}
      onClick={() => inputRef.current?.focus()}
    >
      <input
        ref={inputRef}
        id="onboarding-otp-input"
        name="otp"
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="one-time-code"
        aria-label="6-digit code"
        aria-invalid={invalid || undefined}
        value={value}
        readOnly={disabled}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          const next = normalizeOtpCode(e.target.value)
          onChange(next)
          if (next.length === LENGTH && next !== value) onComplete(next)
        }}
        className="absolute inset-0 z-10 h-full w-full cursor-text bg-transparent text-base text-transparent caret-transparent opacity-0"
      />
      <div aria-hidden className="grid grid-cols-6 gap-2">
        {Array.from({ length: LENGTH }, (_, i) => {
          const active = focused && !disabled && i === Math.min(value.length, LENGTH - 1)
          const tone = verified
            ? 'border-emerald-400/70 bg-emerald-400/10'
            : invalid
            ? 'border-rose-400/70 bg-rose-400/[0.06]'
            : active
            ? 'border-indigo-400 bg-white/[0.06] ring-2 ring-indigo-400/30'
            : value[i]
            ? 'border-white/30 bg-white/[0.06]'
            : 'border-white/15 bg-white/[0.04]'
          return (
            <div
              key={i}
              className={`flex h-14 items-center justify-center rounded-xl border text-2xl font-semibold tabular-nums text-white transition-colors duration-150 ${tone}`}
            >
              {value[i] ?? (active ? <span className="h-6 w-px animate-pulse bg-white/80" /> : '')}
            </div>
          )
        })}
      </div>
    </div>
  )
}
