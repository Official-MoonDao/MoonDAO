import { PencilIcon, PhotoIcon } from '@heroicons/react/20/solid'
import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { DEFAULT_TEAM_IMAGE_PATH } from '@/lib/onboarding/shared-utils'
import Spinner from './flow/Spinner'

const NAME_MAX_LENGTH = 120

type TeamCardProps = {
  name: string
  /** Omit to show the finished team instead of one being filled in. */
  onNameChange?: (name: string) => void
  onNameSubmit?: () => void
  nameError?: string | null
  locked?: boolean
  logoUrl: string
  hasLogo: boolean
  onLogoChange?: (file: File) => void
  logoError?: string | null
  isPreparingLogo?: boolean
  validUntil?: Date
}

/** The team as it will appear: its logo, its name, and how long it runs. */
export default function TeamCard({
  name,
  onNameChange,
  onNameSubmit,
  nameError,
  locked = false,
  logoUrl,
  hasLogo,
  onLogoChange,
  logoError,
  isPreparingLogo = false,
  validUntil,
}: TeamCardProps) {
  const nameRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null)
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

  useEffect(() => {
    if (window.matchMedia?.('(pointer: fine)').matches) {
      nameRef.current?.focus({ preventScroll: true })
    }
  }, [])

  const editable = Boolean(onNameChange)
  const logo = (
    <Image
      src={brokenUrl === logoUrl ? DEFAULT_TEAM_IMAGE_PATH : logoUrl}
      alt={hasLogo ? `${name || 'Team'} logo` : 'MoonDAO team flag'}
      fill
      unoptimized
      sizes="128px"
      onError={() => setBrokenUrl(logoUrl)}
      className="object-cover"
    />
  )
  const frame =
    'relative block aspect-square w-full overflow-hidden rounded-xl bg-black/25 ring-1 ring-white/15'

  return (
    <div
      data-testid="team-card"
      className="relative overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-[#1b2450] via-[#141a38] to-[#0d1022] shadow-[0_20px_60px_-20px_rgba(66,94,235,0.45)]"
    >
      <Image
        src="/Original_White.png"
        alt=""
        width={220}
        height={220}
        aria-hidden
        className="pointer-events-none absolute -right-14 -top-14 select-none opacity-[0.05]"
      />
      <p className="relative px-4 pt-4 text-sm font-semibold text-white">MoonDAO team</p>
      <div className="relative flex gap-4 px-4 pb-4 pt-3">
        <div className="w-[112px] shrink-0 sm:w-[128px]">
          {editable && onLogoChange ? (
            <>
              <button
                type="button"
                id="team-logo-button"
                disabled={locked}
                aria-label={hasLogo ? 'Change your team logo' : 'Add your team logo (optional)'}
                aria-describedby={logoError ? 'team-logo-error' : undefined}
                onClick={() => fileRef.current?.click()}
                className={`${frame} group transition-shadow hover:ring-white/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400`}
              >
                {logo}
                {!locked && (
                  <span className="absolute inset-x-0 bottom-0 flex h-8 items-center justify-center gap-1.5 bg-black/70 text-[13px] font-medium text-white transition-colors group-hover:bg-black/85">
                    {isPreparingLogo ? (
                      <Spinner className="h-3.5 w-3.5" />
                    ) : (
                      <PhotoIcon className="h-3.5 w-3.5" aria-hidden />
                    )}
                    {hasLogo ? 'Change' : 'Add logo'}
                  </span>
                )}
              </button>
              <input
                ref={fileRef}
                id="team-logo-input"
                type="file"
                accept="image/*"
                tabIndex={-1}
                aria-hidden
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  // Lets the same file be picked again.
                  event.target.value = ''
                  if (file) onLogoChange(file)
                }}
              />
            </>
          ) : (
            <span className={frame}>{logo}</span>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
          {editable ? (
            <div>
              <label htmlFor="team-name-input" className="block text-[13px] text-slate-300">
                Team name
              </label>
              <div className="relative mt-1">
                <input
                  ref={nameRef}
                  id="team-name-input"
                  name="organization"
                  type="text"
                  autoComplete="organization"
                  autoCapitalize="words"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="done"
                  maxLength={NAME_MAX_LENGTH}
                  placeholder="Your team"
                  value={name}
                  readOnly={locked}
                  aria-invalid={nameError ? true : undefined}
                  aria-describedby={nameError ? 'team-name-error' : undefined}
                  onChange={(event) => onNameChange?.(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
                    event.preventDefault()
                    event.currentTarget.blur()
                    onNameSubmit?.()
                  }}
                  className={`h-11 w-full rounded-lg border bg-black/25 pl-3 pr-9 text-base font-medium text-white placeholder:font-normal placeholder:text-slate-500 transition-colors duration-150 focus:outline-none focus:ring-2 ${
                    nameError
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
                <p id="team-name-error" role="alert" className="mt-1.5 text-[13px] text-rose-300">
                  {nameError}
                </p>
              )}
            </div>
          ) : (
            <p className="line-clamp-3 break-words text-xl font-semibold leading-snug text-white">
              {name || 'Your team'}
            </p>
          )}
          <div className="text-[13px] leading-snug text-slate-300">
            <p className="font-medium text-white">Team</p>
            <p className="min-h-[18px]">{validLabel && `Until ${validLabel}`}</p>
          </div>
        </div>
      </div>
      {logoError && (
        <p
          id="team-logo-error"
          role="alert"
          className="relative px-4 pb-4 text-[13px] text-rose-300"
        >
          {logoError}
        </p>
      )}
    </div>
  )
}
