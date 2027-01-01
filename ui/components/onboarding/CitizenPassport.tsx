import { ReactNode, useEffect, useRef, useState } from 'react'
import { passportLine } from '@/lib/onboarding/passportLine'
import form from '@/components/layout/Form.module.css'
import styles from './Pass.module.css'

const NAME_MAX_LENGTH = 80
/** Longer than this, a name needs smaller type to stay a few lines. */
const LONG_NAME = 22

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
        month: 'short',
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
    <div data-testid="citizen-passport" className={styles.pass}>
      <div className={styles.foil} aria-hidden />
      <div className={styles.earth} aria-hidden />
      <p className={styles.mark}>MoonDAO passport</p>
      <div className={styles.row}>
        <div className={styles.photo}>{photo}</div>
        <div className={styles.about}>
          {onNameChange ? (
            <div>
              <label htmlFor="citizen-name-input">Your name</label>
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
                className={`${form.field} ${styles.field}`}
              />
              {nameError && (
                <p id="citizen-name-error" role="alert" className={form.error}>
                  {nameError}
                </p>
              )}
            </div>
          ) : (
            <p
              className={styles.name}
              data-long={name.length > LONG_NAME || undefined}
              data-empty={!name || undefined}
            >
              {name || 'Your name'}
            </p>
          )}
          <div className={styles.facts}>
            <p>
              <strong>Citizen</strong>
              {citizenNumber && ` No. ${citizenNumber}`}
            </p>
            <p>{validLabel && `Until ${validLabel}`}</p>
          </div>
        </div>
      </div>
      {/* Not on the sign-in step, where it would push the way in further down a phone. */}
      {(editable || citizenNumber) && (
        <p aria-hidden className={styles.line}>
          {passportLine(name)}
        </p>
      )}
    </div>
  )
}
