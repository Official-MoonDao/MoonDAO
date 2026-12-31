import { FormEvent, useEffect, useRef, useState } from 'react'
import {
  downloadOwnProfile,
  eraseOwnProfile,
  type OwnProfileChange,
  updateOwnProfile,
} from '@/lib/citizen/privateProfile/client'
import type { OwnPrivateProfile, PrivateProfileInput } from '@/lib/citizen/privateProfile/shared'
import { isValidEmail } from '@/lib/marketplace/vendorEmail'
import FlowButton from '@/components/onboarding/flow/FlowButton'
import FlowField from '@/components/onboarding/flow/FlowField'
import PrivateProfileGate from './PrivateProfileGate'
import SettingCard from './SettingCard'
import SettingSwitch from './SettingSwitch'

const errorMessage = (err: unknown) =>
  err instanceof Error && err.message ? err.message : 'Something went wrong. Try again.'

type Busy = 'email' | 'isPublic' | 'newsletter' | 'download' | 'erase'

/** Settings for a profile that is stored privately. Nothing here needs a transaction. */
export default function PrivateSettings() {
  // Kept up here, because erasing swaps the settings below for a short note.
  const [leftover, setLeftover] = useState<string | null>(null)
  return (
    <PrivateProfileGate>
      {(own, refresh) => (
        <div className="space-y-3">
          {own.state === 'active' ? (
            <ActiveSettings profile={own.profile} refresh={refresh} onLeftover={setLeftover} />
          ) : (
            <p
              data-testid="private-profile-empty"
              className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-[13px] leading-relaxed text-slate-300"
            >
              We don’t store a profile for you. This doesn’t change your citizenship.
            </p>
          )}
          {leftover && (
            <p
              role="status"
              data-testid="unsubscribe-by-link"
              className="rounded-2xl border border-amber-400/25 bg-amber-500/10 px-4 py-3 text-[13px] leading-relaxed text-amber-200"
            >
              We can’t confirm that {leftover} is yours, so we didn’t unsubscribe it. If newsletters
              still arrive there, use the unsubscribe link in any of them.
            </p>
          )}
        </div>
      )}
    </PrivateProfileGate>
  )
}

type ActiveSettingsProps = {
  profile: OwnPrivateProfile
  refresh: () => Promise<unknown>
  /** An address that may still get the newsletter. */
  onLeftover: (email: string | null) => void
}

function ActiveSettings({ profile, refresh, onLeftover }: ActiveSettingsProps) {
  const [busy, setBusy] = useState<Busy | null>(null)
  const [failed, setFailed] = useState<{ in: Busy; message: string } | null>(null)
  const [draft, setDraft] = useState<string | null>(null)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const keepRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (confirming) keepRef.current?.focus()
  }, [confirming])

  const errorIn = (name: Busy) => (failed?.in === name ? failed.message : null)

  const run = async (name: Busy, task: () => Promise<void>) => {
    if (busy) return
    setBusy(name)
    setFailed(null)
    try {
      await task()
    } catch (err) {
      setFailed({ in: name, message: errorMessage(err) })
    } finally {
      setBusy(null)
    }
  }

  const apply = async (change: Promise<OwnProfileChange>) => {
    const { unsubscribeByLink } = await change
    onLeftover(unsubscribeByLink ? profile.email : null)
    await refresh()
  }
  const save = (name: Busy, changes: Partial<PrivateProfileInput>) =>
    run(name, () => apply(updateOwnProfile(changes)))

  const saveEmail = (event: FormEvent) => {
    event.preventDefault()
    const email = (draft ?? '').trim().toLowerCase()
    if (!isValidEmail(email)) return setEmailError('Enter a valid email address.')
    if (email === profile.email) return setDraft(null)
    void run('email', async () => {
      await apply(updateOwnProfile({ email }))
      setDraft(null)
    })
  }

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

  return (
    <>
      <SettingCard
        testId="private-email-setting"
        title="Email"
        detail={profile.email}
        error={errorIn('email')}
        action={
          draft === null && (
            <FlowButton
              variant="quiet"
              aria-label="Change email"
              onClick={() => {
                setEmailError(null)
                setDraft(profile.email)
              }}
            >
              Change
            </FlowButton>
          )
        }
      >
        {draft !== null && (
          <form noValidate onSubmit={saveEmail} className="space-y-3">
            <FlowField
              id="private-settings-email-input"
              label="New email"
              hideLabel
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={320}
              hint="Only MoonDAO sees this. It doesn’t change how you sign in."
              value={draft}
              disabled={busy === 'email'}
              error={emailError}
              onChange={(event) => {
                setEmailError(null)
                setDraft(event.target.value)
              }}
            />
            <div className="flex items-center gap-2">
              <FlowButton type="submit" pending={busy === 'email'} pendingLabel="Saving">
                Save email
              </FlowButton>
              <FlowButton
                variant="quiet"
                disabled={busy === 'email'}
                onClick={() => setDraft(null)}
              >
                Cancel
              </FlowButton>
            </div>
          </form>
        )}
      </SettingCard>

      <SettingCard
        testId="private-visibility-setting"
        title="Show my profile publicly"
        detail={
          profile.isPublic
            ? 'Anyone can see your name, photo, and the details you added.'
            : 'Others see only your citizen number.'
        }
        error={errorIn('isPublic')}
        action={
          <SettingSwitch
            label="Show my profile publicly"
            checked={profile.isPublic}
            saving={busy === 'isPublic'}
            disabled={busy !== null}
            onToggle={() => void save('isPublic', { isPublic: !profile.isPublic })}
          />
        }
      />

      <SettingCard
        testId="private-newsletter-setting"
        title="Newsletter"
        detail="Email me the MoonDAO newsletter."
        error={errorIn('newsletter')}
        action={
          <SettingSwitch
            label="Newsletter"
            checked={profile.newsletter}
            saving={busy === 'newsletter'}
            disabled={busy !== null}
            onToggle={() => void save('newsletter', { newsletter: !profile.newsletter })}
          />
        }
      />

      <SettingCard
        testId="private-download-setting"
        title="Download my data"
        detail="Everything we store about you, in one file."
        error={errorIn('download')}
        action={
          <FlowButton
            variant="quiet"
            pending={busy === 'download'}
            disabled={busy !== null}
            onClick={() => void download()}
          >
            Download
          </FlowButton>
        }
      />

      <SettingCard
        testId="private-delete-setting"
        title="Delete my profile"
        detail={
          confirming
            ? undefined
            : 'Removes your profile and your email. Your citizenship doesn’t change.'
        }
        error={errorIn('erase')}
        action={
          !confirming && (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="min-h-[44px] rounded-lg px-3 text-sm font-medium text-rose-300 transition-colors hover:text-rose-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
            >
              Delete
            </button>
          )
        }
      >
        {confirming && (
          <div className="space-y-4">
            <p className="text-[13px] leading-relaxed text-slate-300">
              This permanently deletes your name, email, photo, and profile details. Your
              citizenship doesn’t change, and your wallet address, NFT, and payment stay on the
              blockchain.
            </p>
            <div className="space-y-2">
              <FlowButton
                className="!bg-rose-500 !text-white hover:!bg-rose-400"
                pending={busy === 'erase'}
                pendingLabel="Deleting"
                onClick={() => void run('erase', () => apply(eraseOwnProfile()))}
              >
                Delete permanently
              </FlowButton>
              <FlowButton
                ref={keepRef}
                variant="secondary"
                disabled={busy === 'erase'}
                onClick={() => setConfirming(false)}
              >
                Keep my profile
              </FlowButton>
            </div>
          </div>
        )}
      </SettingCard>
    </>
  )
}
