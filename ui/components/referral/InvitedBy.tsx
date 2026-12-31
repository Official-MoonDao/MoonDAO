import { useEffect, useState } from 'react'
import form from '@/components/layout/Form.module.css'
import InviterAvatar from '@/components/referral/InviterAvatar'

/** "Ryan is giving you a free month", above the sign-in buttons. */
export default function InvitedBy({ wallet }: { wallet: string }) {
  const [inviter, setInviter] = useState<{ name: string; image: string } | null>(null)

  useEffect(() => {
    let cancelled = false
    setInviter(null)
    fetch(`/api/citizen/referral/inviter?wallet=${wallet}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((next) => {
        if (!cancelled) setInviter(next)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [wallet])

  // Shown before the name is known, so nothing below it moves.
  return (
    <div data-testid="invited-by" className={`${form.notice} flex items-center gap-4`}>
      <InviterAvatar name={inviter?.name ?? ''} image={inviter?.image ?? ''} size={48} />
      <p className="min-w-0">
        <strong>{inviter?.name || 'A friend'}</strong> is giving you a free month at MoonDAO
      </p>
    </div>
  )
}
