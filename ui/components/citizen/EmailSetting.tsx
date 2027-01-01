import { FormEvent, useContext, useEffect, useRef, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { isNativeContactId } from '@/lib/citizen/contactId'
import {
  UnconfirmedUpdateError,
  updateErrorMessage,
  useUpdateCitizen,
} from '@/lib/citizen/useUpdateCitizen'
import { isValidEmail } from '@/lib/marketplace/vendorEmail'
import {
  submitNativeCitizenProfile,
  updateNativeCitizenEmail,
} from '@/lib/onboarding/citizenProfile'
import deleteResponse from '@/lib/typeform/deleteResponse'
import fetchEmail from '@/lib/typeform/fetchEmail'
import { getAttribute } from '@/lib/utils/nft'
import flow from '@/components/onboarding/flow/Flow.module.css'
import FlowButton from '@/components/onboarding/flow/FlowButton'
import FlowField from '@/components/onboarding/flow/FlowField'
import SettingCard from './SettingCard'
import styles from './Settings.module.css'

const LEGACY_FORM_ID = process.env.NEXT_PUBLIC_TYPEFORM_CITIZEN_FORM_ID as string

export default function EmailSetting() {
  const { citizen } = useContext(CitizenContext)
  const { updateColumns, ready } = useUpdateCitizen()
  const contactId: string = getAttribute(citizen.metadata.attributes, 'formId')?.value ?? ''

  // Undefined while loading, null when it could not be read.
  const [email, setEmail] = useState<string | null | undefined>(contactId ? undefined : '')
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  // An address saved here is already known, so its new contact id needs no lookup.
  const knownContactId = useRef('')

  useEffect(() => {
    if (!contactId || knownContactId.current === contactId) return
    let cancelled = false
    setEmail(undefined)
    fetchEmail(LEGACY_FORM_ID, contactId)
      .then((found) => !cancelled && setEmail(found || null))
      .catch(() => !cancelled && setEmail(null))
    return () => {
      cancelled = true
    }
  }, [contactId])

  useEffect(() => {
    if (editing) inputRef.current?.focus()
  }, [editing])

  const save = async (event: FormEvent) => {
    event.preventDefault()
    const next = draft.trim().toLowerCase()
    if (!isValidEmail(next)) {
      setFieldError('Enter a valid email address.')
      inputRef.current?.focus()
      return
    }
    if (next === email) {
      setEditing(false)
      return
    }
    setSaving(true)
    setError(null)
    // Deleting a profile leaves it without a name, which a contact needs.
    const name = citizen.metadata.name || 'Citizen'
    try {
      if (isNativeContactId(contactId)) {
        await updateNativeCitizenEmail({ contactId, name, email: next })
      } else {
        await moveToNewContact(name, next)
      }
      setEmail(next)
      setSaved(true)
      setEditing(false)
    } catch (err) {
      console.error('Email update failed:', err)
      setError(updateErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  /** Citizens from before our own sign-up point at a Typeform response, which cannot be edited. */
  const moveToNewContact = async (name: string, next: string) => {
    const contact = await submitNativeCitizenProfile({ name, email: next })
    knownContactId.current = contact.contactId
    try {
      await updateColumns({ formId: contact.contactId })
    } catch (err) {
      if (!(err instanceof UnconfirmedUpdateError)) {
        void deleteResponse(LEGACY_FORM_ID, contact.contactId)
      }
      throw err
    }
    if (contactId) void deleteResponse(LEGACY_FORM_ID, contactId)
  }

  return (
    <SettingCard
      testId="email-setting"
      title="Email"
      detail={
        email === undefined ? (
          <span className={`${flow.placeholder} animate-pulse motion-reduce:animate-none`} />
        ) : (
          <span role="status">
            {email === null
              ? 'We couldn’t load your email. Reload the page to try again.'
              : email || 'No email yet'}
            {saved && !editing && <span className={styles.saved}> · Saved</span>}
          </span>
        )
      }
      action={
        !editing && (
          <FlowButton
            variant="small"
            disabled={email === undefined}
            aria-label="Change email"
            onClick={() => {
              setDraft(email ?? '')
              setFieldError(null)
              setError(null)
              setEditing(true)
            }}
          >
            {email === '' ? 'Add' : 'Change'}
          </FlowButton>
        )
      }
      error={error}
    >
      {editing && (
        <form noValidate onSubmit={save} className={flow.stack}>
          <FlowField
            ref={inputRef}
            id="settings-email-input"
            label="New email"
            hideLabel
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            maxLength={320}
            placeholder="you@example.com"
            hint="For renewal reminders and marketplace orders. It stays private and doesn’t change how you sign in."
            value={draft}
            disabled={saving}
            error={fieldError}
            onChange={(event) => {
              setFieldError(null)
              setDraft(event.target.value)
            }}
          />
          <div className="flex items-center gap-5">
            <FlowButton
              type="submit"
              pending={saving}
              pendingLabel="Saving"
              disabled={!ready && !isNativeContactId(contactId)}
            >
              Save email
            </FlowButton>
            <FlowButton variant="quiet" disabled={saving} onClick={() => setEditing(false)}>
              Cancel
            </FlowButton>
          </div>
        </form>
      )}
    </SettingCard>
  )
}
