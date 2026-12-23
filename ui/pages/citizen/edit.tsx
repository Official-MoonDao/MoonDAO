import { useCallback, useEffect, useRef } from 'react'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import CitizenAccess from '@/components/citizen/CitizenAccess'
import EditProfile from '@/components/citizen/EditProfile'
import { useLeaveProfilePage } from '@/components/citizen/useLeaveProfilePage'
import Head from '@/components/layout/Head'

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
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  return (
    <>
      <Head title="Edit your profile" description="Your MoonDAO profile." robots="noindex" />
      <CitizenAccess
        signInTitle="Sign in to edit your profile"
        onClose={() => {
          if (!unsaved.current || window.confirm('Leave without saving your changes?')) leave()
        }}
      >
        <EditProfile onUnsavedChange={onUnsavedChange} />
      </CitizenAccess>
    </>
  )
}
