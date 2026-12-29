import { useContext, useMemo, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import {
  type OwnProfileState,
  removeOwnPhoto,
  saveOwnPhoto,
  updateOwnProfile,
  withOwnProfile,
} from '@/lib/citizen/privateProfile/client'
import type { PrivateProfileInput } from '@/lib/citizen/privateProfile/shared'
import type { CitizenColumns } from '@/lib/citizen/profile'
import { isValidEmail } from '@/lib/marketplace/vendorEmail'
import { prefillFromPrivyUser } from '@/lib/onboarding/accountPrefill'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import FlowField from '@/components/onboarding/flow/FlowField'
import { EditProfileForm } from './EditProfile'
import PrivateProfileGate from './PrivateProfileGate'

/** The form speaks in table columns; private storage has its own names for two of them. */
export function toPrivateChanges(columns: CitizenColumns): Partial<PrivateProfileInput> {
  const { description, location, image, view, formId, ...same } = columns
  return {
    ...same,
    ...(description === undefined ? {} : { bio: description }),
    ...(location === undefined ? {} : { city: location }),
  }
}

const errorMessage = (err: unknown) =>
  err instanceof Error && err.message ? err.message : 'That didn’t save. Try again.'

type PrivateEditProfileProps = { onUnsavedChange?: (unsaved: boolean) => void }

export default function PrivateEditProfile(props: PrivateEditProfileProps) {
  return (
    <PrivateProfileGate>
      {(own, refresh) => <PrivateForm {...props} own={own} refresh={refresh} />}
    </PrivateProfileGate>
  )
}

function PrivateForm({
  own,
  refresh,
  onUnsavedChange,
}: PrivateEditProfileProps & { own: OwnProfileState; refresh: () => Promise<unknown> }) {
  const { citizen } = useContext(CitizenContext)
  const { user } = usePrivyAccount()
  const profile = own.state === 'active' ? own.profile : null
  // Kept from the start, so the email field stays while the first save settles.
  const [startsOver] = useState(!profile)
  const [email, setEmail] = useState(() => prefillFromPrivyUser(user).email)
  const [emailError, setEmailError] = useState<string | null>(null)

  const editable = useMemo(() => {
    if (profile) {
      const shown = withOwnProfile(citizen, profile)
      // Without a photo of their own there is nothing to remove or to change.
      return { ...shown, metadata: { ...shown.metadata, image: profile.image } }
    }
    // Nothing is stored, so "Citizen #271" must not be offered as their name.
    return { ...citizen, metadata: { ...citizen.metadata, name: '', image: '' } }
  }, [citizen, profile])

  const saveProfile = async (columns: CitizenColumns, photo?: File) => {
    const changes = toPrivateChanges(columns)
    if (!profile) {
      const address = email.trim().toLowerCase()
      if (!isValidEmail(address)) {
        setEmailError('Enter a valid email address.')
        document.getElementById('private-email-input')?.focus()
        throw new Error('Add your email to continue.')
      }
      changes.email = address
    }
    await updateOwnProfile(changes)
    if (photo) await saveOwnPhoto(photo)
    await refresh()
    return { indexed: true }
  }

  return (
    <EditProfileForm
      citizen={editable}
      saveProfile={saveProfile}
      ready
      errorMessage={errorMessage}
      onUnsavedChange={onUnsavedChange}
      privacy={{
        isPublic: Boolean(profile?.isPublic),
        onRemovePhoto: async () => {
          await removeOwnPhoto()
          await refresh()
        },
        children: startsOver && !profile && (
          <FlowField
            id="private-email-input"
            label="Email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={320}
            placeholder="you@example.com"
            hint="Only MoonDAO sees this. We remind you before your year ends."
            value={email}
            error={emailError}
            onChange={(event) => {
              setEmailError(null)
              setEmail(event.target.value)
            }}
          />
        ),
      }}
    />
  )
}
