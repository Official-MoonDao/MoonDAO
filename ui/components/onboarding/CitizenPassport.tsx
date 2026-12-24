import { PencilIcon } from '@heroicons/react/20/solid'
import Image from 'next/image'
import { ReactNode, useEffect, useRef, useState } from 'react'

const MRZ_LENGTH = 34
const NAME_MAX_LENGTH = 80

/** The machine-readable line at the foot of a real passport. */
export function passportLine(name: string): string {
  const letters = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z]+/g, '<')
    .replace(/^<+|<+$/g, '')
  return `P<MOONDAO<<${letters}`.slice(0, MRZ_LENGTH).padEnd(MRZ_LENGTH, '<')
}

type CitizenPassportProps = {
  name: string
  /** Omit to show the finished passport instead of one being filled in. */
  onNameChange?: (name: string) => void
  onNameSubmit?: () => void
  nameError?: string | null
  locked?: boolean
  photo: ReactNode
  validUntil?: Date
  citizenNumber?: string | null
}

export default function CitizenPassport({
  name,
  onNameChange,
  onNameSubmit,
  nameError,
  locked = false,
  photo,
  validUntil,
  citizenNumber,
}: CitizenPassportProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  // The page is built ahead of time, so today's date has to wait for the browser.
  const [validLabel, setValidLabel] = useState('')
  const validTime = validUntil?.getTime()
  useEffect(() => {
    if (!validTime) return
    setValidLabel(
      new Date(validTime).toLocaleDateString('en-US', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    )
  }, [validTime])

  // With a mouse, the only empty field is ready to type in. On a phone this
  // would throw the keyboard over the passport.
  const editable = Boolean(onNameChange)
  useEffect(() => {
    const input = inputRef.current
    if (!editable || !input || input.value) return
    if (window.matchMedia?.('(pointer: fine)').matches) input.focus({ preventScroll: true })
  }, [editable])

  useEffect(() => {
    if (nameError) inputRef.current?.focus()
  }, [nameError])

  return (
    <div
      data-testid="citizen-passport"
      className="relative overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-[#1b2450] via-[#141a38] to-[#0d1022] shadow-[0_20px_60px_-20px_rgba(66,94,235,0.45)]"
    >
      <Image
        src="/assets/MoonDAO-Logo-White.svg"
        alt=""
        width={220}
        height={231}
        aria-hidden
        className="pointer-events-none absolute -right-14 -top-14 select-none opacity-[0.04]"
      />
      <div className="relative flex items-center justify-between px-4 pt-4">
        <p className="text-sm font-semibold text-white">MoonDAO passport</p>
        {citizenNumber && (
          <p className="text-sm tabular-nums text-slate-300">No. {citizenNumber}</p>
        )}
      </div>
      <div className="relative flex gap-4 px-4 pb-4 pt-3">
        <div className="w-[112px] shrink-0 sm:w-[128px]">{photo}</div>
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
          {onNameChange ? (
            <div>
              <label htmlFor="citizen-name-input" className="block text-[13px] text-slate-300">
                Your name
              </label>
              <div className="relative mt-1">
                <input
                  ref={inputRef}
                  id="citizen-name-input"
                  name="name"
                  type="text"
                  autoComplete="name"
                  autoCapitalize="words"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="done"
                  maxLength={NAME_MAX_LENGTH}
                  placeholder="Full name"
                  value={name}
                  readOnly={locked}
                  aria-invalid={nameError ? true : undefined}
                  aria-describedby={nameError ? 'citizen-name-error' : undefined}
                  onChange={(e) => onNameChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
                    e.currentTarget.blur()
                    onNameSubmit?.()
                  }}
                  className={`h-11 w-full rounded-lg border pr-9 text-base font-medium text-white placeholder:font-normal placeholder:text-slate-500 transition-all duration-200 focus:outline-none focus:ring-2 ${
                    locked ? 'bg-transparent pl-0' : 'bg-black/25 pl-3'
                  } ${
                    locked
                      ? 'border-transparent focus:ring-transparent'
                      : nameError
                      ? 'border-rose-400/70 focus:ring-rose-400/30'
                      : 'border-white/15 hover:border-white/30 focus:border-indigo-400 focus:ring-indigo-400/30'
                  }`}
                />
                {!locked && (
                  <PencilIcon
                    aria-hidden
                    className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  />
                )}
              </div>
              {nameError && (
                <p
                  id="citizen-name-error"
                  role="alert"
                  className="mt-1.5 text-[13px] text-rose-300"
                >
                  {nameError}
                </p>
              )}
            </div>
          ) : (
            <p
              className={`break-words text-xl font-semibold leading-snug ${
                name ? 'text-white' : 'text-white/40'
              }`}
            >
              {name || 'Your name'}
            </p>
          )}
          <div className="text-[13px] leading-snug text-slate-300">
            <p className="font-medium text-white">Citizen</p>
            <p className="min-h-[18px]">{validLabel && `Until ${validLabel}`}</p>
          </div>
        </div>
      </div>
      <p
        aria-hidden
        className="relative select-none overflow-hidden whitespace-nowrap border-t border-white/10 bg-black/25 px-4 py-2 font-mono text-[11px] tracking-[0.12em] text-slate-400"
      >
        {passportLine(name)}
      </p>
    </div>
  )
}
