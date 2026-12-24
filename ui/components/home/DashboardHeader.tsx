import { PlayCircleIcon, UserCircleIcon, XMarkIcon } from '@heroicons/react/24/outline'
import Link from 'next/link'
import React, { useEffect, useState } from 'react'
import { citizenProfileHref, isProfileComplete } from '@/lib/citizen/profile'
import IPFSRenderer from '@/components/layout/IPFSRenderer'
import CitizenRenewalStatus from '@/components/subscription/CitizenRenewalStatus'

type DashboardHeaderProps = {
  citizen: any
  /** Omit when there is no tour to show. */
  onOpenTour?: (e: React.MouseEvent<HTMLElement>) => void
}

/**
 * Who you are, plus at most: introduce yourself, extend a citizenship that is
 * about to lapse, and the tour. Everything else about the citizen lives on
 * their profile, which the avatar and name open.
 */
export default function DashboardHeader({ citizen, onOpenTour }: DashboardHeaderProps) {
  const citizenId = citizen?.metadata?.id ?? citizen?.id
  const dismissKey = citizenId != null ? `profileNoticeDismissed:${citizenId}` : null
  // Starts dismissed so someone who closed the prompt never sees it flash.
  const [promptDismissed, setPromptDismissed] = useState(true)
  useEffect(() => {
    try {
      setPromptDismissed(!!dismissKey && localStorage.getItem(dismissKey) === '1')
    } catch {
      setPromptDismissed(false)
    }
  }, [dismissKey])
  const dismissPrompt = () => {
    setPromptDismissed(true)
    try {
      if (dismissKey) localStorage.setItem(dismissKey, '1')
    } catch {}
  }

  const name = citizen?.metadata?.name
  const profileHref = citizenProfileHref(citizen)
  const introducing = !!citizen && !isProfileComplete(citizen)
  const showProfilePrompt = introducing && !promptDismissed

  const identity = (
    <>
      <div className="w-12 h-12 flex-shrink-0 rounded-xl overflow-hidden ring-2 ring-white/20 group-hover:ring-blue-400/60 transition-all">
        {citizen?.metadata?.image ? (
          <IPFSRenderer
            src={citizen.metadata.image}
            alt=""
            className="w-full h-full object-cover"
            width={48}
            height={48}
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white font-bold text-xl">
            {name?.[0]?.toUpperCase() || 'M'}
          </div>
        )}
      </div>
      <div className="min-w-0">
        <p className="text-white/50 text-xs font-medium">
          {introducing ? 'Welcome' : 'Welcome back'}
        </p>
        <h2 className="text-white text-xl lg:text-2xl font-bold truncate leading-tight group-hover:text-blue-200 transition-colors">
          {name || 'Explorer'}
        </h2>
      </div>
    </>
  )

  return (
    <div
      data-testid="dashboard-header"
      className="flex flex-wrap items-center justify-between gap-x-3 sm:gap-x-6 gap-y-3 mb-4 lg:mb-6 bg-gradient-to-br from-indigo-900/40 via-blue-900/30 to-purple-900/40 border border-white/10 rounded-2xl p-4"
    >
      {profileHref ? (
        <Link
          href={profileHref}
          data-testid="dashboard-profile-link"
          aria-label={`${name}, view your profile`}
          className="group flex items-center gap-3 sm:gap-4 min-w-0 max-w-full rounded-xl"
        >
          {identity}
        </Link>
      ) : (
        <div className="flex items-center gap-3 sm:gap-4 min-w-0 max-w-full">{identity}</div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {showProfilePrompt && (
          <div
            data-testid="dashboard-introduce"
            className="inline-flex items-stretch rounded-xl overflow-hidden bg-blue-600 text-white text-sm font-semibold"
          >
            <Link
              href="/citizen/edit"
              className="inline-flex items-center gap-1.5 pl-3.5 pr-3 py-2 hover:bg-blue-500 transition-colors"
            >
              <UserCircleIcon className="w-4 h-4 flex-shrink-0" />
              Introduce yourself
            </Link>
            <button
              type="button"
              onClick={dismissPrompt}
              aria-label="Dismiss"
              className="px-2.5 border-l border-white/20 text-white/70 hover:text-white hover:bg-blue-500 transition-colors"
            >
              <XMarkIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        <CitizenRenewalStatus />
        {onOpenTour && (
          <button
            type="button"
            onClick={onOpenTour}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-white/70 hover:text-white text-sm font-medium transition-colors"
          >
            <PlayCircleIcon className="w-4 h-4" />
            <span>
              Tour<span className="hidden sm:inline"> Dashboard</span>
            </span>
          </button>
        )}
      </div>
    </div>
  )
}
