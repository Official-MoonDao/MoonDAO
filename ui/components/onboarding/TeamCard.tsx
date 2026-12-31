import { PhotoIcon } from '@heroicons/react/20/solid'
import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { DEFAULT_TEAM_IMAGE_PATH } from '@/lib/onboarding/shared-utils'
import form from '@/components/layout/Form.module.css'
import Spinner from './flow/Spinner'
import styles from './Pass.module.css'

const NAME_MAX_LENGTH = 120
/** Longer than this, a name needs smaller type to stay a few lines. */
const LONG_NAME = 22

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
        month: 'short',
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

  return (
    <div data-testid="team-card" className={styles.pass}>
      <div className={styles.foil} aria-hidden />
      <div className={styles.earth} aria-hidden />
      <p className={styles.mark}>MoonDAO team</p>
      <div className={styles.row}>
        <div className={styles.photo}>
          {editable && onLogoChange ? (
            <div className={styles.frame}>
              <button
                type="button"
                id="team-logo-button"
                disabled={locked}
                aria-label={hasLogo ? 'Change your team logo' : 'Add your team logo (optional)'}
                aria-describedby={logoError ? 'team-logo-error' : undefined}
                onClick={() => fileRef.current?.click()}
                className={styles.pick}
              >
                {logo}
                {!locked && (
                  <span className={styles.tag}>
                    {isPreparingLogo ? <Spinner /> : <PhotoIcon aria-hidden />}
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
            </div>
          ) : (
            <span className={styles.picture}>{logo}</span>
          )}
        </div>
        <div className={styles.about}>
          {editable ? (
            <div>
              <label htmlFor="team-name-input">Team name</label>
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
                className={`${form.field} ${styles.field}`}
              />
              {nameError && (
                <p id="team-name-error" role="alert" className={form.error}>
                  {nameError}
                </p>
              )}
            </div>
          ) : (
            <p className={styles.name} data-long={name.length > LONG_NAME || undefined}>
              {name || 'Your team'}
            </p>
          )}
          <div className={styles.facts}>
            <p>
              <strong>Team</strong>
            </p>
            <p>{validLabel && `Until ${validLabel}`}</p>
          </div>
        </div>
      </div>
      {logoError && (
        <p id="team-logo-error" role="alert" className={`${form.error} ${styles.problem}`}>
          {logoError}
        </p>
      )}
    </div>
  )
}
