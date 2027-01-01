import { useCallback, useEffect, useRef } from 'react'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import CitizenAccess from '@/components/citizen/CitizenAccess'
import EditProfile from '@/components/citizen/EditProfile'
import { useLeaveProfilePage } from '@/components/citizen/useLeaveProfilePage'
import Head from '@/components/layout/Head'

const LEAVE_QUESTION = 'Leave without saving your changes?'

export default function EditProfilePage() {
  const leave = useLeaveProfilePage()
  const unsaved = useRef(false)
  const onUnsavedChange = useCallback((next: boolean) => {
    unsaved.current = next
  }, [])

  useChainDefault()

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!unsaved.current) return
      event.preventDefault()
      event.returnValue = ''
    }
    // A link inside the site doesn't unload the page, so the browser never asks.
    const askFirst = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.('a[href]')
      const leavesHere =
        link &&
        !link.getAttribute('target') &&
        event.button === 0 &&
        !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      if (!unsaved.current || !leavesHere) return
      if (window.confirm(LEAVE_QUESTION)) return
      event.preventDefault()
      event.stopPropagation()
    }
    window.addEventListener('beforeunload', warn)
    window.addEventListener('click', askFirst, true)
    return () => {
      window.removeEventListener('beforeunload', warn)
      window.removeEventListener('click', askFirst, true)
    }
  }, [])

  return (
    <>
      <Head title="Edit your profile" description="Your MoonDAO profile." robots="noindex" />
      <CitizenAccess
        signInTitle="Sign in to edit your profile"
        onClose={() => {
          if (!unsaved.current || window.confirm(LEAVE_QUESTION)) leave()
        }}
      >
        <EditProfile onUnsavedChange={onUnsavedChange} />
      </CitizenAccess>
    </>
  )
}
