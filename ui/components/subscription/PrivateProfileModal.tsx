import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { useActiveAccount } from 'thirdweb/react'
import {
  downloadOwnProfile,
  eraseOwnProfile,
  readOwnProfile,
  refreshOwnProfile,
  removeOwnPhoto,
  saveOwnPhoto,
  updateOwnProfile,
  type OwnProfileState,
} from '@/lib/citizen/privateProfile/client'
import type { PrivateProfileInput } from '@/lib/citizen/privateProfile/shared'
import Input from '../layout/Input'
import Modal from '../layout/Modal'
import { ImageGenerator } from '../onboarding/CitizenImageGenerator'
import { PrivateSignupChoices } from '../onboarding/PrivateSignupChoices'

const BLANK: PrivateProfileInput = {
  name: '',
  bio: '',
  city: '',
  discord: '',
  twitter: '',
  instagram: '',
  linkedin: '',
  website: '',
  email: '',
  isPublic: false,
  newsletter: false,
}

const TEXT_FIELDS = [
  ['name', 'Name *', 'Enter your name', 120],
  ['email', 'Email *', 'Only MoonDAO sees this', 320],
  ['bio', 'Bio', 'Enter your bio', 1024],
  ['city', 'Location', 'City, Country', 120],
  ['discord', 'Discord', 'Enter your Discord username', 64],
  ['twitter', 'X/Twitter', '@handle or link', 200],
  ['instagram', 'Instagram', 'Enter your Instagram link', 200],
  ['linkedin', 'LinkedIn', 'Enter your LinkedIn link', 200],
  ['website', 'Website', 'Enter your website link', 300],
] as const

/** Edit screen for profiles stored privately. No wallet signature is needed. */
export default function PrivateProfileModal({ setEnabled }: { setEnabled: (v: boolean) => void }) {
  const address = useActiveAccount()?.address
  const router = useRouter()
  const [own, setOwn] = useState<OwnProfileState | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [form, setForm] = useState<PrivateProfileInput>(BLANK)
  const [inputImage, setInputImage] = useState<File>()
  const [croppedImage, setCroppedImage] = useState<File>()
  const [busy, setBusy] = useState<'save' | 'photo' | 'download' | 'erase' | null>(null)
  const [confirmErase, setConfirmErase] = useState(false)

  useEffect(() => {
    readOwnProfile()
      .then((state) => {
        setOwn(state)
        if (state.state !== 'active') return
        const { tokenId, image, createdAt, updatedAt, ...fields } = state.profile
        setForm(fields)
      })
      .catch((err) => setLoadError(err?.message || 'Could not load your profile.'))
  }, [])

  const run = async (name: NonNullable<typeof busy>, task: () => Promise<void>) => {
    setBusy(name)
    try {
      await task()
    } catch (err: any) {
      toast.error(err?.message || 'Something went wrong. Please try again.')
    } finally {
      setBusy(null)
    }
  }

  const finish = async (message: string) => {
    await refreshOwnProfile(address)
    toast.success(message)
    setEnabled(false)
    // Public changes reach the rest of the site within a couple of minutes.
    router.replace(router.asPath, undefined, { scroll: false })
  }

  const save = () =>
    run('save', async () => {
      await updateOwnProfile(form)
      if (croppedImage) await saveOwnPhoto(croppedImage)
      await finish('Profile saved')
    })

  const removePhoto = () =>
    run('photo', async () => {
      await removeOwnPhoto()
      await refreshOwnProfile(address)
      setOwn((prev) =>
        prev?.state === 'active' ? { ...prev, profile: { ...prev.profile, image: '' } } : prev
      )
      toast.success('Photo removed')
    })

  const download = () =>
    run('download', async () => {
      const data = await downloadOwnProfile()
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
      )
      const link = document.createElement('a')
      link.href = url
      link.download = 'moondao-profile.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    })

  const erase = () =>
    run('erase', async () => {
      await eraseOwnProfile()
      await finish('Your profile was deleted')
    })

  const active = own?.state === 'active' ? own.profile : null
  const secondary =
    'rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-white/10 disabled:opacity-50'

  return (
    <Modal
      id="private-profile-modal-backdrop"
      setEnabled={setEnabled}
      title="Edit Profile"
      size="3xl"
    >
      {loadError ? (
        <p role="alert" className="text-sm text-amber-200">
          {loadError}
        </p>
      ) : !own ? (
        <p className="text-sm text-slate-400">Loading your profile…</p>
      ) : own.state === 'none' ? (
        <p className="text-sm text-slate-400">
          We couldn&apos;t find a profile for this account. Please sign in with the wallet that
          holds your citizenship.
        </p>
      ) : (
        <div className="flex w-full flex-col gap-8">
          <p className="text-sm leading-relaxed text-slate-400">
            Your profile is stored privately, and you can delete it anytime.
          </p>

          <div>
            <h2 className="mb-4 text-lg font-semibold text-white">Profile Picture</h2>
            {active?.image && !inputImage && (
              <div className="mb-4 flex items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={active.image}
                  alt="Your current photo"
                  className="h-20 w-20 rounded-xl object-cover"
                />
                <button
                  type="button"
                  className={secondary}
                  disabled={busy !== null}
                  onClick={removePhoto}
                >
                  {busy === 'photo' ? 'Removing…' : 'Remove photo'}
                </button>
              </div>
            )}
            <ImageGenerator
              image={croppedImage}
              setImage={setCroppedImage}
              inputImage={inputImage}
              setInputImage={setInputImage}
              onCrop={setCroppedImage}
              photoOnly
            />
          </div>

          <div className="flex w-full flex-col gap-2">
            {TEXT_FIELDS.map(([key, label, placeholder, maxLength]) => (
              <Input
                key={key}
                id={`private-profile-${key}`}
                label={label}
                value={form[key]}
                onChange={(e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))}
                placeholder={placeholder}
                maxLength={maxLength}
                formatNumbers={false}
              />
            ))}
          </div>

          <PrivateSignupChoices
            isPublic={form.isPublic}
            onPublicChange={(isPublic) => setForm((prev) => ({ ...prev, isPublic }))}
            newsletter={form.newsletter}
            onNewsletterChange={(newsletter) => setForm((prev) => ({ ...prev, newsletter }))}
          />

          <button
            type="button"
            id="private-profile-save"
            onClick={save}
            disabled={busy !== null || !form.name.trim() || !form.email.trim()}
            className="w-full rounded-xl bg-blue-600 px-6 py-3 font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy === 'save' ? 'Saving…' : 'Save Profile'}
          </button>

          {active && (
            <div className="flex flex-col gap-4 border-t border-white/10 pt-6">
              <h3 className="text-sm font-semibold text-white">Your data</h3>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  className={secondary}
                  disabled={busy !== null}
                  onClick={download}
                >
                  {busy === 'download' ? 'Preparing…' : 'Download my data'}
                </button>
                {!confirmErase && (
                  <button
                    type="button"
                    id="private-profile-delete"
                    className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm font-medium text-red-300 hover:bg-red-500/20"
                    onClick={() => setConfirmErase(true)}
                  >
                    Delete my profile
                  </button>
                )}
              </div>
              {confirmErase && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-5">
                  <p className="mb-4 text-sm leading-relaxed text-white/80">
                    This permanently deletes your name, email, photo, and profile details. You stay
                    a Citizen, and your wallet address, NFT, and payment stay on the blockchain.
                  </p>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      className={secondary}
                      disabled={busy !== null}
                      onClick={() => setConfirmErase(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      id="private-profile-delete-confirm"
                      className="rounded-xl bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                      disabled={busy !== null}
                      onClick={erase}
                    >
                      {busy === 'erase' ? 'Deleting…' : 'Delete permanently'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}
