import { useContext, useState } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { updateErrorMessage, useUpdateCitizen } from '@/lib/citizen/useUpdateCitizen'
import { isListed } from '@/lib/citizen/visibility'
import SettingCard from './SettingCard'
import SettingSwitch from './SettingSwitch'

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
        <SettingSwitch
          label="Show me to other members"
          checked={listed}
          saving={saving}
          disabled={!ready}
          onToggle={() => void toggle()}
        />
      }
      error={error}
    />
  )
}
