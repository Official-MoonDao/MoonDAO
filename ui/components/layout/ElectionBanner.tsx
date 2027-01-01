import { useRouter } from 'next/router'
import { useState } from 'react'
import { electionPhase, ELECTIONS } from '@/lib/elections/elections'
import { pageTakesBanners, useBannerSlot } from '@/lib/layout/bannerSlot'
import useNow from '@/lib/utils/hooks/useNow'
import SiteBanner from './SiteBanner'

// The published election that is open right now. Companion elections are
// skipped because their ballot already appears on the main election's page.
function findOpenElection(now: number) {
  const companions = new Set(ELECTIONS.map((e) => e.companionSlug).filter(Boolean))
  return (
    ELECTIONS.find(
      (e) => e.published && !companions.has(e.slug) && electionPhase(e, now) === 'open'
    ) ?? null
  )
}

function formatCloseLabel(closesAt: string) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(new Date(closesAt))
}

function formatTimeLeft(closesAt: string, now: number) {
  const ms = Date.parse(closesAt) - now
  // Rounded, to match the "in N days" on the election page.
  const days = Math.round(ms / 86_400_000)
  if (days >= 2) return `${days} days left`
  const hours = Math.max(1, Math.floor(ms / 3_600_000))
  return hours === 1 ? 'final hour' : `${hours} hours left`
}

/** The election that is open for votes, until it closes. */
export default function ElectionBanner() {
  const router = useRouter()
  const [isVisible, setIsVisible] = useState(true)
  const now = useNow()
  const election = findOpenElection(now)
  const hasSlot = useBannerSlot(
    'election',
    isVisible &&
      !!election?.closesAt &&
      pageTakesBanners(router.pathname) &&
      !router.pathname.startsWith('/elections') &&
      process.env.NEXT_PUBLIC_HIDE_ELECTION_BANNER !== 'true'
  )

  if (!hasSlot || !election?.closesAt) return null

  const { closesAt, hideCloseTime, slug, title } = election

  return (
    <SiteBanner
      title={`${title}.`}
      href={`/elections/${slug}`}
      action="Vote"
      onClose={() => setIsVisible(false)}
      testId="election-banner"
      more={hideCloseTime ? undefined : `(${formatTimeLeft(closesAt, now)})`}
    >
      {hideCloseTime ? 'Voting is open.' : `Voting closes ${formatCloseLabel(closesAt)}`}
    </SiteBanner>
  )
}
