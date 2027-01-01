import { useEffect, useRef, useState } from 'react'
import { normalizeOtpCode } from '@/lib/onboarding/citizenProfile'
import flow from './Flow.module.css'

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

  // Tapping a filled box would put the next digit in the middle of the code.
  const focusEnd = () => {
    const input = inputRef.current
    if (!input) return
    input.focus()
    const end = input.value.length
    if (input.selectionStart === input.selectionEnd && input.selectionEnd !== end) {
      input.setSelectionRange(end, end)
    }
  }

  return (
    <div
      className={`${flow.code} ${invalid ? 'animate-flowShake motion-reduce:animate-none' : ''}`}
      data-state={verified ? 'verified' : invalid ? 'invalid' : undefined}
      onClick={focusEnd}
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
        onPaste={(e) => {
          // A whole code replaces the digits already there instead of landing behind them.
          const pasted = normalizeOtpCode(e.clipboardData.getData('text'))
          if (disabled || pasted.length !== LENGTH) return
          e.preventDefault()
          onChange(pasted)
          onComplete(pasted)
        }}
        onChange={(e) => {
          const next = normalizeOtpCode(e.target.value)
          onChange(next)
          if (next.length === LENGTH && next !== value) onComplete(next)
        }}
      />
      <div aria-hidden className={flow.boxes}>
        {Array.from({ length: LENGTH }, (_, i) => {
          const active = focused && !disabled && i === Math.min(value.length, LENGTH - 1)
          return (
            <div
              key={i}
              className={flow.box}
              data-active={active || undefined}
              data-filled={value[i] ? true : undefined}
            >
              {value[i] ?? (active ? <span className={flow.caret} /> : '')}
            </div>
          )
        })}
      </div>
    </div>
  )
}
