import Link from 'next/link'
import React from 'react'
import { citizenProfileHref } from '@/lib/citizen/profile'
import d from '@/components/home/dashboard/Dashboard.module.css'
import IPFSRenderer from '@/components/layout/IPFSRenderer'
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
  const name = citizen?.metadata?.name
  const profileHref = citizenProfileHref(citizen)

  const identity = (
    <>
      <span className={d.avatar}>
        {citizen?.metadata?.image ? (
          <IPFSRenderer src={citizen.metadata.image} alt="" width={48} height={48} />
        ) : (
          name?.[0]?.toUpperCase() || 'M'
        )}
      </span>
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
