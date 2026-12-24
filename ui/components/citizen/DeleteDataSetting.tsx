import { useContext, useEffect, useRef, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import type { CitizenColumns } from '@/lib/citizen/profile'
import { updateErrorMessage, useUpdateCitizen } from '@/lib/citizen/useUpdateCitizen'
import { unpinCitizenImage } from '@/lib/ipfs/unpin'
import deleteResponse from '@/lib/typeform/deleteResponse'
import { getAttribute } from '@/lib/utils/nft'
import FlowButton from '@/components/onboarding/flow/FlowButton'
import SettingCard from './SettingCard'

const EMPTY_PROFILE: CitizenColumns = {
  name: '',
  description: '',
  image: '',
  location: '',
  discord: '',
  twitter: '',
  instagram: '',
  linkedin: '',
  website: '',
  view: '',
  formId: '',
}

export default function DeleteDataSetting({ onDeleted }: { onDeleted: () => void }) {
  const { citizen } = useContext(CitizenContext)
  const { updateColumns, ready } = useUpdateCitizen()
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const keepRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (confirming) keepRef.current?.focus()
  }, [confirming])

  const deleteData = async () => {
    setDeleting(true)
    setError(null)
    const { id, image, attributes } = citizen.metadata
    const contactId = getAttribute(attributes, 'formId')?.value
    try {
      // Last to go are the email and photo, so a failed transaction loses nothing.
      await updateColumns(EMPTY_PROFILE, {
        onConfirmed: () => {
          if (image) void unpinCitizenImage(id, image).catch(() => {})
          if (contactId) {
            void deleteResponse(
              process.env.NEXT_PUBLIC_TYPEFORM_CITIZEN_FORM_ID as string,
              contactId
            )
          }
        },
      })
      onDeleted()
    } catch (err) {
      console.error('Deleting profile data failed:', err)
      setError(updateErrorMessage(err))
      setDeleting(false)
    }
  }

  return (
    <SettingCard
      testId="delete-setting"
      title="Delete my profile data"
      detail={
        confirming ? undefined : 'Clears your profile and your email. You stay a citizen.'
      }
      action={
        !confirming && (
          <button
            type="button"
            disabled={!ready}
            onClick={() => setConfirming(true)}
            className="min-h-[44px] rounded-lg px-3 text-sm font-medium text-rose-300 transition-colors hover:text-rose-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 disabled:opacity-40"
          >
            Delete
          </button>
        )
      }
      error={error}
    >
      {confirming && (
        <div className="space-y-4">
          <p className="text-[13px] leading-relaxed text-slate-300">
            This clears your name, photo, bio, location, links and email from MoonDAO. It can’t be
            undone. You keep your citizenship, and earlier versions stay in the blockchain’s
            history.
          </p>
          <div className="space-y-2">
            <FlowButton
              className="!bg-rose-500 !text-white hover:!bg-rose-400"
              pending={deleting}
              pendingLabel="Deleting"
              onClick={() => void deleteData()}
            >
              Delete my data
            </FlowButton>
            <FlowButton
              ref={keepRef}
              variant="secondary"
              disabled={deleting}
              onClick={() => {
                setConfirming(false)
                setError(null)
              }}
            >
              Keep my profile
            </FlowButton>
          </div>
        </div>
      )}
    </SettingCard>
  )
}
