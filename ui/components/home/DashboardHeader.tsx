import Link from 'next/link'
import React from 'react'
import { ownerView } from '@/lib/citizen/privateProfile/client'
import { citizenProfileHref } from '@/lib/citizen/profile'
import Avatar from '@/components/home/dashboard/Avatar'
import d from '@/components/home/dashboard/Dashboard.module.css'
import CitizenRenewalStatus from '@/components/subscription/CitizenRenewalStatus'

type DashboardHeaderProps = {
  citizen: any
  /** Omit when there is no tour to show. */
  onOpenTour?: (e: React.MouseEvent<HTMLElement>) => void
}

/**
 * Who you are, plus at most: extend a citizenship that is about to lapse, and
 * the tour. Everything else about the citizen lives on their profile, which
 * the avatar and name open.
 */
export default function DashboardHeader({ citizen, onOpenTour }: DashboardHeaderProps) {
  const { name, image } = ownerView(citizen)?.metadata ?? {}
  const profileHref = citizenProfileHref(citizen)

  const identity = (
    <>
      <Avatar face={{ name: name || 'M', image }} size={56} />
      <h1 className={d.name}>{name || 'Welcome'}</h1>
    </>
  )

  return (
    <div data-testid="dashboard-header" className={d.header}>
      {profileHref ? (
        <Link
          href={profileHref}
          data-testid="dashboard-profile-link"
          aria-label={`${name}, view your profile`}
          className={d.identity}
        >
          {identity}
        </Link>
      ) : (
        <div className={d.identity}>{identity}</div>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <CitizenRenewalStatus />
        {onOpenTour && (
          <button type="button" onClick={onOpenTour} className={d.quiet}>
            Take the tour
          </button>
        )}
      </div>
    </div>
  )
}
