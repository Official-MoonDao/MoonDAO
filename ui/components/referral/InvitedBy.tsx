import { useEffect, useState } from 'react'
import InviterAvatar from '@/components/referral/InviterAvatar'

/** "Ryan is giving you a free month", above the signup form. */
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

  if (!inviter) return null
  return (
    <div
      data-testid="invited-by"
      className="mb-6 flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4"
    >
      <InviterAvatar name={inviter.name} image={inviter.image} size={56} />
      <p className="min-w-0 break-words font-heading font-semibold text-white">
        {inviter.name} is giving you a free month at MoonDAO
      </p>
    </div>
  )
}
