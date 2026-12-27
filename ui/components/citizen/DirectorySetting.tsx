import { useContext, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { updateErrorMessage, useUpdateCitizen } from '@/lib/citizen/useUpdateCitizen'
import { isListed } from '@/lib/citizen/visibility'
import Spinner from '@/components/onboarding/flow/Spinner'
import SettingCard from './SettingCard'

export default function DirectorySetting() {
  const { citizen } = useContext(CitizenContext)
  const { updateColumns, ready } = useUpdateCitizen()
  // What was just asked for, shown while the table catches up.
  const [chosen, setChosen] = useState<boolean | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const listed = chosen ?? isListed(citizen)

  const toggle = async () => {
    const next = !listed
    setChosen(next)
    setSaving(true)
    setError(null)
    try {
      await updateColumns({ view: next ? 'public' : 'private' })
    } catch (err) {
      console.error('Visibility update failed:', err)
      setChosen(null)
      setError(updateErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <SettingCard
      testId="directory-setting"
      title="Show me to other members"
      detail={
        listed
          ? 'You’re in the member directory, on the map and in new-member lists.'
          : 'You’re left out of the directory, the map and new-member lists. Anyone with the link can still open your profile.'
      }
      action={
        <button
          type="button"
          role="switch"
          aria-checked={listed}
          aria-busy={saving || undefined}
          aria-label="Show me to other members"
          disabled={saving || !ready}
          onClick={() => void toggle()}
          className="flex min-h-[44px] items-center gap-2 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:cursor-progress"
        >
          {saving && <Spinner className="h-4 w-4 text-slate-300" />}
          <span
            aria-hidden
            className={`relative h-7 w-12 rounded-full transition-colors duration-200 ${
              listed ? 'bg-indigo-500' : 'bg-white/15'
            }`}
          >
            <span
              className={`absolute left-1 top-1 h-5 w-5 rounded-full bg-white transition-transform duration-200 motion-reduce:transition-none ${
                listed ? 'translate-x-5' : ''
              }`}
            />
          </span>
        </button>
      }
      error={error}
    />
  )
}
