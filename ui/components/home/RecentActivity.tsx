import { BriefcaseIcon, TagIcon, UserGroupIcon, UserPlusIcon } from '@heroicons/react/24/outline'
import Image from 'next/image'
import Link from 'next/link'
import type { DashboardProps } from '@/lib/dashboard/types'
import { getIPFSGateway } from '@/lib/ipfs/gateway'

type ActivityItem = {
  key: string
  icon: typeof TagIcon
  title: string
  what: string
  image?: string
  href: string
  /** Unix milliseconds. */
  at: number
}

function relativeTime(ms: number): string {
  const mins = Math.floor((Date.now() - ms) / 60_000)
  if (mins < 60) return mins <= 1 ? 'Just now' : `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days < 7) return `${days}d ago`
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

/** Newest first across every source. Anything without a real date is left out. */
export function recentActivity(
  {
    newestCitizens,
    newestTeams,
    newestJobs,
    newestListings,
  }: Pick<DashboardProps, 'newestCitizens' | 'newestTeams' | 'newestJobs' | 'newestListings'>,
  limit: number
): ActivityItem[] {
  const seconds = (t?: number | null) => (Number(t) || 0) * 1000
  return [
    ...newestCitizens.map((c) => ({
      key: `citizen-${c.id}`,
      icon: UserPlusIcon,
      title: c.name || `Citizen #${c.id}`,
      what: 'became a citizen',
      image: c.image,
      href: `/citizen/${c.id}`,
      at: seconds(c.mintTimestamp),
    })),
    ...newestTeams.map((t) => ({
      key: `team-${t.id}`,
      icon: UserGroupIcon,
      title: t.name || `Team #${t.id}`,
      what: 'joined as a team',
      image: t.image,
      href: `/team/${t.id}`,
      at: seconds(t.mintTimestamp),
    })),
    ...newestJobs.map((j) => ({
      key: `job-${j.id}`,
      icon: BriefcaseIcon,
      title: j.title || 'Open position',
      what: 'new job',
      href: `/jobs/${j.id}`,
      at: seconds(j.timestamp),
    })),
    ...newestListings.map((l) => ({
      key: `listing-${l.id}`,
      icon: TagIcon,
      title: l.title || `Listing #${l.id}`,
      what: 'on the marketplace',
      image: l.image,
      href: l.teamId != null ? `/team/${l.teamId}?listing=${l.id}` : '/marketplace',
      at: seconds(l.timestamp),
    })),
  ]
    .filter((item) => item.at > 0)
    .sort((a, b) => b.at - a.at)
    .slice(0, limit)
}

/** A short timeline: who joined, what was posted. */
export default function RecentActivity({ items }: { items: ActivityItem[] }) {
  if (items.length === 0) {
    return <p className="text-sm text-white/60">Nothing new in the last few days.</p>
  }
  return (
    <ul className="-mx-2">
      {items.map(({ key, icon: Icon, title, what, image, href, at }) => (
        <li key={key}>
          <Link
            href={href}
            className="flex items-center gap-3 rounded-lg px-2 py-1.5 transition-colors hover:bg-white/[0.05]"
          >
            <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white/10">
              {image ? (
                <Image
                  src={getIPFSGateway(image)}
                  alt=""
                  width={32}
                  height={32}
                  className="h-full w-full object-cover"
                  unoptimized
                />
              ) : (
                <Icon className="h-4 w-4 text-white/70" />
              )}
            </span>
            <span className="min-w-0 flex-1 truncate text-sm text-white">
              {title} <span className="text-white/50">{what}</span>
            </span>
            <span className="flex-shrink-0 text-xs text-white/40">{relativeTime(at)}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
