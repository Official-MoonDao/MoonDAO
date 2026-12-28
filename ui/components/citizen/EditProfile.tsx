import Link from 'next/link'
import { useRouter } from 'next/router'
import { ReactNode, useContext, useEffect, useMemo, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { isOffchainCitizen } from '@/lib/citizen/privateProfile/client'
import {
  BIO_MAX_LENGTH,
  type CitizenColumns,
  isProfileComplete,
  PROFILE_LINKS,
  profileChanges,
  ProfileErrors,
  ProfileField,
  profileFormFrom,
  ProfileForm,
} from '@/lib/citizen/profile'
import { updateErrorMessage, useUpdateCitizen } from '@/lib/citizen/useUpdateCitizen'
import { getIPFSGateway } from '@/lib/ipfs/gateway'
import { celebrate } from '@/lib/onboarding/celebrate'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'
import { getAttribute } from '@/lib/utils/nft'
import CitizenPassport from '@/components/onboarding/CitizenPassport'
import PhotoStudio from '@/components/onboarding/PhotoStudio'
import FlowButton from '@/components/onboarding/flow/FlowButton'
import FlowField from '@/components/onboarding/flow/FlowField'
import FlowHeading from '@/components/onboarding/flow/FlowHeading'
import StepTransition from '@/components/onboarding/flow/StepTransition'
import PrivateEditProfile from './PrivateEditProfile'
import ProfileLinks from './ProfileLinks'

const DEFAULT_PHOTO = '/assets/citizen-default.webp'
const FIELD_ORDER: ProfileField[] = ['name', 'description', 'location', ...PROFILE_LINKS]
const inputId = (field: ProfileField) =>
  field === 'description' ? 'citizen-bio-input' : `citizen-${field}-input`

type Result = { firstTime: boolean; indexed: boolean; firstName: string; profileHref: string }

type EditProfileProps = {
  /** Lets the page warn before someone closes it with unsaved work. */
  onUnsavedChange?: (unsaved: boolean) => void
}

/** Picks where the edits go: the public table, or private storage. */
export default function EditProfile(props: EditProfileProps) {
  const { citizen } = useContext(CitizenContext)
  return isOffchainCitizen(citizen) ? (
    <PrivateEditProfile {...props} />
  ) : (
    <PublicEditProfile {...props} />
  )
}

function PublicEditProfile({ onUnsavedChange }: EditProfileProps) {
  const { citizen } = useContext(CitizenContext)
  const { saveProfile, ready } = useUpdateCitizen()
  return (
    <EditProfileForm
      citizen={citizen}
      saveProfile={saveProfile}
      ready={ready}
      errorMessage={updateErrorMessage}
      onUnsavedChange={onUnsavedChange}
    />
  )
}

type EditProfileFormProps = EditProfileProps & {
  /** The profile being edited. */
  citizen: any
  saveProfile: (changes: CitizenColumns, photo?: File) => Promise<{ indexed: boolean }>
  ready: boolean
  errorMessage: (err: unknown) => string
  /** Set when the profile is stored privately. */
  privacy?: {
    isPublic: boolean
    onRemovePhoto?: () => Promise<void>
    /** Anything else that has to be filled in first. */
    children?: ReactNode
  }
}

export function EditProfileForm({
  citizen,
  saveProfile,
  ready,
  errorMessage,
  privacy,
  onUnsavedChange,
}: EditProfileFormProps) {
  const router = useRouter()
  const { subscriptionExpiresAt } = useContext(CitizenContext)

  // Edits sit on top of the saved profile, which can still refresh underneath.
  const saved = useMemo(() => profileFormFrom(citizen), [citizen])
  const [edits, setEdits] = useState<Partial<ProfileForm>>({})
  const [photo, setPhoto] = useState<File>()
  const [errors, setErrors] = useState<ProfileErrors>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [introducing] = useState(() => !isProfileComplete(citizen))

  const form: ProfileForm = { ...saved, ...edits }
  const unsaved = Boolean(photo) || FIELD_ORDER.some((field) => form[field].trim() !== saved[field])

  useEffect(() => {
    onUnsavedChange?.(unsaved && !result)
  }, [onUnsavedChange, unsaved, result])

  const tokenId = citizen.metadata.id
  const image: string = citizen.metadata.image || ''
  const validUntil = useMemo(
    () => (subscriptionExpiresAt ? new Date(subscriptionExpiresAt * 1000) : undefined),
    [subscriptionExpiresAt]
  )

  const setField = (field: ProfileField, value: string) => {
    setEdits((prev) => ({ ...prev, [field]: value }))
    setSaveError(null)
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }))
  }

  const save = async () => {
    if (saving) return
    const { changes, errors: found } = profileChanges(saved, form)
    setErrors(found)
    const firstError = FIELD_ORDER.find((field) => found[field])
    if (firstError) {
      requestAnimationFrame(() => document.getElementById(inputId(firstError))?.focus())
      return
    }
    // Deleting a profile clears this, which hides it. Filling it in brings it back.
    if (!privacy && !getAttribute(citizen.metadata.attributes, 'view')?.value)
      changes.view = 'public'

    setSaving(true)
    setSaveError(null)
    try {
      const { indexed } = await saveProfile(changes, photo)
      const name = form.name.trim()
      const nowComplete =
        Boolean(form.description.trim()) &&
        [form.location, form.discord, form.twitter, form.website].some((value) => value.trim())
      const firstTime = introducing && nowComplete
      setResult({
        firstTime,
        indexed,
        firstName: name.split(' ')[0],
        // A private name can be hidden at any time, so it stays out of the address.
        profileHref: `/citizen/${privacy ? tokenId : generatePrettyLinkWithId(name, tokenId)}`,
      })
      window.scrollTo({ top: 0, behavior: 'smooth' })
      if (firstTime) celebrate()
    } catch (err) {
      console.error('Profile update failed:', err)
      setSaveError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const [removing, setRemoving] = useState(false)
  const removePhoto = async () => {
    if (removing || !privacy?.onRemovePhoto) return
    setRemoving(true)
    setSaveError(null)
    try {
      await privacy.onRemovePhoto()
    } catch (err) {
      setSaveError(errorMessage(err))
    } finally {
      setRemoving(false)
    }
  }

  const bioLimit = Math.max(BIO_MAX_LENGTH, saved.description.length)
  const bioLeft = bioLimit - form.description.length
  const locked = saving || Boolean(result)
  const toProfile = () => void router.push(result?.profileHref ?? '/dashboard')
  const toDashboard = () => void router.push('/dashboard')

  return (
    <form
      noValidate
      data-testid="edit-profile"
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      {result ? (
        <FlowHeading title={result.firstTime ? `Nice to meet you, ${result.firstName}` : 'Saved'}>
          {privacy && !privacy.isPublic
            ? 'Only you can see your profile.'
            : result.indexed
            ? 'Your profile is live.'
            : 'It can take a few minutes to show up everywhere.'}
        </FlowHeading>
      ) : introducing ? (
        <FlowHeading title="Introduce yourself">
          A line about you and where you’re based is plenty. Only your name is required.
        </FlowHeading>
      ) : (
        <FlowHeading title="Edit your profile" />
      )}

      <PhotoStudio
        photo={photo}
        onPhotoChange={(next) => {
          setPhoto(next)
          setSaveError(null)
        }}
        fallbackUrl={image ? getIPFSGateway(image) : DEFAULT_PHOTO}
        emptyLabel={image ? 'Change photo' : 'Add photo'}
        size="card"
        disabled={locked}
        hadExistingProfile
      >
        {({ frame, controls }) => (
          <>
            <CitizenPassport
              name={form.name}
              onNameChange={result ? undefined : (name) => setField('name', name)}
              nameError={errors.name}
              locked={locked}
              validUntil={validUntil}
              citizenNumber={String(tokenId)}
              photo={frame}
            />
            {!locked && controls && <div className="pt-3">{controls}</div>}
            {!locked && !photo && image && privacy?.onRemovePhoto && (
              <div className="pt-2 text-center">
                <FlowButton
                  variant="quiet"
                  id="remove-photo-button"
                  pending={removing}
                  pendingLabel="Removing"
                  onClick={() => void removePhoto()}
                >
                  Remove photo
                </FlowButton>
              </div>
            )}
          </>
        )}
      </PhotoStudio>

      <div className="pt-6">
        <StepTransition stepKey={result ? 'saved' : 'form'}>
          {result ? (
            <div data-testid="profile-saved" className="space-y-3">
              <FlowButton onClick={result.firstTime ? toDashboard : toProfile}>
                {result.firstTime ? 'Go to your dashboard' : 'See your profile'}
              </FlowButton>
              <FlowButton variant="secondary" onClick={result.firstTime ? toProfile : toDashboard}>
                {result.firstTime ? 'See your profile' : 'Go to your dashboard'}
              </FlowButton>
            </div>
          ) : (
            <div className="space-y-5">
              {privacy?.children}
              <div>
                <label
                  htmlFor="citizen-bio-input"
                  className="mb-1.5 block text-sm font-medium text-slate-200"
                >
                  About you
                </label>
                <textarea
                  id="citizen-bio-input"
                  rows={3}
                  maxLength={bioLimit}
                  placeholder="What you do, and what brought you to MoonDAO"
                  value={form.description}
                  disabled={locked}
                  aria-invalid={errors.description ? true : undefined}
                  aria-describedby="citizen-bio-note"
                  onChange={(event) => setField('description', event.target.value)}
                  className="block w-full resize-none rounded-xl border border-white/15 bg-white/[0.04] px-4 py-3 text-base text-white placeholder:text-slate-500 transition-colors duration-150 hover:border-white/25 focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-400/30 disabled:opacity-60"
                />
                <p
                  id="citizen-bio-note"
                  role={errors.description ? 'alert' : undefined}
                  className={`text-[13px] ${
                    errors.description ? 'mt-1.5 text-rose-300' : 'text-right text-slate-400'
                  }`}
                >
                  {errors.description ||
                    (bioLeft <= 80 && <span className="mt-1.5 block">{bioLeft} left</span>)}
                </p>
              </div>
              <FlowField
                id="citizen-location-input"
                label="Where you’re based"
                placeholder="City or country"
                hint={privacy ? undefined : 'Puts you on the member map.'}
                autoComplete="off"
                maxLength={120}
                value={form.location}
                error={errors.location}
                disabled={locked}
                onChange={(event) => setField('location', event.target.value)}
              />
              <ProfileLinks form={form} errors={errors} disabled={locked} onChange={setField} />
              <div>
                <FlowButton
                  id="save-profile-button"
                  type="submit"
                  pending={saving}
                  pendingLabel="Saving"
                  disabled={!unsaved || !ready}
                >
                  Save
                </FlowButton>
                {saveError && (
                  <p role="alert" className="mt-3 text-center text-sm text-rose-300">
                    {saveError}
                  </p>
                )}
                <p className="mt-4 text-center text-xs leading-relaxed text-slate-400">
                  {!privacy
                    ? 'Your profile is public, and past versions stay on the blockchain.'
                    : privacy.isPublic
                    ? 'Your profile is public. It is stored privately, not on the blockchain.'
                    : 'Only you can see your profile. It is stored privately, not on the blockchain.'}
                </p>
                <p className="mt-1 text-center text-xs leading-relaxed text-slate-400">
                  Looking for your email or privacy?{' '}
                  <Link
                    href="/citizen/settings"
                    className="text-slate-300 underline decoration-white/25 underline-offset-2 hover:text-white"
                  >
                    Open settings
                  </Link>
                </p>
              </div>
            </div>
          )}
        </StepTransition>
      </div>
    </form>
  )
}
