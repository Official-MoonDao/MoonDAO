// Shown to Executive Leads on a decided member vote that has no snapshot row,
// which happens when the snapshot write fails during Close & Tally. Hits
// /api/proposals/nonProjectVoteSnapshot; the pass/fail decision is untouched.
import { OPERATORS } from 'const/config'
import { useRouter } from 'next/router'
import { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import { useActiveAccount } from '@/lib/wallet/hooks'
import styles from './VoteCard.module.css'

export default function WriteVoteSnapshotButton({ mdp }: { mdp: number }) {
  const router = useRouter()
  const account = useActiveAccount()
  const address = account?.address
  const [submitting, setSubmitting] = useState(false)

  const isOperator = useMemo(() => {
    if (!address) return false
    return OPERATORS.includes(address.toLowerCase())
  }, [address])

  if (!isOperator) return null

  const handleWrite = async () => {
    if (submitting) return
    setSubmitting(true)
    const toastId = toast.loading('Writing vote snapshot...', { style: toastStyle })
    try {
      const res = await fetch('/api/proposals/nonProjectVoteSnapshot', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mdp }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to write vote snapshot')
      }
      toast.success(
        data?.alreadyExisted ? 'A vote snapshot already exists.' : 'Vote snapshot saved.',
        { id: toastId, style: toastStyle }
      )
      router.replace(router.asPath)
    } catch (err: any) {
      console.error('Write vote snapshot failed:', err)
      toast.error(err?.message || 'Failed to write vote snapshot.', {
        id: toastId,
        style: toastStyle,
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <p className={styles.ops}>For Executive Leads</p>
      <p>The final count wasn&apos;t saved, so these numbers can still move.</p>
      <button
        type="button"
        onClick={handleWrite}
        disabled={submitting}
        className={styles.opsButton}
      >
        {submitting ? 'Saving…' : 'Save the final count'}
      </button>
    </>
  )
}
