import { useRouter } from 'next/router'
import { useCallback, useContext } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'

/** Closes edit or settings: back to the profile when `?from=profile`, otherwise the dashboard. */
export function useLeaveProfilePage(): () => void {
  const router = useRouter()
  const { citizen } = useContext(CitizenContext)
  const { name, id } = citizen?.metadata ?? {}

  return useCallback(() => {
    const slug = router.query.from === 'profile' ? generatePrettyLinkWithId(name, id) : undefined
    void router.push(slug ? `/citizen/${slug}` : '/dashboard')
  }, [router, name, id])
}
