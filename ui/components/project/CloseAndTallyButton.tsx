// Close & Tally button for non-project proposals.
//
// Visible only to MoonDAO Executive Leads (the OPERATORS allowlist), and
// only after the 5-day voting window has elapsed. Hits the
// /api/proposals/nonProjectVote endpoint, which runs the quadratic vMOONEY
// tally and flips the project's `active` column to PROJECT_ACTIVE or
// PROJECT_VOTE_FAILED on-chain.
import { OPERATORS } from 'const/config'
import { useRouter } from 'next/router'
import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import toastStyle from '@/lib/marketplace/marketplace-utils/toastConfig'
import { useActiveAccount } from '@/lib/wallet/hooks'
import styles from './VoteCard.module.css'

const VOTING_WINDOW_SECONDS = 60 * 60 * 24 * 5
// 30s is fine — countdown granularity is minutes/hours/days.
const TICK_MS = 30 * 1000

export default function CloseAndTallyButton({
  mdp,
  tempCheckApprovedTimestamp,
}: {
  mdp: number
  tempCheckApprovedTimestamp?: string
}) {
  const router = useRouter()
  const account = useActiveAccount()
  const address = account?.address
  const [submitting, setSubmitting] = useState(false)

  const isOperator = useMemo(() => {
    if (!address) return false
    return OPERATORS.includes(address.toLowerCase())
  }, [address])

  const closesAt = useMemo(() => {
    const ts = parseInt(tempCheckApprovedTimestamp || '0', 10)
    if (!ts) return 0
    return ts + VOTING_WINDOW_SECONDS
  }, [tempCheckApprovedTimestamp])

  // Tick the clock so the button enables and the countdown updates without
  // requiring a manual page refresh. Stop the timer as soon as the window has
  // elapsed (or if there's no window at all).
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000))
  const windowEnded = closesAt > 0 && nowSec > closesAt
  useEffect(() => {
    if (closesAt === 0 || windowEnded) return
    const id = setInterval(() => {
      setNowSec(Math.floor(Date.now() / 1000))
    }, TICK_MS)
    return () => clearInterval(id)
  }, [closesAt, windowEnded])

  if (!isOperator) return null

  const handleClose = async () => {
    if (submitting) return
    setSubmitting(true)
    try {
      const res = await fetch('/api/proposals/nonProjectVote', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mdp }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to tally votes')
      }
      toast.success(
        data?.passed ? 'Vote tallied — proposal passed.' : 'Vote tallied — proposal did not pass.',
        { style: toastStyle }
      )
      if (data?.snapshot?.written === false) {
        toast.error('The final count could not be saved. Use "Save the final count" to retry.', {
          style: toastStyle,
          duration: 8000,
        })
      }
      router.replace(router.asPath)
    } catch (err: any) {
      console.error('Close & tally failed:', err)
      toast.error(err?.message || 'Failed to close & tally vote.', {
        style: toastStyle,
      })
    } finally {
      setSubmitting(false)
    }
  }

  const remainingLabel = (() => {
    if (windowEnded || closesAt === 0) return null
    const remaining = closesAt - nowSec
    const days = Math.floor(remaining / 86400)
    const hours = Math.floor((remaining % 86400) / 3600)
    if (days > 0) return `${days}d ${hours}h left to vote.`
    const minutes = Math.floor((remaining % 3600) / 60)
    return `${hours}h ${minutes}m left to vote.`
  })()

  return (
    <>
      <p className={styles.ops}>For Executive Leads</p>
      <p>
        {windowEnded
          ? 'Voting time is up. Count the votes and store the result.'
          : remainingLabel ?? 'Voting time is still running.'}
      </p>
      <button
        type="button"
        onClick={handleClose}
        disabled={!windowEnded || submitting}
        className={styles.opsButton}
      >
        {submitting ? 'Counting…' : 'Close the member vote'}
      </button>
    </>
  )
}
