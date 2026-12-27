import { useEffect, useState } from 'react'
import { isProfileComplete } from '@/lib/citizen/profile'

/** Whether to ask a citizen to fill in their profile, until they do or say not now. */
export function useIntroducePrompt(citizen: any): { asking: boolean; dismiss: () => void } {
  const citizenId = citizen?.metadata?.id ?? citizen?.id
  const key = citizenId != null ? `profileNoticeDismissed:${citizenId}` : null
  // Starts dismissed so someone who closed the prompt never sees it flash.
  const [dismissed, setDismissed] = useState(true)

  useEffect(() => {
    try {
      setDismissed(!!key && localStorage.getItem(key) === '1')
    } catch {
      setDismissed(false)
    }
  }, [key])

  return {
    asking: !!citizen && !isProfileComplete(citizen) && !dismissed,
    dismiss: () => {
      setDismissed(true)
      try {
        if (key) localStorage.setItem(key, '1')
      } catch {}
    },
  }
}
